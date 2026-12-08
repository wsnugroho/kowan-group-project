# Kerangka laporan + naskah video

## Laporan (deadline 13 Des 2026)

Soal meminta tiga hal: arsitektur sistem, fitur, dan penjelasan aplikasi; screenshot; serta pilihan teknologi beserta alasannya. Kerangka di bawah memetakan ketiganya.

1. **Pendahuluan**: latar masalah (war tiket lewat Google Form: kewalahan, kuota bocor, pendaftar dobel, menang karena refresh), solusi Warin, anggota + peran. Sumber: `PRD.md`.
2. **Deskripsi aplikasi**
   - Tabel "Kenapa ini SaaS" (multi-tenant, self-service, web)
   - Aktor (Pemilik/Staf, peserta) + alur penggunaan
3. **Fitur**: F1–F8, tiap fitur berisi 2–3 kalimat + screenshot.
4. **Arsitektur sistem**
   - Diagram arsitektur (versi rapi dari `ARCHITECTURE.md`)
   - Pemetaan IaaS / PaaS / FaaS / SaaS
   - Alur data: masuk antrean → pelepasan (token bucket) → ambil tiket → Lambda → S3, dan check-in atomik
   - **Antrean tanpa worker**: kenapa Postgres (row lock, `SKIP LOCKED`, unique index parsial) cukup untuk skala ini, invarian terdaftar + dipegang ≤ kuota, dan hasil `npm run queue:check`
   - Model multi-tenancy: shared database + `org_id` (pool model). Bandingkan dengan DB-per-tenant (silo) dan jelaskan alasan memilih pool.
   - Data model (ERD): organization, event, queue_entry, registration
5. **Pilihan teknologi + alasan**: tabel dari `ARCHITECTURE.md` + alternatif yang ditolak (termasuk Redis/SQS dan WebSocket untuk antrean, serta Elastic IP yang diganti DuckDNS).
6. **Aspek non-fungsional** (nyambung ke materi kuliah)
   - *Availability*: healthcheck + zero-downtime deploy Dokku, backup DB ke S3, URL tetap lewat DuckDNS walau IP EC2 berganti tiap sesi lab (ada jeda DNS beberapa menit setelah start). Posisi antrean tersimpan di DB, jadi peserta tidak kehilangan nomor kalau HP mati atau container restart.
   - *Performance*: lonjakan klik diserap antrean (poll ringan 3 detik, satu statement per klik), upload langsung ke S3, QR async di Lambda, index DB. Lampirkan hasil uji beban (TASKS 5.5) kalau sempat.
   - *Fairness & konsistensi*: FIFO, satu akun satu nomor dan satu tiket, kursi dijamin selama 5 menit, tidak pernah oversell.
   - *Security*: HTTPS, bucket private + presigned URL, instance profile tanpa access key, isolasi tenant, peran dicek di server (Staf tanpa data kontak/CSV), password di-hash (Better Auth).
   - *Skalabilitas* (rencana): pisah DB ke RDS, app stateless sehingga bisa `dokku ps:scale web=N`, antrean bisa dipindah ke Redis/SQS kalau peserta ratusan ribu.
7. **Keterbatasan & future work**: daftar "di luar skop" dari PRD + pre-queue acak, anti-bot (CAPTCHA/verifikasi email).
8. **Penutup** + link repo, link app, link video.

### Daftar screenshot
- [ ] Landing (desktop + HP)
- [ ] Buat akun / masuk (dengan nama event dari `?next=`), onboarding "Jadi penyelenggara"
- [ ] Form event: jam buka & antrean + estimasi
- [ ] Halaman event publik sebelum jam buka (hitung mundur, versi HP)
- [ ] Ruang tunggu: posisi, orang di depan, perkiraan (versi HP)
- [ ] Giliranmu + timer, lalu Tiket saya dengan banner tiket baru
- [ ] Hasil antrean: tiket habis, waktu habis, dijeda
- [ ] Halaman tiket QR, dan versi sudah dicap HADIR
- [ ] Pantauan event live (Pemilik) dan versi Staf (tanpa email/CSV)
- [ ] Check-in: ✅, ⚠️, ❌ (versi HP)
- [ ] Tim: undang Staf
- [ ] Bukti isolasi: org kedua (BEM) dengan dashboard sendiri
- [ ] Output `npm run queue:check` (semua lulus)
- [ ] AWS: EC2 (instance profile, IP publik otomatis tanpa Elastic IP), S3 (folder posters/tickets), Lambda (monitoring invocations)
- [ ] Dokku: `dokku apps:report warin`, `dokku postgres:info warin-db`, output `git push dokku main`

## Video (deadline 20 Des 2026, 10 menit)

| Menit | Isi | Siapa |
|---|---|---|
| 0:00–1:00 | Perkenalan tim + masalah war tiket | |
| 1:00–3:00 | Arsitektur + pilihan teknologi + cara antrean bekerja (slide diagram) | |
| 3:00–7:30 | Demo live sesuai "Alur demo" di PRD: panitia di laptop membuat event yang dibuka beberapa menit lagi; 2–3 HP peserta menunggu hitung mundur, masuk antrean bersamaan, mendapat giliran berurutan, ambil tiket; panitia menjeda antrean; Staf scan QR di pintu | |
| 7:30–8:30 | Bukti cloud: konsol S3 (file tiket muncul), log Lambda, `git push dokku` | |
| 8:30–9:30 | Multi-tenant + peran: org kedua dengan data terpisah, Staf tanpa CSV dan tanpa akses kelola event | |
| 9:30–10:00 | Keterbatasan, future work, penutup | |

Tips: rekam dalam satu sesi lab. Setelah start EC2, tunggu beberapa menit sampai `https://<subdomain>.duckdns.org/api/health` menjawab sebelum mulai merekam. Jalankan seed dulu supaya dashboard tidak kosong (war Seminar dibuka 15 menit setelah seed). Supaya antrean terlihat bergerak di video, set kecepatan kecil (mis. 2–5 orang/menit) dan kuota kecil. Siapkan minimal 2 HP: peserta dan scanner.
