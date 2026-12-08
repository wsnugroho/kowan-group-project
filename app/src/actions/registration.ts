"use server";

import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireEventInOrg, requireTenant } from "@/lib/tenant";
import { cleanText } from "@/lib/input";
import { isTicketCode, parseTicketInput, requestTicketImage, ticketImageUrl } from "@/lib/ticket";

/** Dipanggil halaman tiket kalau gambar QR belum muncul setelah beberapa detik. */
export async function retryTicketImageAction(code: string) {
  if (!isTicketCode(code)) return { url: null };
  const [reg] = await db
    .select({ code: schema.registration.code })
    .from(schema.registration)
    .where(eq(schema.registration.code, code))
    .limit(1);
  if (!reg) return { url: null };
  const url = await ticketImageUrl(reg.code);
  if (!url) requestTicketImage(reg.code);
  return { url };
}

export type CheckInResult =
  | { status: "ok"; name: string; code: string; at: string }
  | { status: "already"; name: string; code: string; at: string }
  | { status: "invalid"; input: string };

/** Check-in atomik: hanya satu scan yang bisa mengisi checked_in_at. */
export async function checkInAction(eventId: string, raw: string): Promise<CheckInResult> {
  const tenant = await requireTenant(); // Pemilik dan Staf boleh check-in
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  const code = typeof raw === "string" ? parseTicketInput(cleanText(raw).slice(0, 500)) : null;
  if (!code) return { status: "invalid", input: cleanText(String(raw)).slice(0, 64) };

  const [updated] = await db
    .update(schema.registration)
    .set({ checkedInAt: new Date() })
    .where(
      and(
        eq(schema.registration.code, code),
        eq(schema.registration.eventId, ev.id),
        isNull(schema.registration.checkedInAt),
      ),
    )
    .returning({ name: schema.registration.name, at: schema.registration.checkedInAt });
  if (updated) return { status: "ok", name: updated.name, code, at: updated.at!.toISOString() };

  const [existing] = await db
    .select({ name: schema.registration.name, at: schema.registration.checkedInAt })
    .from(schema.registration)
    .where(and(eq(schema.registration.code, code), eq(schema.registration.eventId, ev.id)))
    .limit(1);
  if (existing?.at) return { status: "already", name: existing.name, code, at: existing.at.toISOString() };
  return { status: "invalid", input: code };
}

/** Batalkan check-in (kalau panitia salah scan). */
export async function undoCheckInAction(eventId: string, code: string) {
  const tenant = await requireTenant();
  const ev = await requireEventInOrg(eventId, tenant.org.id);
  if (!isTicketCode(code)) return { ok: false };
  await db
    .update(schema.registration)
    .set({ checkedInAt: null })
    .where(and(eq(schema.registration.code, code), eq(schema.registration.eventId, ev.id)));
  return { ok: true };
}
