# Arsitektur: Warin

## Diagram

```mermaid
flowchart TD
    browser["Browser penyelenggara / peserta"]
    duckdns["DuckDNS<br/>warin.duckdns.org"]

    subgraph ec2["EC2 t3.medium · IP publik dinamis · LabInstanceProfile (LabRole)"]
        subgraph dokku["Dokku"]
            nginx["nginx<br/>reverse proxy + TLS (Let's Encrypt)"]
            app["app warin<br/>container Next.js"]
            db[("service warin-db<br/>PostgreSQL")]
        end
        cron["cron duckdns-update<br/>saat boot + tiap 5 menit"]
    end

    s3[("S3 bucket (private)<br/>posters/ · tickets/ · backups/")]
    lambda["Lambda warin-ticket-qr"]

    browser -. "DNS" .-> duckdns
    cron -- "perbarui IP" --> duckdns
    browser -- "HTTPS, poll /api/queue tiap 3 detik" --> nginx
    nginx --> app
    app -- "DATABASE_URL" --> db
    app -- "buat presigned URL" --> s3
    browser -- "presigned PUT / GET" --> s3
    app -- "Invoke (async, Event)" --> lambda
    lambda -- "tulis tickets/{code}.png" --> s3
```

Browser mengupload poster **langsung ke S3** lewat presigned URL, jadi file tidak lewat server app.

**Lambda tidak menyentuh database.** Ia hanya menulis `tickets/{code}.png`, dan app sudah tahu key itu dari awal. Postgres jadi tidak perlu dibuka ke internet dan tidak butuh konfigurasi VPC.

**Antrean tidak butuh worker atau message broker.** Pelepasan antrean dihitung secara *lazy* setiap kali ada yang meminta status (poll peserta atau monitor panitia), dan Postgres menjadi satu-satunya sumber kebenaran. Lihat "Antrean virtual" di bawah.

## Pemetaan ke model layanan cloud (bahan laporan)

| Lapisan | Komponen |
|---|---|
| IaaS | EC2, S3 |
| PaaS | Dokku (build dari `git push`, routing, TLS, service DB) |
| FaaS / serverless | AWS Lambda |
| SaaS | Warin (produk yang dipakai tenant) |

## Stack + alasan

| Komponen | Pilihan | Alasan |
|---|---|---|
| Bahasa | TypeScript | Satu bahasa untuk frontend, backend, dan Lambda. Type-safety mengurangi bug saat kerja paralel. |
| Framework | Next.js (App Router, `output: "standalone"`) | Frontend + backend dalam satu app dan satu deploy. Server Actions menggantikan REST API terpisah. |
| UI | Tailwind CSS + shadcn/ui | Tampilan rapi dengan cepat dan konsisten. |
| Auth & tenant | Better Auth + organization plugin | Signup/login, organisasi, member, role, dan undangan sudah tersedia. Tenant = organization. |
| ORM | Drizzle ORM + drizzle-kit | Skema ditulis sebagai kode TypeScript, migrasi berupa file SQL yang bisa ditinjau. Ringan. |
| Database | PostgreSQL via `dokku-postgres` | Data relasional (org → event → antrean → tiket). Row lock (`FOR UPDATE`, `SKIP LOCKED`), unique index parsial, dan transaksi menjaga antrean tetap adil dan kuota tidak bocor walau ribuan klik datang bersamaan. |
| Object storage | Amazon S3 (private + presigned URL) | Penyimpanan file yang tahan lama dan murah. Presigned URL bikin bucket tidak perlu publik dan beban upload tidak lewat server. |
| Serverless | AWS Lambda (Node.js), dipanggil async | Generate QR dipisah dari request ambil tiket, jadi respons tetap cepat saat war. Contoh pola event-driven. |
| Scan QR | `html5-qrcode` | Kamera HP langsung dari browser, tanpa aplikasi native. |
| Compute + PaaS | EC2 + Dokku | Deploy dengan `git push` ala Heroku tapi self-hosted. Gratis di kredit Learner Lab. |
| HTTPS + domain | `dokku-letsencrypt` + DuckDNS (`warin.duckdns.org`) | Kamera browser wajib HTTPS. IP publik EC2 berganti tiap instance di-start, jadi cron di EC2 memperbarui DuckDNS. Sertifikat terikat ke nama domain, bukan ke IP. |
| Kredensial AWS | Instance profile `LabInstanceProfile` | Tidak ada access key di kode atau env. Kredensial dirotasi otomatis oleh AWS. |

### Alternatif yang dipertimbangkan lalu ditolak

- **Kubernetes/EKS**: terlalu berat untuk 12 hari dan satu app. Dibahas sebagai rencana skala.
- **RDS**: lebih managed, tapi setup VPC/security group menambah waktu. Diganti dengan backup Postgres ke S3.
- **Full serverless (API Gateway + Lambda + DynamoDB)**: cold start dan pemodelan relasional di NoSQL menambah kompleksitas.
- **Antrean dengan Redis/SQS + worker**: lebih skalabel untuk jutaan pengguna, tapi menambah layanan yang harus dijaga. Untuk skala tugas ini, Postgres + pelepasan lazy cukup dan mudah dibuktikan benar (`npm run queue:check`).
- **WebSocket untuk ruang tunggu**: poll 3 detik lebih sederhana di belakang nginx Dokku dan cukup untuk tampilan posisi.
- **Elastic IP (+ sslip.io)**: rencana awal. Memberi IP tetap, tetapi tetap ditagih saat instance mati, padahal Learner Lab menghentikan EC2 tiap sesi berakhir. Diganti DuckDNS: gratis dan URL-nya lebih rapi, dengan konsekuensi jeda DNS beberapa menit setelah instance di-start dan kemungkinan diblokir pemblokir DNS tertentu.
- **Elastic Beanstalk**: kendali lebih sedikit dan dukungannya di Learner Lab tidak pasti. Dokku lebih transparan.
- **Amazon SES (email)**: dibatasi di Learner Lab. Tiket disimpan di akun peserta (Tiket saya).

## Struktur repo

```
.
├── AGENTS.md
├── docs/
├── app/                      # Next.js
│   ├── src/
│   │   ├── app/              # routes (lihat tabel route)
│   │   ├── components/       # ui/ (shadcn) + app/ (komponen aplikasi)
│   │   ├── db/
│   │   │   ├── schema.ts     # skema Drizzle (termasuk tabel Better Auth)
│   │   │   └── index.ts      # koneksi pg + drizzle
│   │   ├── lib/
│   │   │   ├── auth.ts       # konfigurasi Better Auth (server)
│   │   │   ├── tenant.ts     # requireUser(), requireTenant(), requireManager(), requireEventInOrg()
│   │   │   ├── limits.ts     # MAX_QUOTA (5.000 kursi per event)
│   │   │   ├── queue.ts      # enqueue(), advanceQueue(), getQueueSnapshot(), claimSeat()
│   │   │   ├── phase.ts      # fase event (draf / dibuka dalam / berjalan / dijeda / habis / selesai)
│   │   │   ├── queries.ts    # query dashboard, publik, tiket saya
│   │   │   ├── s3.ts         # presign put/get
│   │   │   └── ticket.ts     # generateCode(), requestTicketImage()
│   │   └── actions/          # server actions: auth, org, events, queue, registration (check-in), team
│   ├── drizzle/              # file migrasi SQL hasil drizzle-kit
│   ├── scripts/seed.ts       # data demo (+ seed-assets/ poster)
│   ├── scripts/queue-check.ts # uji konkurensi antrean ke DB lokal
│   ├── scripts/setup-local.mjs # bikin bucket MinIO lokal
│   ├── scripts/migrate.mjs   # dijalankan di predeploy Dokku
│   ├── Dockerfile
│   ├── app.json              # predeploy + healthcheck Dokku
│   └── package.json
├── lambda/ticket-qr/         # source Lambda
│   ├── index.mjs
│   ├── test-local.mjs        # jalankan handler ke MinIO lokal
│   └── package.json
└── compose.yaml              # Postgres + MinIO untuk dev lokal
```

> Dokku men-deploy dari root repo. Karena app ada di `app/`, pakai `dokku builder:set warin build-dir app`, atau `git subtree push --prefix app dokku main` (lihat DEPLOY.md).

## Data model

Tabel Better Auth (dibuat oleh generator Better Auth): `user`, `session`, `account`, `verification`, `organization`, `member`, `invitation`. `session.activeOrganizationId` menandai tenant yang sedang aktif. Peserta dan penyelenggara memakai tabel `user` yang sama; yang membedakan hanya keanggotaan di `member`.

Tabel milik app:

```sql
event (
  id             text PRIMARY KEY,                -- nanoid
  org_id         text NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  slug           text NOT NULL,
  title          text NOT NULL,
  description    text NOT NULL DEFAULT '',
  starts_at      timestamptz NOT NULL,
  location       text NOT NULL,
  quota          integer NOT NULL CHECK (quota > 0),
  poster_key     text,                            -- key S3, contoh posters/{orgId}/{eventId}-{nanoid}.jpg
  status         text NOT NULL DEFAULT 'draft',   -- 'draft' | 'published'
  opens_at       timestamptz NOT NULL,            -- jam buka pendaftaran (< starts_at)
  queue_enabled  boolean NOT NULL DEFAULT true,   -- false = siapa pun langsung memegang kursi
  release_rate   integer NOT NULL DEFAULT 50 CHECK (release_rate > 0),  -- orang/menit
  queue_paused   boolean NOT NULL DEFAULT false,
  queue_counter  integer NOT NULL DEFAULT 0,      -- nomor antrean terakhir (FIFO)
  released_until timestamptz,                     -- titik token bucket pelepasan antrean
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, slug)
)

queue_entry (
  id              text PRIMARY KEY,
  event_id        text NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  user_id         text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  position        integer NOT NULL,               -- nomor antrean
  status          text NOT NULL DEFAULT 'waiting',-- waiting | holding | done | expired | left
  released_at     timestamptz,                    -- kapan dapat giliran
  hold_expires_at timestamptz,                    -- released_at + 5 menit
  ended_at        timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, position)
)
CREATE UNIQUE INDEX queue_one_active_per_user ON queue_entry (event_id, user_id)
  WHERE status IN ('waiting', 'holding');        -- satu nomor aktif per akun per event
CREATE INDEX ON queue_entry (event_id, status, position);

registration (                                    -- = tiket
  id            text PRIMARY KEY,
  event_id      text NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  user_id       text REFERENCES "user"(id) ON DELETE SET NULL,
  name          text NOT NULL,                    -- dari akun
  email         text NOT NULL,                    -- dari akun, lowercase
  phone         text,                             -- opsional, 9–15 digit
  code          text NOT NULL UNIQUE,             -- 8 karakter, alfabet tanpa 0/O/1/I
  checked_in_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, email),
  UNIQUE (event_id, user_id)                      -- satu akun satu tiket per event
)
CREATE INDEX ON registration (event_id);
CREATE INDEX ON registration (user_id);
```

## Route

| Route | Akses | Isi |
|---|---|---|
| `/` | publik | Landing: hero, alur antrean, fitur, FAQ |
| `/sign-up`, `/sign-in` | publik | Auth. `?next=` kembali ke event asal |
| `/onboarding` | login, belum punya org | "Jadi penyelenggara": bikin organisasi, atau buka undangan yang menunggu |
| `/undangan/[id]` | publik (pemegang link) | Terima/tolak undangan tim. Email sesi harus sama dengan email undangan |
| `/tiket` | login | Tiket saya: akan datang + selesai |
| `/dashboard` | anggota org | Daftar event org + fase antrean |
| `/dashboard/events/new` | Pemilik | Form event + jam buka & antrean |
| `/dashboard/events/[id]` | anggota org | Pantauan antrean live + peserta (Staf: nama + kode saja) |
| `/dashboard/events/[id]/edit` | Pemilik | Edit event, poster, publikasi, hapus |
| `/dashboard/events/[id]/check-in` | anggota org | Scanner QR + input kode |
| `/dashboard/team` | Pemilik | Undang Staf (link), hapus anggota, batalkan undangan |
| `/o/[orgSlug]` | publik | Halaman publik org: semua event published |
| `/o/[orgSlug]/[eventSlug]` | publik | Info event + hitung mundur + Masuk antrean |
| `/o/[orgSlug]/[eventSlug]/antrean` | login | Ruang tunggu / Giliranmu / hasil |
| `/t/[code]` | publik (pemegang link) | Tiket QR |
| `/api/auth/[...all]` | — | Handler Better Auth, hanya `ok` dan `get-session`. Endpoint lain dijawab 404 karena semua perubahan lewat server action, tempat aturan app dicek |
| `/api/queue/[eventId]` | login | Snapshot antrean akun ini (JSON, `no-store`), dipoll ruang tunggu |
| `/api/events/[id]/export` | Pemilik | CSV (Staf → 403) |
| `/api/health` | publik | `200 ok` + cek `SELECT 1`, dipakai healthcheck Dokku |

## Aturan inti

### Isolasi tenant
- `requireTenant()` membaca sesi lalu mengembalikan `{ user, org, role }`. Tanpa sesi → `/sign-in`. Belum punya org → `/onboarding`. `requireManager()` menambah syarat peran Pemilik.
- **Semua** query `event` di area dashboard memakai `WHERE org_id = orgId`. Akses ke event by id lewat `requireEventInOrg(eventId, orgId)`, yang mengembalikan 404 kalau event bukan milik org.
- `orgId` **tidak pernah** diambil dari form, query string, atau body request.

### Antrean virtual (`lib/queue.ts`)

**Ambil nomor (`enqueue`).** Satu statement:
```sql
WITH c AS (UPDATE event SET queue_counter = queue_counter + 1 WHERE id = $1 RETURNING queue_counter)
INSERT INTO queue_entry (id, event_id, user_id, position) SELECT $id, $1, $user, queue_counter FROM c
ON CONFLICT (event_id, user_id) WHERE status IN ('waiting','holding') DO NOTHING;
```
Update baris event mengurutkan semua klik secara serial, jadi nomor selalu urut sesuai siapa duluan (FIFO). Klik kedua dari akun yang sama ditolak unique index parsial. Server menolak sebelum jam buka, setelah acara, atau kalau kuota sudah penuh.

**Lepas antrean (`advanceQueue`).** Dipanggil setiap poll peserta, saat masuk antrean, dan saat monitor dibuka. Dalam satu transaksi:
1. `SELECT ... FROM event WHERE id=$1 FOR UPDATE SKIP LOCKED`. Kalau proses lain sedang melepas, panggilan ini dilewati (tidak ada antrean lock).
2. Kursi `holding` yang `hold_expires_at` sudah lewat → `expired` (kursi kembali).
3. Kalau event tidak published / dijeda / belum jam buka / sudah lewat → selesai.
4. Token bucket: `token = (now − released_until) / (60s / release_rate)`, maksimal jatah satu menit. Antrean dimatikan → token tak terbatas.
5. `n = min(token, kuota − terdaftar − holding)`. Ambil `n` entri `waiting` dengan `position` terkecil (`FOR UPDATE SKIP LOCKED`) → `holding`, `hold_expires_at = now + 5 menit`.
6. Majukan `released_until`. Jatah yang tidak terpakai tidak ditabung.

Invarian: **terdaftar + holding ≤ kuota** setiap saat, jadi siapa pun yang mendapat giliran pasti kebagian kursi.

**Ambil tiket (`claimSeat`).** Satu transaksi: kunci baris event `FOR UPDATE` → pastikan akun punya entri `holding` yang belum kedaluwarsa → hitung tiket `< kuota` → `INSERT registration` (nama + email dari akun) → entri jadi `done`. `UNIQUE(event_id, user_id)` mencegah tiket ganda. Setelah commit, QR diminta ke Lambda lewat `after()` lalu peserta diarahkan ke `/tiket?baru={code}`.

**Snapshot (`getQueueSnapshot`).** Status untuk satu akun: `not_open | none | waiting{position, ahead, etaMin, paused} | holding{holdExpiresAt} | expired | left | sold_out | closed | done{code}` + sisa kursi + jam server (dipakai hitung mundur supaya tidak bergantung jam HP).

**Jeda.** `queue_paused = true` menghentikan pelepasan. Saat dilanjutkan, `released_until` di-reset ke sekarang supaya tidak ada lonjakan.

Bukti: `npm run queue:check` menjalankan skenario konkuren ke DB lokal (160 klik dari 80 akun → 80 nomor unik; 80 klaim paralel di kuota 20 → tepat 20 tiket sesuai urutan; kedaluwarsa, antre lagi, kecepatan, jeda, tanpa antrean).

### Check-in (atomik)
```sql
UPDATE registration SET checked_in_at = now()
WHERE code = $code AND event_id = $eventId AND checked_in_at IS NULL
RETURNING name;
```
- Ada baris yang kembali → ✅.
- Tidak ada → cari `code` + `event_id`. Kalau ketemu → ⚠️ sudah check-in jam `checked_in_at`. Kalau tidak → ❌.
- Isi QR = URL tiket `https://<app>/t/{code}`. Scanner mengambil segmen terakhir URL sebagai kode. Input manual menerima kode langsung.

### Peran
| | Pemilik | Staf |
|---|---|---|
| Kelola event, jeda antrean | ✓ | – |
| Lihat email/HP peserta, ekspor CSV | ✓ | – (CSV → 403) |
| Pantau antrean, check-in | ✓ | ✓ |
| Undang / hapus Staf | ✓ | – |
| Antre / ambil tiket di event organisasi sendiri | – | – |

Di database perannya `owner` dan `member`. Semua dicek di server (`requireManager`, `actions/team.ts`), bukan hanya disembunyikan di UI.

### File
- Poster: server action memvalidasi tenant, lalu mengembalikan presigned PUT (key `posters/{orgId}/{eventId}-{nanoid}.{ext}`, `Content-Type` `image/jpeg|png|webp`, kedaluwarsa 5 menit). Setelah upload sukses, klien memanggil action yang menyimpan `poster_key`.
- Saat render, poster dan tiket dibaca lewat presigned GET (kedaluwarsa 1 jam). Bucket tetap private.

### Lambda `warin-ticket-qr`
- Input: `{ "code": "ABCD2345", "url": "https://.../t/ABCD2345" }`.
- Pakai npm `qrcode` (`toBuffer`, PNG, lebar 512), lalu `PutObject` ke `tickets/{code}.png`.
- App memanggil dengan `InvocationType: "Event"`. Kalau gagal invoke, tiket tetap terbit. Halaman tiket mencoba ulang kalau gambar belum ada.
- Role: `LabRole`. Env: `BUCKET`.

## Environment variable (app)

| Var | Contoh | Sumber |
|---|---|---|
| `DATABASE_URL` | `postgres://...` | otomatis dari `dokku postgres:link` |
| `BETTER_AUTH_SECRET` | 32+ byte acak | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` / `APP_URL` | `https://warin.duckdns.org` | manual |
| `AWS_REGION` | `us-east-1` | manual |
| `S3_BUCKET` | `warin-<kelompok>` | manual |
| `TICKET_LAMBDA` | `warin-ticket-qr` | manual |

Tidak ada `AWS_ACCESS_KEY_ID`. Kredensial datang dari instance profile.

Lokal: `compose.yaml` menjalankan Postgres + MinIO (API kompatibel S3). App memakai `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE=true`, dan access key MinIO. `TICKET_LAMBDA` kosong berarti QR dibuat langsung di proses app. Kalau `S3_BUCKET` kosong, upload poster nonaktif dan QR tiket ditampilkan sebagai data URL. Lihat `app/.env.example`.

## Catatan implementasi

- Next.js 16 dengan **Cache Components dimatikan** (model rendering dinamis klasik). Semua halaman dashboard/publik membaca DB per request. `revalidatePath` tetap dipanggil setelah mutasi.
- Ruang tunggu mem-poll `/api/queue/[eventId]` tiap 3 detik saat menunggu dan tiap 10 detik setelah giliran. Monitor panitia memakai `router.refresh()` tiap 3 detik saat antrean berjalan.
- Hitung mundur memakai selisih jam server (`serverNow`) supaya tombol aktif tepat di jam buka walau jam HP peserta melenceng. Saat nol, halaman di-refresh dan server tetap memvalidasi jam buka.
- Generate QR dijadwalkan dengan `after()` dari `next/server`, sehingga redirect ke Tiket saya tidak menunggu QR selesai.
- Setelah masuk: punya org → `/dashboard`, belum → `/tiket`. `?next=` hanya menerima path internal (cegah open redirect).
- Tim dikelola lewat API Better Auth (`createInvitation`, `acceptInvitation`, `removeMember`, `leaveOrganization`). Server mengecek target anggota di org yang sama, pemilik tidak bisa diubah/dihapus, dan satu akun hanya boleh tergabung di satu organisasi.
- Export CSV di-escape terhadap formula injection (`=`, `+`, `-`, `@`).
