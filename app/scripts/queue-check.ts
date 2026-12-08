import { and, count, eq, inArray, like, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { advanceQueue, claimSeat, enqueue, getQueueSnapshot } from "@/lib/queue";
import { newId } from "@/lib/ticket";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) fails++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function mkEvent(orgId: string, quota: number, rate: number, opensAt = new Date(Date.now() - 1000)) {
  const id = newId();
  await db.insert(schema.event).values({
    id, orgId, slug: `qtest-${id}`, title: "QTEST", startsAt: new Date(Date.now() + 86400_000), opensAt,
    location: "x", quota, releaseRate: rate, status: "published",
  });
  return id;
}
const statusCount = async (eventId: string) => {
  const rows = await db.select({ s: schema.queueEntry.status, n: count() }).from(schema.queueEntry)
    .where(eq(schema.queueEntry.eventId, eventId)).groupBy(schema.queueEntry.status);
  return Object.fromEntries(rows.map((r) => [r.s, r.n])) as Record<string, number>;
};
const regCount = async (eventId: string) =>
  (await db.select({ n: count() }).from(schema.registration).where(eq(schema.registration.eventId, eventId)))[0].n;

async function main() {
  const [org] = await db.select({ id: schema.organization.id }).from(schema.organization).where(eq(schema.organization.slug, "cloud-jakarta"));
  const users = await db.select({ id: schema.user.id, name: schema.user.name, email: schema.user.email })
    .from(schema.user).where(like(schema.user.email, "%@peserta.warin.test")).limit(80);
  const created: string[] = [];

  // A: 80 orang menekan bersamaan (+ 80 klik dobel), kuota 20
  const A = await mkEvent(org.id, 20, 1000); created.push(A);
  await Promise.all([...users, ...users].map((u) => enqueue(A, u.id)));
  const posRows = await db.select({ p: schema.queueEntry.position }).from(schema.queueEntry).where(eq(schema.queueEntry.eventId, A));
  ok(posRows.length === 80, `A: 160 klik dari 80 akun → ${posRows.length} nomor (harus 80)`);
  ok(new Set(posRows.map((r) => r.p)).size === posRows.length, "A: semua nomor antrean unik");
  await Promise.all(Array.from({ length: 30 }, () => advanceQueue(A)));
  let sc = await statusCount(A);
  ok(sc.holding === 20 && sc.waiting === 60, `A: 30 advance paralel → holding=${sc.holding} (≤ kuota 20), waiting=${sc.waiting}`);
  const results = await Promise.allSettled(users.map((u) => claimSeat(A, u, null)));
  const won = results.filter((r) => r.status === "fulfilled").length;
  ok(won === 20 && (await regCount(A)) === 20, `A: 80 klaim paralel → ${won} tiket (harus 20, tidak lebih)`);
  // pemegang terawal dilepas duluan (FIFO)
  const holders = await db.select({ p: schema.queueEntry.position }).from(schema.queueEntry)
    .where(and(eq(schema.queueEntry.eventId, A), eq(schema.queueEntry.status, "done")));
  ok(Math.max(...holders.map((h) => h.p)) === 20, "A: yang dapat tiket adalah nomor 1–20 (FIFO)");
  await advanceQueue(A);
  sc = await statusCount(A);
  ok(!sc.holding, "A: setelah kuota habis, tidak ada yang dilepas lagi");
  const snap = await getQueueSnapshot(A, users[50].id);
  ok(snap?.state === "sold_out", `A: peserta yang masih menunggu melihat state=${snap?.state}`);
  // klaim dobel oleh pemenang ditolak
  const dup = await claimSeat(A, users[0], null).then(() => "ok", (e) => e.constructor.name);
  ok(dup !== "ok", `A: klaim kedua oleh akun yang sama ditolak (${dup})`);

  // B: waktu tahan habis → kursi kembali ke antrean
  const B = await mkEvent(org.id, 5, 1000); created.push(B);
  for (const u of users.slice(0, 10)) await enqueue(B, u.id);
  await advanceQueue(B);
  sc = await statusCount(B);
  ok(sc.holding === 5 && sc.waiting === 5, `B: kuota 5 → holding=${sc.holding}, waiting=${sc.waiting}`);
  await claimSeat(B, users[0], "081234567890");
  await db.execute(sql`update queue_entry set hold_expires_at = now() - interval '1 second'
    where event_id = ${B} and status = 'holding' and position in (2, 3)`);
  await sleep(200); // 1000/menit = 1 orang per 60 ms
  await advanceQueue(B);
  sc = await statusCount(B);
  ok(sc.expired === 2 && sc.holding === 4 && sc.done === 1, `B: 2 kedaluwarsa → expired=${sc.expired}, holding=${sc.holding}, done=${sc.done}`);
  const late = await claimSeat(B, users[1], null).then(() => "ok", (e) => e.constructor.name);
  ok(late === "HoldExpiredError", `B: pemegang yang kedaluwarsa tidak bisa klaim (${late})`);
  const s1 = await getQueueSnapshot(B, users[1].id);
  ok(s1?.state === "expired", `B: snapshot pemegang kedaluwarsa = ${s1?.state}`);
  await enqueue(B, users[1].id);
  const s2 = await getQueueSnapshot(B, users[1].id);
  ok(s2?.state === "waiting" && s2.position === 11, `B: antre lagi → masuk di belakang (#${s2 && "position" in s2 ? s2.position : "?"})`);

  // C: kecepatan pelepasan 60/menit
  const C = await mkEvent(org.id, 100, 60, new Date()); created.push(C);
  for (const u of users.slice(0, 10)) await enqueue(C, u.id);
  await advanceQueue(C);
  const h1 = (await statusCount(C)).holding ?? 0;
  await sleep(2100);
  await advanceQueue(C);
  const h2 = (await statusCount(C)).holding ?? 0;
  ok(h1 === 1 && h2 === 3, `C: 60/menit → langsung 1 dilepas (${h1}), setelah ~2 detik total 3 (${h2})`);

  // D: jeda
  await db.update(schema.event).set({ queuePaused: true }).where(eq(schema.event.id, C));
  await sleep(1100);
  await advanceQueue(C);
  ok(((await statusCount(C)).holding ?? 0) === h2, "D: antrean dijeda → tidak ada yang dilepas");
  const sp = await getQueueSnapshot(C, users[9].id);
  ok(sp?.state === "waiting" && sp.paused && sp.etaMin === null, "D: peserta melihat status dijeda");

  // E: belum jam buka
  const E = await mkEvent(org.id, 10, 100, new Date(Date.now() + 3600_000)); created.push(E);
  const se = await getQueueSnapshot(E, users[0].id);
  ok(se?.state === "not_open", `E: sebelum jam buka state=${se?.state}`);

  // F: tanpa antrean virtual → semua langsung memegang kursi, tetap dibatasi kuota
  const F = await mkEvent(org.id, 15, 1); created.push(F);
  await db.update(schema.event).set({ queueEnabled: false }).where(eq(schema.event.id, F));
  await Promise.all(users.slice(0, 40).map((u) => enqueue(F, u.id)));
  await Promise.all(Array.from({ length: 10 }, () => advanceQueue(F)));
  const sf = await statusCount(F);
  ok(sf.holding === 15 && sf.waiting === 25, `F: tanpa antrean, kuota 15, rate 1/menit → holding=${sf.holding} (harus 15), waiting=${sf.waiting}`);
  const sw = await getQueueSnapshot(F, users[39].id);
  ok(sw?.state === "waiting" && sw.etaMin === null, "F: yang menunggu kursi tidak diberi perkiraan waktu");

  await db.delete(schema.event).where(inArray(schema.event.id, created));
  console.log(fails ? `\n${fails} GAGAL` : "\nSemua lulus");
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
