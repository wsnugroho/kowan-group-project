# AGENTS.md

Tugas kelompok Komputasi Awan (Fasilkom UI, Gasal 2026/2027): prototipe **SaaS** yang jalan di cloud dan minimal pakai basis data.

Nama app: **Warin**, SaaS war tiket untuk event gratis yang peminatnya membludak: jam buka terjadwal, antrean virtual yang adil, tiket QR di akun peserta, dan check-in di pintu. Untuk komunitas, organisasi (termasuk BEM/himpunan kampus), dan tim acara. Sebelumnya bernama Hadirin (tiket event biasa); nama lama hanya tersisa di halaman arsip canvas desain.

## Baca dulu, urut

1. [`docs/PRD.md`](docs/PRD.md): masalah, user, fitur MVP, di luar skop, keputusan yang masih terbuka.
2. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): stack + alasan, diagram, data model, route, aturan tenant dan peran.
3. [`docs/TASKS.md`](docs/TASKS.md): urutan implementasi per fase, berupa checklist. Kerjain dari atas ke bawah.
4. [`docs/DESIGN.md`](docs/DESIGN.md): konsep visual, palet warna, tipografi, dan pemetaan komponen shadcn. **Wajib dibaca sebelum menyentuh UI.**
5. [`docs/DEPLOY.md`](docs/DEPLOY.md): panduan deploy dari nol ke AWS + Dokku (EC2, DuckDNS, S3, Lambda, Postgres, HTTPS).
6. [`docs/LAPORAN.md`](docs/LAPORAN.md): kerangka laporan dan naskah video.

## Deadline

| Apa | Kapan |
|---|---|
| Feature freeze + screenshot | 10 Des 2026 |
| **Laporan** | **13 Des 2026** |
| **Video presentasi (10 menit)** | **20 Des 2026** |

## Stack ringkas

Next.js (App Router, TypeScript) · Tailwind + shadcn/ui · Better Auth (+ organization plugin) · Drizzle ORM · PostgreSQL (`dokku-postgres`, juga menjalankan antrean) · Amazon S3 · AWS Lambda (generate QR tiket) · Dokku di EC2 (AWS Academy Learner Lab, `us-east-1`).

## Aturan kerja

- Folder ini berdiri sendiri. Jangan ambil konfigurasi atau kode dari folder `../Labs` atau `../Case Study`.
- Skop dikunci di `docs/PRD.md`. Fitur baru cuma boleh diambil dari daftar *nice-to-have*, sesuai urutan prioritasnya.
- **Setiap query data tenant wajib difilter `org_id` dari sesi**, jangan dari input user. Lihat "Isolasi tenant" di ARCHITECTURE.
- Peran (Pemilik/Staf) dan batas kuota dicek di server, bukan cuma disembunyikan di UI.
- Logika antrean hanya di `app/src/lib/queue.ts`. Setiap perubahan di sana wajib lulus `npm run queue:check` (DB lokal).
- Jangan commit secret: `.env*`, kredensial AWS, `BETTER_AUTH_SECRET`. Env produksi diset lewat `dokku config:set`.
- App mengakses AWS lewat instance profile EC2 (`LabInstanceProfile`), bukan access key.
- UI hanya memakai komponen shadcn/ui (`app/src/components/ui`). Tambah dengan `npx shadcn@latest add <nama>`. Jangan bikin versi sendiri dari tombol, input, dialog, dll. Warna diambil dari token di `globals.css` (tanpa ungu).
- Jalur deploy satu-satunya: `git push dokku main`. Migrasi DB jalan otomatis di `predeploy`.
- Tiap PR atau commit fitur: cek manual alur demo (lihat PRD) masih jalan.
