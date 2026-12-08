import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { cleanSearch, containsPattern, isSlug } from "@/lib/input";

// Subquery korelasi: kolom event ditulis lengkap ("event"."id") supaya tidak tertukar dengan r.id.
const registeredCount = sql<number>`(select count(*)::int from "registration" r where r.event_id = "event"."id")`;
const checkedInCount = sql<number>`(select count(*)::int from "registration" r where r.event_id = "event"."id" and r.checked_in_at is not null)`;
const waitingCount = sql<number>`(select count(*)::int from "queue_entry" q where q.event_id = "event"."id" and q.status = 'waiting')`;
const holdingCount = sql<number>`(select count(*)::int from "queue_entry" q where q.event_id = "event"."id" and q.status = 'holding')`;
const queuedUsers = sql<number>`(select count(distinct q.user_id)::int from "queue_entry" q where q.event_id = "event"."id")`;

/** Semua event milik satu org beserta jumlah pendaftar & hadir. */
export async function listOrgEvents(orgId: string) {
  return db
    .select({
      id: schema.event.id,
      slug: schema.event.slug,
      title: schema.event.title,
      startsAt: schema.event.startsAt,
      location: schema.event.location,
      quota: schema.event.quota,
      status: schema.event.status,
      posterKey: schema.event.posterKey,
      opensAt: schema.event.opensAt,
      queuePaused: schema.event.queuePaused,
      queueEnabled: schema.event.queueEnabled,
      releaseRate: schema.event.releaseRate,
      registered: registeredCount,
      checkedIn: checkedInCount,
      waiting: waitingCount,
      holding: holdingCount,
      queuedUsers,
    })
    .from(schema.event)
    .where(eq(schema.event.orgId, orgId))
    .orderBy(desc(schema.event.startsAt));
}

export async function eventStats(eventId: string) {
  const [row] = await db
    .select({
      registered: count(),
      checkedIn: count(schema.registration.checkedInAt),
    })
    .from(schema.registration)
    .where(eq(schema.registration.eventId, eventId));
  return row;
}

/** `limited`: untuk Staf, pencarian hanya lewat nama dan kode (email/HP tidak terlihat). */
export async function listRegistrations(eventId: string, q?: string, limited = false) {
  const search = cleanSearch(q);
  const like = containsPattern(search);
  return db
    .select()
    .from(schema.registration)
    .where(
      and(
        eq(schema.registration.eventId, eventId),
        search
          ? limited
            ? or(ilike(schema.registration.name, like), ilike(schema.registration.code, like))
            : or(
                ilike(schema.registration.name, like),
                ilike(schema.registration.email, like),
                ilike(schema.registration.phone, like),
                ilike(schema.registration.code, like),
              )
          : undefined,
      ),
    )
    .orderBy(desc(schema.registration.createdAt));
}

export async function recentCheckIns(eventId: string, limit = 8) {
  return db
    .select({
      name: schema.registration.name,
      code: schema.registration.code,
      at: schema.registration.checkedInAt,
    })
    .from(schema.registration)
    .where(and(eq(schema.registration.eventId, eventId), isNotNull(schema.registration.checkedInAt)))
    .orderBy(desc(schema.registration.checkedInAt))
    .limit(limit);
}

/** Event publik berdasarkan slug org + slug event (hanya yang published). */
export async function getPublicEvent(orgSlug: string, eventSlug: string) {
  if (!isSlug(orgSlug) || !isSlug(eventSlug)) return null;
  const [row] = await db
    .select({
      event: schema.event,
      org: { id: schema.organization.id, name: schema.organization.name, slug: schema.organization.slug },
      registered: registeredCount,
    })
    .from(schema.event)
    .innerJoin(schema.organization, eq(schema.event.orgId, schema.organization.id))
    .where(
      and(
        eq(schema.organization.slug, orgSlug),
        eq(schema.event.slug, eventSlug),
        eq(schema.event.status, "published"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function getPublicOrg(orgSlug: string) {
  if (!isSlug(orgSlug)) return null;
  const [org] = await db
    .select({ id: schema.organization.id, name: schema.organization.name, slug: schema.organization.slug })
    .from(schema.organization)
    .where(eq(schema.organization.slug, orgSlug))
    .limit(1);
  if (!org) return null;
  const events = await db
    .select({
      id: schema.event.id,
      slug: schema.event.slug,
      title: schema.event.title,
      startsAt: schema.event.startsAt,
      location: schema.event.location,
      quota: schema.event.quota,
      posterKey: schema.event.posterKey,
      opensAt: schema.event.opensAt,
      queuePaused: schema.event.queuePaused,
      queueEnabled: schema.event.queueEnabled,
      status: schema.event.status,
      registered: registeredCount,
    })
    .from(schema.event)
    .where(and(eq(schema.event.orgId, org.id), eq(schema.event.status, "published")))
    .orderBy(asc(schema.event.startsAt));
  return { org, events };
}

export async function getTicket(code: string) {
  const [row] = await db
    .select({
      registration: schema.registration,
      event: schema.event,
      org: { name: schema.organization.name, slug: schema.organization.slug },
    })
    .from(schema.registration)
    .innerJoin(schema.event, eq(schema.registration.eventId, schema.event.id))
    .innerJoin(schema.organization, eq(schema.event.orgId, schema.organization.id))
    .where(eq(schema.registration.code, code))
    .limit(1);
  return row ?? null;
}

/** Judul event dari path "/o/[org]/[event]..." (untuk konteks halaman masuk/daftar). */
export async function eventTitleFromPath(path?: string) {
  const m = path?.match(/^\/o\/([^/?#]+)\/([^/?#]+)/);
  if (!m) return undefined;
  const data = await getPublicEvent(m[1], m[2]);
  return data?.event.title;
}

/** Tujuan default setelah masuk: dashboard untuk panitia, Tiket saya untuk peserta. */
export async function homePathFor(userId: string) {
  const [m] = await db
    .select({ id: schema.member.id })
    .from(schema.member)
    .where(eq(schema.member.userId, userId))
    .limit(1);
  return m ? "/dashboard" : "/tiket";
}

/**
 * Jam buka terkunci begitu pendaftaran sudah dibuka: menggesernya saat orang
 * sudah mengantre atau memegang tiket akan mengacaukan urutan yang adil.
 * Event yang disembunyikan lagi tetap terkunci selama masih ada antrean atau tiket.
 */
export async function opensAtLocked(
  ev: { id: string; status: string; opensAt: Date },
  now = new Date(),
) {
  if (ev.opensAt > now) return false;
  if (ev.status === "published") return true;
  const [[queued], [registered]] = await Promise.all([
    db.select({ id: schema.queueEntry.id }).from(schema.queueEntry).where(eq(schema.queueEntry.eventId, ev.id)).limit(1),
    db.select({ id: schema.registration.id }).from(schema.registration).where(eq(schema.registration.eventId, ev.id)).limit(1),
  ]);
  return Boolean(queued || registered);
}
