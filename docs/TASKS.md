# TASKS: urutan implementasi

Kerjakan dari atas ke bawah. Centang (`[x]`) kalau sudah selesai.

> **Status 8 Des 2026:** semua fitur MVP di PRD jalan di lokal (Postgres + MinIO via `compose.yaml`), termasuk `next build` dan uji konkurensi antrean (`npm run queue:check`). **Deploy ke AWS belum dikerjakan**: ikuti `DEPLOY.md` dari awal di akun Learner Lab masing-masing. Panduan itu sudah dicoba sekali dari nol sampai check-in (8 Des), tetapi deploy resmi tim belum ada. Yang belum: 0.2, 0.6–0.8, bagian deploy di 3.1, 3.5, 4.6, dan Fase 5. Task bertanda [x] tetap harus dicek ulang setelah deploy.
Kolom **PJ** diisi nama penanggung jawab. Usulan pembagian ada di bagian bawah.

## Fase 0 (1–2 Des): fondasi + "hello world" sampai produksi

Target: URL HTTPS publik sudah menampilkan app kosong, dan DB sudah tersambung. Setelah ini, semua fitur langsung ikut ter-deploy.

| # | Task | PJ |
|---|---|---|
| [x] 0.1 | Isi keputusan terbuka di `PRD.md` | semua |
| [ ] 0.2 | Repo GitHub sudah ada (`wsnugroho/kowan-group-project`); tinggal invite anggota | |
| [x] 0.3 | Scaffold `app/`: `create-next-app` (TS, Tailwind, App Router, `src/`), shadcn init, `output: "standalone"` | |
| [x] 0.4 | `Dockerfile` multi-stage (deps → build → runner `node server.js`), cek `docker build` lokal | |
| [x] 0.5 | `/api/health` + `app.json` (healthcheck + predeploy migrate) | |
| [ ] 0.6 | AWS: EC2 + DuckDNS (tanpa Elastic IP) + hop limit IMDS + swap + Dokku + plugin (DEPLOY.md langkah 2–4 dan 7) | |
| [ ] 0.7 | Dokku: app `warin`, `postgres:create` + `link`, env, deploy pertama, letsencrypt (DEPLOY.md langkah 8–9) | |
| [ ] 0.8 | S3 bucket + CORS + Block Public Access ON (DEPLOY.md langkah 5) | |

✅ **Selesai kalau:** `https://<subdomain>.duckdns.org/api/health` mengembalikan `ok`.

## Fase 1 (3–4 Des): auth + tenant + skema

| # | Task | PJ |
|---|---|---|
| [x] 1.1 | Drizzle: `db/index.ts`, `drizzle.config.ts`, script `db:generate`, `db:migrate` | |
| [x] 1.2 | Better Auth + organization plugin + drizzle adapter, generate tabel auth ke `schema.ts` | |
| [x] 1.3 | Tabel `event`, `registration` (sesuai ARCHITECTURE), migrasi pertama | |
| [x] 1.4 | Halaman `/sign-up`, `/sign-in`, logout | |
| [x] 1.5 | `/onboarding`: bikin org (nama + slug) → `setActive` → redirect ke form event pertama | |
| [x] 1.6 | `lib/tenant.ts`: `requireTenant()`, `requireManager()`, `requireEventInOrg()` + layout `/dashboard` yang terproteksi | |
| [x] 1.7 | `scripts/migrate.mjs` jalan di predeploy Dokku (cek dengan deploy) | |

✅ **Selesai kalau:** dua akun berbeda punya org masing-masing dan masing-masing cuma melihat dashboard org-nya sendiri.

## Fase 2 (4–6 Des): event + pendaftaran

| # | Task | PJ |
|---|---|---|
| [x] 2.1 | Dashboard: list event org (judul, tanggal, status, terdaftar/kuota) | |
| [x] 2.2 | Form create/edit event (zod validation) + publish/unpublish + hapus | |
| [x] 2.3 | `lib/s3.ts` + upload poster (presigned PUT dari browser, preview, simpan `poster_key`) | |
| [x] 2.4 | Halaman publik `/o/[orgSlug]/[eventSlug]`: poster, info, sisa kuota (form daftar tanpa akun diganti antrean di 2B) | |
| [x] 2.5 | Action daftar: transaksi `FOR UPDATE` + cek kuota + unique email (diganti `claimSeat` di 2B) | |
| [x] 2.6 | `generateCode()` 8 karakter (nanoid customAlphabet tanpa 0/O/1/I) | |

✅ **Selesai kalau:** peserta bisa daftar dari HP, pendaftaran ditolak saat kuota penuh, dan email dobel ditolak.

## Fase 2B (6 Des): pivot Warin, war tiket + antrean virtual

| # | Task | PJ |
|---|---|---|
| [x] 2B.1 | Skema: `event.opens_at / queue_enabled / release_rate / queue_paused / queue_counter / released_until`, tabel `queue_entry`, `registration.user_id` + unique per akun (migrasi 0002–0003) | |
| [x] 2B.2 | `lib/queue.ts`: `enqueue` (FIFO satu statement), `advanceQueue` (token bucket lazy, `SKIP LOCKED`, tahan 5 menit), `claimSeat`, `getQueueSnapshot` | |
| [x] 2B.3 | Halaman event: hitung mundur jam server, tombol Masuk antrean / Ambil tiket, login wajib + `?next=` | |
| [x] 2B.4 | Ruang tunggu `/antrean`: posisi, progress, perkiraan, Giliranmu + timer, lepas kursi, waktu habis / tiket habis / dijeda, antre lagi | |
| [x] 2B.5 | Tiket saya `/tiket` + menu akun + redirect setelah login (org → dashboard, peserta → tiket) | |
| [x] 2B.6 | Form event: jam buka, antrean virtual on/off, orang per menit, estimasi habis | |
| [x] 2B.7 | Monitor live: 4 kartu, bar kuota, jeda/lanjut, aktivitas terbaru; Staf tanpa email/HP/CSV (export 403) | |
| [x] 2B.8 | Peran: Pemilik dan Staf. Peran Admin dikeluarkan dari MVP (8 Des) | |
| [x] 2B.9 | Landing, auth, onboarding (stepper → form event pertama), copy Warin sesuai canvas desain | |
| [x] 2B.10 | Seed demo Warin (5 akun, 130 peserta, war dibuka 15 menit setelah seed) + `npm run queue:check` | |

✅ **Selesai kalau:** `npm run queue:check` lulus semua dan alur demo PRD langkah 1–9 jalan di lokal.

## Fase 3 (6–7 Des): tiket + check-in

| # | Task | PJ |
|---|---|---|
| [ ] 3.1 | `lambda/ticket-qr`: kode + tes lokal ke MinIO sudah ✅; tinggal zip + deploy + test invoke (DEPLOY.md langkah 6) | |
| [x] 3.2 | `requestTicketImage()` dipanggil setelah pendaftaran commit (async, error di-log saja) | |
| [x] 3.3 | Halaman `/t/[code]`: info event, kode teks, QR dari presigned GET, fallback "sedang dibuat" + auto-refresh, re-trigger setelah 30 detik | |
| [x] 3.4 | Halaman check-in: `html5-qrcode` + input manual → action check-in atomik → tampilan ✅/⚠️/❌ besar + bunyi/getar | |
| [ ] 3.5 | Uji di HP asli lewat HTTPS (izin kamera) | |

✅ **Selesai kalau:** alur demo langkah 1–7 di PRD jalan end-to-end di produksi.

## Fase 4 (8–9 Des): dashboard, polish

| # | Task | PJ |
|---|---|---|
| [x] 4.1 | Detail event: kartu terdaftar/kuota/hadir + tabel peserta + pencarian sederhana | |
| [x] 4.2 | `/api/events/[id]/export` CSV (cek tenant) | |
| [x] 4.3 | ~~Paket Free/Pro + halaman Paket~~ dikeluarkan dari MVP (8 Des): tabel `subscription` dihapus (migrasi 0004), kuota maksimal 5.000 untuk semua org | |
| [x] 4.5 | Polish UI: empty state, loading, toast error, layout responsif di HP | |
| [ ] 4.6 | Backup DB ke S3 (DEPLOY.md, "Backup database ke S3"), cukup jalan sekali buat bukti di laporan | |
| [x] 4.7 | Script seed data demo (2 org, 5 event dalam fase berbeda, antrean berjalan, sebagian sudah check-in) | |
| [x] 4.8 | Nice-to-have #1 (role staf + undang anggota lewat link) | |

✅ **Selesai kalau:** alur demo langkah 1–9 lengkap jalan di produksi.

## Fase 5 (10 Des): freeze + bahan laporan

| # | Task | PJ |
|---|---|---|
| [ ] 5.1 | Feature freeze. Setelah ini cuma boleh bugfix | |
| [ ] 5.2 | Screenshot semua halaman (daftar ada di LAPORAN.md), desktop + HP | |
| [ ] 5.3 | Screenshot konsol AWS (EC2, S3, Lambda) + `dokku apps:report` / `postgres:info` | |
| [ ] 5.4 | Gambar diagram arsitektur final (draw.io/Excalidraw) dari ARCHITECTURE.md, termasuk alur antrean | |
| [ ] 5.5 | Uji beban ringan antrean di produksi (mis. `k6`/`autocannon` ke `/api/queue`) untuk bahan bab performa | |

## Fase 6 (11–13 Des): laporan → **kumpul 13 Des**
- [ ] Tulis sesuai kerangka di `LAPORAN.md`, review silang, export PDF, submit.

## Fase 7 (14–20 Des): video → **kumpul 20 Des**
- [ ] Naskah (lihat `LAPORAN.md`) → rekam demo dalam **satu sesi lab** (start EC2 dulu, cek health) → edit → upload ke YouTube unlisted/Drive → submit link.

## Catatan tertunda

- [ ] **Nomor HP di CSV.** Excel membuang angka 0 di depan (`0812…` → `812…`), dan nomor berawalan `+` jadi `'+62…` karena pengaman formula injection. Rencana:
  - Simpan seragam dalam format lokal `08…`: `+62…`/`62…` diubah jadi `0…` saat daftar. Hanya nomor Indonesia (diputuskan 6 Des): nomor `+` negara lain ditolak dengan pesan "Gunakan nomor Indonesia".
  - Di CSV, kolom nomor HP ditulis `="08…"` supaya Excel/Sheets menampilkannya sebagai teks.
  - Sesuaikan seed dan validasi (`claimSchema` di `src/actions/queue.ts`).
- [ ] **Antrean: pre-queue + urutan diacak** (pola Ticketmaster Smart Queue / Queue-it; dicatat 6 Des, belum masuk MVP). MVP antrean memakai urutan siapa duluan masuk saat jam buka. Rencana peningkatan:
  - Ruang tunggu dibuka ±15 menit sebelum jam buka; peserta yang masuk di periode ini berstatus "menunggu pembukaan" tanpa nomor.
  - Tepat jam buka, semua yang ada di ruang tunggu diberi nomor secara acak (sekali jalan, satu query di Postgres). Yang datang setelah jam buka mendapat nomor di belakang sesuai urutan datang.
  - Tujuannya menghilangkan keuntungan refresh/bot di detik ke-0 dan meratakan lonjakan request saat jam buka.

## Usulan pembagian (5 orang)

| Peran | Fokus |
|---|---|
| **A: Infra/DevOps** | Fase 0.4–0.8, Lambda deploy (3.1), backup (4.6), bagian arsitektur di laporan |
| **B: Auth & tenant** | Fase 1 semua, role staf (4.8) |
| **C: Event & storage** | 2.1–2.3, detail event + CSV (4.1–4.2) |
| **D: Publik, antrean & tiket** | 2.4–2.6, 2B, 3.2–3.3, seed (4.7) |
| **E: Check-in & UI** | 3.4–3.5, polish UI (4.5), screenshot + video (5.2, Fase 7) |

Kalau anggota kurang dari 5, gabungkan peran D+E dan C+B.

## Aturan main tim
- Branch per task (`feat/2.3-poster-upload`), lalu PR ke `main`, minimal 1 reviewer. Merge ke `main` = deploy (A atau PJ task yang push ke Dokku).
- Migrasi DB hanya lewat `drizzle-kit generate`. Jangan edit file migrasi yang sudah di-merge.
- Stand-up singkat tiap malam di grup: kemarin apa, besok apa, ada blocker apa.
