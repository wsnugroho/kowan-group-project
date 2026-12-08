import "server-only";
import { and, count, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { generateCode, newId } from "@/lib/ticket";
import { isRegistrationOver } from "@/lib/time";

/** Lama kursi ditahan setelah peserta mendapat giliran. */
export const HOLD_MS = 5 * 60_000;

/**
 * Lepas peserta dari antrean sesuai kecepatan event (token bucket) tanpa
 * pernah melebihi sisa kursi: terdaftar + sedang ditahan <= kuota.
 *
 * Tidak ada worker terpisah: fungsi ini dipanggil setiap kali halaman antrean
 * atau monitor meminta status. Baris event dikunci dengan SKIP LOCKED, jadi
 * kalau proses lain sedang melepas antrean, panggilan ini cukup dilewati.
 */
export async function advanceQueue(eventId: string, now = new Date()) {
  await db.transaction(async (tx) => {
    const [ev] = await tx
      .select({
        status: schema.event.status,
        quota: schema.event.quota,
        opensAt: schema.event.opensAt,
        startsAt: schema.event.startsAt,
        queueEnabled: schema.event.queueEnabled,
        releaseRate: schema.event.releaseRate,
        queuePaused: schema.event.queuePaused,
        releasedUntil: schema.event.releasedUntil,
      })
      .from(schema.event)
      .where(eq(schema.event.id, eventId))
      .for("update", { skipLocked: true });
    if (!ev) return;

    // Kursi yang tidak diselesaikan dalam 5 menit kembali ke antrean.
    await tx
      .update(schema.queueEntry)
      .set({ status: "expired", endedAt: sql`${schema.queueEntry.holdExpiresAt}` })
      .where(
        and(
          eq(schema.queueEntry.eventId, eventId),
          eq(schema.queueEntry.status, "holding"),
          lt(schema.queueEntry.holdExpiresAt, now),
        ),
      );

    if (ev.status !== "published" || ev.queuePaused || now < ev.opensAt || isRegistrationOver(ev.startsAt, now)) {
      return;
    }

    // Tanpa antrean: semua yang menunggu langsung dilepas, dibatasi sisa kursi saja.
    const unlimited = !ev.queueEnabled;
    const interval = 60_000 / ev.releaseRate;
    // Saat pertama dibuka, orang pertama langsung dilepas.
    const last = ev.releasedUntil ?? new Date(ev.opensAt.getTime() - interval);
    let tokens = unlimited ? Number.MAX_SAFE_INTEGER : Math.floor((now.getTime() - last.getTime()) / interval);
    const capped = unlimited || tokens > ev.releaseRate; // jangan menumpuk lebih dari jatah satu menit
    if (capped && !unlimited) tokens = ev.releaseRate;
    if (tokens <= 0) return;

    const [{ registered }] = await tx
      .select({ registered: count() })
      .from(schema.registration)
      .where(eq(schema.registration.eventId, eventId));
    const [{ holding }] = await tx
      .select({ holding: count() })
      .from(schema.queueEntry)
      .where(and(eq(schema.queueEntry.eventId, eventId), eq(schema.queueEntry.status, "holding")));
    const free = Math.max(0, ev.quota - registered - holding);
    const n = Math.min(tokens, free);

    let released = 0;
    if (n > 0) {
      const res = await tx.execute(sql`
        update ${schema.queueEntry}
        set status = 'holding', released_at = ${now}, hold_expires_at = ${new Date(now.getTime() + HOLD_MS)}
        where id in (
          select id from ${schema.queueEntry}
          where event_id = ${eventId} and status = 'waiting'
          order by position
          limit ${n}
          for update skip locked
        )
      `);
      released = res.rowCount ?? 0;
    }

    // Jatah yang tidak terpakai (antrean kosong / kursi penuh) tidak ditabung.
    const next = capped || released < tokens ? now : new Date(last.getTime() + released * interval);
    await tx.update(schema.event).set({ releasedUntil: next }).where(eq(schema.event.id, eventId));
  });
}

export type QueueView =
  | { state: "not_open"; opensAt: string }
  | { state: "none" }
  | { state: "closed" }
  | { state: "sold_out" }
  | { state: "done"; code: string }
  | {
      state: "waiting";
      position: number;
      ahead: number;
      etaMin: number | null;
      paused: boolean;
    }
  | { state: "holding"; position: number; holdExpiresAt: string }
  | { state: "expired" }
  | { state: "left" };

export type QueueSnapshot = QueueView & {
  remaining: number;
  quota: number;
  serverNow: string;
  progress: number;
};

/** Status antrean untuk satu akun di satu event. Juga menjalankan pelepasan antrean. */
export async function getQueueSnapshot(eventId: string, userId: string): Promise<QueueSnapshot | null> {
  const now = new Date();
  await advanceQueue(eventId, now);

  const [ev] = await db
    .select({
      status: schema.event.status,
      quota: schema.event.quota,
      opensAt: schema.event.opensAt,
      startsAt: schema.event.startsAt,
      queueEnabled: schema.event.queueEnabled,
      releaseRate: schema.event.releaseRate,
      queuePaused: schema.event.queuePaused,
    })
    .from(schema.event)
    .where(eq(schema.event.id, eventId))
    .limit(1);
  if (!ev || ev.status !== "published") return null;

  const [[{ registered }], [ticket], [entry]] = await Promise.all([
    db.select({ registered: count() }).from(schema.registration).where(eq(schema.registration.eventId, eventId)),
    db
      .select({ code: schema.registration.code })
      .from(schema.registration)
      .where(and(eq(schema.registration.eventId, eventId), eq(schema.registration.userId, userId)))
      .limit(1),
    db
      .select()
      .from(schema.queueEntry)
      .where(and(eq(schema.queueEntry.eventId, eventId), eq(schema.queueEntry.userId, userId)))
      .orderBy(desc(schema.queueEntry.position))
      .limit(1),
  ]);

  const base = {
    remaining: Math.max(0, ev.quota - registered),
    quota: ev.quota,
    serverNow: now.toISOString(),
    progress: 0,
  };

  if (ticket) return { ...base, state: "done", code: ticket.code };
  if (entry?.status === "holding" && entry.holdExpiresAt && entry.holdExpiresAt > now) {
    return { ...base, state: "holding", position: entry.position, holdExpiresAt: entry.holdExpiresAt.toISOString() };
  }
  if (registered >= ev.quota) return { ...base, state: "sold_out" };
  if (isRegistrationOver(ev.startsAt, now)) return { ...base, state: "closed" };
  if (now < ev.opensAt) return { ...base, state: "not_open", opensAt: ev.opensAt.toISOString() };
  if (!entry) return { ...base, state: "none" };

  if (entry.status === "waiting") {
    const [{ ahead }] = await db
      .select({ ahead: count() })
      .from(schema.queueEntry)
      .where(
        and(
          eq(schema.queueEntry.eventId, eventId),
          eq(schema.queueEntry.status, "waiting"),
          lt(schema.queueEntry.position, entry.position),
        ),
      );
    return {
      ...base,
      state: "waiting",
      position: entry.position,
      ahead,
      // Tanpa antrean, orang hanya menunggu kalau semua kursi sedang dipegang: waktunya tidak bisa ditebak.
      etaMin: ev.queuePaused || !ev.queueEnabled ? null : Math.max(1, Math.ceil((ahead + 1) / ev.releaseRate)),
      paused: ev.queuePaused,
      progress: entry.position > 0 ? Math.round(((entry.position - ahead) / entry.position) * 100) : 0,
    };
  }
  if (entry.status === "holding" || entry.status === "expired") return { ...base, state: "expired" };
  return { ...base, state: "left" };
}

export type QueueStats = {
  waiting: number;
  holding: number;
  expired: number;
  registered: number;
  checkedIn: number;
};

export async function queueStats(eventId: string): Promise<QueueStats> {
  const [q] = await db
    .select({
      waiting: sql<number>`count(*) filter (where ${schema.queueEntry.status} = 'waiting')::int`,
      holding: sql<number>`count(*) filter (where ${schema.queueEntry.status} = 'holding')::int`,
      expired: sql<number>`count(*) filter (where ${schema.queueEntry.status} = 'expired')::int`,
    })
    .from(schema.queueEntry)
    .where(eq(schema.queueEntry.eventId, eventId));
  const [r] = await db
    .select({ registered: count(), checkedIn: count(schema.registration.checkedInAt) })
    .from(schema.registration)
    .where(eq(schema.registration.eventId, eventId));
  return { ...q, ...r };
}

export type ActivityItem = { at: Date; kind: "turn" | "expired" | "left" | "ticket"; position: number | null; name: string | null };

/** Aktivitas terbaru untuk monitor panitia. */
export async function queueActivity(eventId: string, limit = 8): Promise<ActivityItem[]> {
  const res = await db.execute<{ at: string; kind: ActivityItem["kind"]; position: number | null; name: string | null }>(sql`
    select * from (
      select released_at as at, 'turn' as kind, position, null as name
        from queue_entry where event_id = ${eventId} and released_at is not null
      union all
      select ended_at as at, status as kind, position, null as name
        from queue_entry
        where event_id = ${eventId} and status in ('expired', 'left') and released_at is not null and ended_at is not null
      union all
      select created_at as at, 'ticket' as kind, null as position, name
        from registration where event_id = ${eventId}
    ) f
    order by at desc
    limit ${limit}
  `);
  return res.rows.map((r) => ({ ...r, at: new Date(r.at) }));
}

/**
 * Ambil nomor antrean. Nomor diambil dari penghitung di baris event dalam satu
 * statement, jadi urutannya FIFO meski ribuan orang menekan bersamaan. Satu akun
 * hanya boleh punya satu nomor aktif per event (dijaga unique index parsial).
 */
export async function enqueue(eventId: string, userId: string) {
  await db.execute(sql`
    with c as (
      update ${schema.event} set queue_counter = queue_counter + 1
      where id = ${eventId}
      returning queue_counter
    )
    insert into ${schema.queueEntry} (id, event_id, user_id, position)
    select ${newId()}, ${eventId}, ${userId}, queue_counter from c
    on conflict (event_id, user_id) where status in ('waiting', 'holding') do nothing
  `);
}

export class HoldExpiredError extends Error {}
export class QuotaFullError extends Error {}

/**
 * Tukar kursi yang sedang ditahan menjadi tiket. Baris event dikunci, jadi
 * pengecekan kuota dan insert tiket tidak bisa disela proses lain.
 * Melempar HoldExpiredError / QuotaFullError, atau unique violation kalau akun ini sudah punya tiket.
 */
export async function claimSeat(
  eventId: string,
  user: { id: string; name: string; email: string },
  phone: string | null,
): Promise<string> {
  return db.transaction(async (tx) => {
    const now = new Date();
    const [ev] = await tx
      .select({ id: schema.event.id, quota: schema.event.quota })
      .from(schema.event)
      .where(eq(schema.event.id, eventId))
      .for("update");
    const [entry] = await tx
      .select({ id: schema.queueEntry.id })
      .from(schema.queueEntry)
      .where(
        and(
          eq(schema.queueEntry.eventId, eventId),
          eq(schema.queueEntry.userId, user.id),
          eq(schema.queueEntry.status, "holding"),
          gt(schema.queueEntry.holdExpiresAt, now),
        ),
      )
      .for("update");
    if (!ev || !entry) throw new HoldExpiredError();

    const [{ n }] = await tx.select({ n: count() }).from(schema.registration).where(eq(schema.registration.eventId, ev.id));
    if (n >= ev.quota) throw new QuotaFullError();

    const code = generateCode();
    await tx.insert(schema.registration).values({
      id: newId(),
      eventId: ev.id,
      userId: user.id,
      name: user.name,
      email: user.email.toLowerCase(),
      phone,
      code,
    });
    await tx.update(schema.queueEntry).set({ status: "done", endedAt: now }).where(eq(schema.queueEntry.id, entry.id));
    return code;
  });
}
