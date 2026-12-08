/**
 * Data demo untuk screenshot & video. Idempoten: data akun demo lama dihapus dulu.
 *   npm run seed
 *
 * Semua akun memakai password: warin123
 *   demo@warin.test     Pemilik  Komunitas Cloud Jakarta
 *   staf@warin.test     Staf     Komunitas Cloud Jakarta (hanya nama + kode peserta, check-in)
 *   bem@warin.test      Pemilik  BEM Fasilkom UI (bukti isolasi tenant)
 *   peserta@warin.test  Peserta  punya tiket Workshop + Meetup, belum punya tiket Seminar
 *
 * Seminar Karier Cloud 2026 dibuka 15 menit setelah seed dijalankan, jadi
 * hitung mundur dan war tiketnya bisa didemokan langsung.
 */
import { config } from "dotenv";
import { inArray, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { hashPassword } from "better-auth/crypto";
import { customAlphabet } from "nanoid";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import QRCode from "qrcode";
import { Pool } from "pg";
import { readFile } from "node:fs/promises";
import * as schema from "../src/db/schema";

config({ path: ".env.local", quiet: true });

const PASSWORD = "warin123";
const id = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 16);
const code = customAlphabet("23456789ABCDEFGHJKMNPQRSTUVWXYZ", 8);
const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });
const s3 = process.env.S3_BUCKET
  ? new S3Client({
      region: process.env.AWS_REGION ?? "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    })
  : null;

const FIRST = ["Andi", "Budi", "Citra", "Dewi", "Eka", "Fajar", "Gita", "Hana", "Indra", "Joko", "Kirana", "Laras", "Made", "Oki", "Putri", "Raka", "Salsa", "Tegar", "Umi", "Vino", "Wulan", "Yoga", "Zahra", "Rizky"];
const LAST = ["Pratama", "Saputra", "Wijaya", "Lestari", "Nugraha", "Kusuma", "Hidayat", "Rahmawati", "Siregar", "Putra", "Halim", "Santoso"];

const MIN = 60_000;
const wib = (s: string) => new Date(`${s.replace(" ", "T")}:00+07:00`);
const ago = (ms: number) => new Date(Date.now() - ms);

let hash = "";
type User = { id: string; name: string; email: string };

async function createUser(email: string, name: string): Promise<User> {
  const userId = id();
  await db.insert(schema.user).values({ id: userId, name, email, emailVerified: true });
  await db.insert(schema.account).values({ id: id(), accountId: userId, providerId: "credential", userId, password: hash });
  return { id: userId, name, email };
}

/** Peserta seed: akun sungguhan (bisa login), email @peserta.warin.test. */
async function createParticipants(n: number, offset: number): Promise<User[]> {
  const users = Array.from({ length: n }, (_, k) => {
    const i = k + offset;
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`;
    return { id: id(), name, email: `${name.toLowerCase().replace(" ", ".")}${i}@peserta.warin.test` };
  });
  await db.insert(schema.user).values(users.map((u) => ({ ...u, emailVerified: true })));
  await db
    .insert(schema.account)
    .values(users.map((u) => ({ id: id(), accountId: u.id, providerId: "credential", userId: u.id, password: hash })));
  return users;
}

async function createOrg(owner: User, name: string, slug: string) {
  const orgId = id();
  const now = new Date();
  await db.insert(schema.organization).values({ id: orgId, name, slug, createdAt: now });
  await db.insert(schema.member).values({ id: id(), organizationId: orgId, userId: owner.id, role: "owner", createdAt: now });
  return orgId;
}

async function addMember(orgId: string, user: User, role: "member") {
  await db.insert(schema.member).values({ id: id(), organizationId: orgId, userId: user.id, role, createdAt: new Date() });
}

async function uploadTicket(c: string) {
  if (!s3) return;
  const png = await QRCode.toBuffer(`${appUrl}/t/${c}`, { type: "png", width: 512, margin: 2 });
  await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: `tickets/${c}.png`, Body: png, ContentType: "image/png" }));
}

type EventInput = {
  title: string;
  slug: string;
  startsAt: Date;
  opensAt: Date;
  location: string;
  quota: number;
  releaseRate: number;
  status: "draft" | "published";
  description: string;
};

/**
 * Event + riwayat antrean. `holders` dapat tiket (urutan antrean = urutan daftar),
 * `checkedIn` dari mereka sudah hadir, `waiting` masih di ruang tunggu.
 */
async function createEvent(
  orgId: string,
  e: EventInput,
  opts: { holders?: User[]; checkedIn?: number; waiting?: User[]; expired?: User[]; poster?: string } = {},
) {
  const eventId = id();
  let posterKey: string | null = null;
  if (s3 && opts.poster) {
    posterKey = `posters/${orgId}/${eventId}-seed.jpg`;
    const body = await readFile(new URL(`./seed-assets/${opts.poster}`, import.meta.url));
    await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: posterKey, Body: body, ContentType: "image/jpeg" }));
  }
  const holders = opts.holders ?? [];
  const expired = opts.expired ?? [];
  const waiting = opts.waiting ?? [];
  const total = holders.length + expired.length + waiting.length;
  await db.insert(schema.event).values({
    id: eventId,
    orgId,
    ...e,
    posterKey,
    queueCounter: total,
    releasedUntil: total ? new Date() : null,
  });

  const opened = e.opensAt.getTime();
  const entries: (typeof schema.queueEntry.$inferInsert)[] = [];
  const regs: (typeof schema.registration.$inferInsert)[] = [];
  let pos = 0;
  holders.forEach((u, i) => {
    pos++;
    const released = new Date(opened + pos * 1500);
    const done = new Date(released.getTime() + 40_000 + (i % 5) * 9_000);
    entries.push({ id: id(), eventId, userId: u.id, position: pos, status: "done", releasedAt: released, endedAt: done, createdAt: new Date(opened + pos * 200) });
    regs.push({
      id: id(),
      eventId,
      userId: u.id,
      name: u.name,
      email: u.email,
      phone: i % 4 === 3 ? null : `0812${String(30000000 + i * 7919).slice(0, 8)}`,
      code: code(),
      createdAt: done,
      checkedInAt: i < (opts.checkedIn ?? 0) ? new Date(e.startsAt.getTime() - 30 * MIN + i * 95_000) : null,
    });
  });
  expired.forEach((u) => {
    pos++;
    const released = new Date(opened + pos * 1500);
    entries.push({ id: id(), eventId, userId: u.id, position: pos, status: "expired", releasedAt: released, holdExpiresAt: new Date(released.getTime() + 5 * MIN), endedAt: new Date(released.getTime() + 5 * MIN), createdAt: new Date(opened + pos * 200) });
  });
  waiting.forEach((u) => {
    pos++;
    entries.push({ id: id(), eventId, userId: u.id, position: pos, status: "waiting", createdAt: new Date(opened + pos * 200) });
  });
  if (entries.length) await db.insert(schema.queueEntry).values(entries);
  if (regs.length) await db.insert(schema.registration).values(regs);
  await Promise.all(regs.map((r) => uploadTicket(r.code)));
  return { eventId, codes: regs.map((r) => r.code) };
}

async function main() {
  hash = await hashPassword(PASSWORD);

  // Bersihkan akun demo lama.
  const old = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(or(like(schema.user.email, "%@warin.test"), like(schema.user.email, "%@peserta.warin.test")));
  if (old.length) {
    const ids = old.map((u) => u.id);
    const orgs = await db.select({ orgId: schema.member.organizationId }).from(schema.member).where(inArray(schema.member.userId, ids));
    if (orgs.length) await db.delete(schema.organization).where(inArray(schema.organization.id, orgs.map((m) => m.orgId)));
    await db.delete(schema.user).where(inArray(schema.user.id, ids));
  }

  const rani = await createUser("demo@warin.test", "Rani Panitia");
  const dimas = await createUser("staf@warin.test", "Dimas Relawan");
  const bayu = await createUser("bem@warin.test", "Bayu Ketua");
  const nadia = await createUser("peserta@warin.test", "Nadia Putri");
  const crowd = await createParticipants(130, 0);

  const komunitas = await createOrg(rani, "Komunitas Cloud Jakarta", "cloud-jakarta");
  await addMember(komunitas, dimas, "member");
  await db.insert(schema.invitation).values({
    id: id(),
    organizationId: komunitas,
    email: "sari.relawan@contoh.id",
    role: "member",
    status: "pending",
    expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
    inviterId: rani.id,
  });

  await createEvent(
    komunitas,
    {
      title: "Seminar Karier Cloud 2026",
      slug: "seminar-karier-cloud-2026",
      startsAt: wib("2026-12-19 09:00"),
      opensAt: new Date(Date.now() + 15 * MIN),
      location: "Aula Serbaguna, Jl. Kemang Raya 12, Jakarta Selatan",
      quota: 100,
      releaseRate: 50,
      status: "published",
      description:
        "Kenalan dengan karier di bidang cloud bareng praktisi dari startup dan perusahaan teknologi.\n\nAgenda:\n• 09.00 Registrasi & check-in\n• 09.30 Talk: Perjalanan jadi Cloud Engineer\n• 10.30 Panel: SaaS di Indonesia\n• 12.00 Networking\n\nGratis dan terbuka untuk umum. Bawa tiket QR dari HP.",
    },
    { poster: "seminar.jpg" },
  );

  const workshop = await createEvent(
    komunitas,
    {
      title: "Workshop Docker & Kubernetes untuk Pemula",
      slug: "workshop-docker-kubernetes",
      startsAt: wib("2027-01-09 13:00"),
      opensAt: ago(2 * 24 * 60 * MIN),
      location: "Ruang Kelas Lt. 3, Jl. Kemang Raya 12, Jakarta Selatan",
      quota: 40,
      releaseRate: 5,
      status: "published",
      description: "Hands-on: containerize aplikasi, deploy ke cluster, dan scaling. Bawa laptop dengan Docker terpasang.",
    },
    { holders: [nadia, ...crowd.slice(0, 27)], expired: crowd.slice(27, 30), waiting: crowd.slice(30, 42), poster: "workshop.jpg" },
  );

  await createEvent(
    komunitas,
    {
      title: "Meetup Akhir Tahun Komunitas 2026",
      slug: "meetup-akhir-tahun-2026",
      startsAt: wib("2027-01-16 18:00"),
      opensAt: wib("2027-01-06 19:00"),
      location: "Rooftop Kemang, Jakarta Selatan",
      quota: 80,
      releaseRate: 40,
      status: "draft",
      description: "Detail menyusul.",
    },
    { poster: "meetup.jpg" },
  );

  const bem = await createOrg(bayu, "BEM Fasilkom UI", "bem-fasilkom");
  await createEvent(
    bem,
    {
      title: "Open House Fasilkom 2027",
      slug: "open-house-fasilkom",
      startsAt: wib("2027-01-06 10:00"),
      opensAt: wib("2026-12-20 10:00"),
      location: "Gedung Baru Fasilkom UI",
      quota: 200,
      releaseRate: 100,
      status: "published",
      description: "Tur kampus, lab riset, dan demo proyek mahasiswa. Terbuka untuk siswa SMA dan umum.",
    },
    { poster: "openhouse.jpg" },
  );
  await createEvent(
    bem,
    {
      title: "Meetup Cloud Native Jakarta",
      slug: "meetup-cloud-native",
      startsAt: wib("2026-11-28 18:00"),
      opensAt: wib("2026-11-20 19:00"),
      location: "Rooftop Kemang, Jakarta Selatan",
      quota: 80,
      releaseRate: 30,
      status: "published",
      description: "Ngobrol santai soal Kubernetes, observability, dan platform engineering.",
    },
    { holders: [nadia, ...crowd.slice(42, 121)], checkedIn: 71, expired: crowd.slice(121, 125) },
  );

  console.log("Seed selesai. Password semua akun: " + PASSWORD);
  console.log("  demo@warin.test     Pemilik Komunitas Cloud Jakarta");
  console.log("  staf@warin.test     Staf    Komunitas Cloud Jakarta");
  console.log("  bem@warin.test      Pemilik BEM Fasilkom UI");
  console.log("  peserta@warin.test  Peserta (Nadia Putri)");
  console.log(`  War tiket dibuka 15 menit lagi: ${appUrl}/o/cloud-jakarta/seminar-karier-cloud-2026`);
  console.log(`  Contoh tiket: ${appUrl}/t/${workshop.codes[0]}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
