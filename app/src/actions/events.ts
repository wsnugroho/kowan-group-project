"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, count, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db, schema } from "@/db";
import { isUniqueViolation } from "@/lib/db-errors";
import { type FormState, SLUG_PATTERN, fieldErrors, formValues, slugify } from "@/lib/form";
import { MAX_QUOTA } from "@/lib/limits";
import { opensAtLocked } from "@/lib/queries";
import {
  POSTER_MAX_BYTES,
  POSTER_TYPES,
  type PosterType,
  presignPut,
  storageEnabled,
} from "@/lib/s3";
import { requireEventInOrg, requireManager } from "@/lib/tenant";
import { newId } from "@/lib/ticket";
import { parseLocalDateTime, toLocalDateTimeInput } from "@/lib/time";

const localDate = (message: string) =>
  z.string().transform((v, ctx) => {
    if (!v) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    // Tahun salah ketik (mis. 0001) lolos dari input tanggal dan ditolak Postgres.
    const year = Number(v.slice(0, 4));
    if (/^\d{4}-/.test(v) && (year < 2020 || year > 2100)) {
      ctx.addIssue({ code: "custom", message: "Tahun tidak valid. Periksa lagi tanggalnya." });
      return z.NEVER;
    }
    const d = parseLocalDateTime(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Tanggal tidak valid. Periksa lagi tanggalnya." });
      return z.NEVER;
    }
    return d;
  });

const eventSchema = z
  .object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter").max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(48)
    .regex(SLUG_PATTERN, "Hanya huruf kecil, angka, dan tanda hubung")
    .or(z.literal("")),
  description: z.string().trim().max(5000),
  startsAt: localDate("Tanggal & jam acara wajib diisi"),
  opensAt: localDate("Jam buka pendaftaran wajib diisi"),
  location: z.string().trim().min(2, "Lokasi wajib diisi").max(200),
  quota: z.coerce
    .number({ error: "Kuota harus angka" })
    .int("Kuota harus bilangan bulat")
    .min(1, "Kuota minimal 1")
    .max(MAX_QUOTA, `Kuota maksimal ${MAX_QUOTA.toLocaleString("id-ID")}`),
  queueEnabled: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  releaseRate: z.coerce
    .number({ error: "Harus angka" })
    .int("Harus bilangan bulat")
    .min(1, "Minimal 1 orang per menit")
    .max(1000, "Maksimal 1.000 orang per menit"),
  })
  .refine((d) => d.opensAt < d.startsAt, {
    path: ["opensAt"],
    message: "Pendaftaran harus dibuka sebelum acara mulai",
  });

function parseEvent(formData: FormData) {
  const values = formValues(formData);
  const parsed = eventSchema.safeParse({ description: "", slug: "", ...values });
  return { values, parsed };
}

export async function createEventAction(_: FormState, formData: FormData): Promise<FormState> {
  const tenant = await requireManager();
  const { values, parsed } = parseEvent(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  if (parsed.data.startsAt <= new Date()) {
    return { fieldErrors: { startsAt: "Tanggal acara sudah lewat" }, values };
  }

  const id = newId();
  const slug = parsed.data.slug || slugify(parsed.data.title) || id;
  try {
    await db.insert(schema.event).values({
      id,
      orgId: tenant.org.id,
      ...parsed.data,
      slug,
      status: "draft",
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      return { fieldErrors: { slug: "Slug sudah dipakai event lain di organisasi ini" }, values };
    }
    throw e;
  }
  revalidatePath("/dashboard");
  redirect(`/dashboard/events/${id}/edit?created=1`);
}

export async function updateEventAction(
  eventId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const tenant = await requireManager();
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  const { values, parsed } = parseEvent(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  // Jam buka tidak boleh digeser setelah pendaftaran dibuka.
  const locked = await opensAtLocked(ev);
  if (locked && toLocalDateTimeInput(parsed.data.opensAt) !== toLocalDateTimeInput(ev.opensAt)) {
    return {
      fieldErrors: { opensAt: "Pendaftaran sudah dibuka, jam buka tidak bisa diubah lagi." },
      values: { ...values, opensAt: toLocalDateTimeInput(ev.opensAt) },
    };
  }

  const [{ n: registered }] = await db
    .select({ n: count() })
    .from(schema.registration)
    .where(eq(schema.registration.eventId, ev.id));
  if (parsed.data.quota < registered) {
    return {
      fieldErrors: { quota: `Sudah ada ${registered} pendaftar, kuota tidak boleh lebih kecil.` },
      values,
    };
  }

  try {
    await db
      .update(schema.event)
      .set({
        ...parsed.data,
        slug: parsed.data.slug || ev.slug,
        // Nilai tersimpan dipertahankan utuh, input form hanya sampai menit.
        ...(locked ? { opensAt: ev.opensAt } : {}),
      })
      .where(and(eq(schema.event.id, ev.id), eq(schema.event.orgId, tenant.org.id)));
  } catch (e) {
    if (isUniqueViolation(e)) {
      return { fieldErrors: { slug: "Slug sudah dipakai event lain di organisasi ini" }, values };
    }
    throw e;
  }
  revalidatePath("/dashboard", "layout");
  return { success: "Perubahan disimpan", values };
}

export async function setEventStatusAction(
  eventId: string,
  status: "draft" | "published",
): Promise<FormState> {
  if (status !== "draft" && status !== "published") return { error: "Status tidak valid." };
  const tenant = await requireManager();
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  await db
    .update(schema.event)
    .set({ status })
    .where(and(eq(schema.event.id, ev.id), eq(schema.event.orgId, tenant.org.id)));
  revalidatePath("/dashboard", "layout");
  return { success: status === "published" ? "Event dipublikasikan" : "Event disembunyikan" };
}

export async function deleteEventAction(eventId: string) {
  const tenant = await requireManager();
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  await db
    .delete(schema.event)
    .where(and(eq(schema.event.id, ev.id), eq(schema.event.orgId, tenant.org.id)));
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard?deleted=1");
}

/** Presigned PUT supaya browser mengupload poster langsung ke S3. */
export async function createPosterUploadAction(
  eventId: string,
  contentType: string,
  size: number,
): Promise<{ url: string; key: string } | { error: string }> {
  const tenant = await requireManager();
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  if (!storageEnabled()) return { error: "Penyimpanan poster belum dikonfigurasi" };
  if (typeof contentType !== "string" || !Object.hasOwn(POSTER_TYPES, contentType)) {
    return { error: "Format harus JPG, PNG, atau WEBP" };
  }
  if (!Number.isInteger(size) || size <= 0 || size > POSTER_MAX_BYTES) {
    return { error: "Ukuran poster maksimal 2 MB" };
  }

  const ext = POSTER_TYPES[contentType as PosterType];
  const key = `posters/${tenant.org.id}/${ev.id}-${nanoid(8)}.${ext}`;
  return { url: await presignPut(key, contentType, size), key };
}

export async function setPosterAction(eventId: string, key: string) {
  const tenant = await requireManager();
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  // Key harus milik tenant & event ini (tidak bisa menunjuk file org lain).
  const prefix = `posters/${tenant.org.id}/${ev.id}-`;
  if (
    typeof key !== "string" ||
    !key.startsWith(prefix) ||
    !/^[A-Za-z0-9_-]{8}\.(jpg|png|webp)$/.test(key.slice(prefix.length))
  ) {
    return { error: "Berkas poster tidak valid" };
  }
  await db
    .update(schema.event)
    .set({ posterKey: key })
    .where(and(eq(schema.event.id, ev.id), eq(schema.event.orgId, tenant.org.id)));
  revalidatePath("/dashboard", "layout");
  return { success: true };
}
