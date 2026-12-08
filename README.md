# Warin

SaaS war tiket untuk penyelenggara acara: antrean virtual yang adil saat pendaftaran dibuka, tiket QR, dan check-in. Ini tugas kelompok Komputasi Awan Fasilkom UI 2026/2027.
Mulai dari [`AGENTS.md`](AGENTS.md) dan [`docs/`](docs/).

## Jalankan di lokal

Butuh Node.js ≥ 22 dan Docker.

```sh
docker compose up -d                # Postgres :5432 + MinIO (pengganti S3) :9000, console :9001
cd app
cp .env.example .env.local          # lalu isi BETTER_AUTH_SECRET: openssl rand -base64 32
npm install
npm run setup:local                 # bikin bucket MinIO + jalankan migrasi DB
npm run seed                        # data demo (opsional, bisa diulang)
npm run dev                         # http://localhost:3000
```

Akun demo hasil seed (password semua `warin123`):

| Email | Peran | Catatan |
|---|---|---|
| `demo@warin.test` | Pemilik Komunitas Cloud Jakarta | Akun demo utama |
| `staf@warin.test` | Staf Komunitas Cloud Jakarta | Check-in, hanya lihat nama + kode |
| `bem@warin.test` | Pemilik BEM Fasilkom UI | Bukti isolasi tenant |
| `peserta@warin.test` | Peserta (Nadia Putri) | Sudah punya tiket Workshop |

War tiket *Seminar Karier Cloud 2026* dibuka 15 menit setelah `npm run seed`. Jalankan ulang seed untuk mengulang demo.

Script lain (dijalankan dari `app/`):

| Perintah | Fungsi |
|---|---|
| `npm run typecheck` / `npm run lint` | Cek tipe & lint |
| `npm run db:generate` | Bikin file migrasi setelah mengubah `src/db/schema.ts` |
| `npm run db:migrate` | Jalankan migrasi |
| `npm run db:studio` | GUI database (Drizzle Studio) |
| `npm run queue:check` | Uji konkurensi antrean ke DB lokal (FIFO, kuota tidak jebol, kedaluwarsa, jeda) |
| `docker build -t warin .` | Build image produksi (sama dengan yang di-build Dokku) |

Lambda tiket (`lambda/ticket-qr`) bisa dites ke MinIO lokal: `cd lambda/ticket-qr && npm install && npm run test:local`.

### Catatan lokal
- Pernah menjalankan versi lama (nama `hadirin`)? Kredensial Postgres/MinIO lokal sekarang `warin`. Buat ulang container dan volume: `docker compose down -v && docker compose up -d`, salin ulang `.env.example` ke `.env.local` (isi lagi `BETTER_AUTH_SECRET`), lalu `npm run setup:local && npm run seed`.
- Di lokal, QR tiket dibuat langsung oleh proses app (`TICKET_LAMBDA` kosong). Di produksi, QR dibuat oleh Lambda.
- Kamera scanner hanya jalan di `localhost` atau HTTPS. Kalau mau tes pakai HP di jaringan yang sama, jalankan `npx next dev --experimental-https`, atau pakai input kode manual.
- Poster dan tiket di MinIO bisa dilihat di http://localhost:9001 (login `warin` / `warin-secret`).
