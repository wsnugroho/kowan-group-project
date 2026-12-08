"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { isUniqueViolation } from "@/lib/db-errors";
import { type FormState, fieldErrors, formValues } from "@/lib/form";
import { isId } from "@/lib/input";
import { getSession, getTenant, requireEventInOrg, requireManager } from "@/lib/tenant";
import { HoldExpiredError, QuotaFullError, advanceQueue, claimSeat, enqueue } from "@/lib/queue";
import { isRegistrationOver } from "@/lib/time";
import { requestTicketImage } from "@/lib/ticket";

async function publicEventPath(eventId: string) {
  if (!isId(eventId)) return null;
  const [row] = await db
    .select({ orgSlug: schema.organization.slug, slug: schema.event.slug })
    .from(schema.event)
    .innerJoin(schema.organization, eq(schema.event.orgId, schema.organization.id))
    .where(eq(schema.event.id, eventId))
    .limit(1);
  return row ? `/o/${row.orgSlug}/${row.slug}` : null;
}

const COMMITTEE_ERROR = "Panitia tidak bisa mengambil tiket di event organisasinya sendiri.";

/** Pemilik dan Staf tidak ikut antrean event organisasinya sendiri. */
async function isCommittee(eventId: string) {
  const tenant = await getTenant();
  if (!tenant || !isId(eventId)) return false;
  const [ev] = await db
    .select({ id: schema.event.id })
    .from(schema.event)
    .where(and(eq(schema.event.id, eventId), eq(schema.event.orgId, tenant.org.id)))
    .limit(1);
  return Boolean(ev);
}

async function requireParticipant(eventId: string) {
  const session = await getSession();
  const path = await publicEventPath(eventId);
  if (!path) redirect("/");
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  return { user: session.user, path };
}

/** Masuk antrean (lihat `enqueue`). */
export async function joinQueueAction(eventId: string): Promise<{ error?: string }> {
  const { user, path } = await requireParticipant(eventId);
  if (await isCommittee(eventId)) return { error: COMMITTEE_ERROR };
  const now = new Date();

  const [ev] = await db
    .select({
      status: schema.event.status,
      quota: schema.event.quota,
      opensAt: schema.event.opensAt,
      startsAt: schema.event.startsAt,
    })
    .from(schema.event)
    .where(eq(schema.event.id, eventId))
    .limit(1);
  if (!ev || ev.status !== "published") return { error: "Event ini tidak ditemukan." };
  if (now < ev.opensAt) return { error: "Antrean belum dibuka." };
  if (isRegistrationOver(ev.startsAt, now)) return { error: "Pendaftaran event ini sudah ditutup." };

  const [[ticket], [{ registered }]] = await Promise.all([
    db
      .select({ code: schema.registration.code })
      .from(schema.registration)
      .where(and(eq(schema.registration.eventId, eventId), eq(schema.registration.userId, user.id)))
      .limit(1),
    db.select({ registered: count() }).from(schema.registration).where(eq(schema.registration.eventId, eventId)),
  ]);
  if (ticket) redirect(`/t/${ticket.code}`);
  if (registered >= ev.quota) return { error: "Tiket sudah habis." };

  await enqueue(eventId, user.id);
  // Langsung coba lepas, jadi peserta tidak melihat ruang tunggu kalau kursinya ada.
  await advanceQueue(eventId);
  redirect(`${path}/antrean`);
}

/** Keluar dari antrean atau melepas kursi yang sedang ditahan. Kursi langsung kembali ke antrean. */
export async function leaveQueueAction(eventId: string) {
  const { user } = await requireParticipant(eventId);
  await db
    .update(schema.queueEntry)
    .set({ status: "left", endedAt: new Date() })
    .where(
      and(
        eq(schema.queueEntry.eventId, eventId),
        eq(schema.queueEntry.userId, user.id),
        inArray(schema.queueEntry.status, ["waiting", "holding"]),
      ),
    );
  return { ok: true };
}

const claimSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v ? v.replace(/[\s().-]/g, "") : null))
    .refine((v) => v === null || /^\+?[0-9]{9,15}$/.test(v), "Nomor HP tidak valid. Contoh: 0812 3456 7890"),
});

/** Ambil tiket selama kursi masih ditahan. */
export async function claimTicketAction(eventId: string, _: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireParticipant(eventId);
  if (await isCommittee(eventId)) return { error: COMMITTEE_ERROR };
  const values = formValues(formData);
  const parsed = claimSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  let code: string;
  try {
    code = await claimSeat(eventId, user, parsed.data.phone);
  } catch (e) {
    if (e instanceof HoldExpiredError) return { error: "Waktu tahan kursimu sudah habis.", values };
    if (e instanceof QuotaFullError) return { error: "Tiket sudah habis.", values };
    if (isUniqueViolation(e)) {
      const [ticket] = await db
        .select({ code: schema.registration.code })
        .from(schema.registration)
        .where(and(eq(schema.registration.eventId, eventId), eq(schema.registration.userId, user.id)))
        .limit(1);
      if (ticket) redirect(`/tiket?baru=${ticket.code}`);
      return { error: "Email akunmu sudah terdaftar di event ini.", values };
    }
    throw e;
  }

  after(() => requestTicketImage(code));
  redirect(`/tiket?baru=${code}`);
}

/** Panitia menjeda / melanjutkan pelepasan antrean. */
export async function setQueuePausedAction(eventId: string, value: boolean) {
  const paused = value === true; // argumen action datang dari jaringan, tipenya tidak dijamin
  const tenant = await requireManager();
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  await db
    .update(schema.event)
    .set({ queuePaused: paused, ...(paused ? {} : { releasedUntil: new Date() }) })
    .where(and(eq(schema.event.id, ev.id), eq(schema.event.orgId, tenant.org.id)));
  revalidatePath(`/dashboard/events/${ev.id}`);
  return { success: paused ? "Antrean dijeda" : "Antrean berjalan lagi" };
}
