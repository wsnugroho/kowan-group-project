# PRD: Warin

## Masalah

Event gratis yang peminatnya jauh melebihi kuota (seminar karier, workshop, open house, konser komunitas) biasanya membuka pendaftaran lewat Google Form di jam tertentu. Begitu jam buka, ribuan orang menekan tombol bersamaan: form kewalahan, kuota bocor karena banyak orang mengirim di detik yang sama, satu orang bisa mendaftar berkali-kali, dan yang menang adalah yang paling sering refresh. Di hari-H, panitia masih mencocokkan nama ke spreadsheet di pintu masuk.

## Solusi

SaaS "war tiket" untuk penyelenggara acara. Panitia memasang jam buka dan kuota. Saat jam buka, peserta masuk **antrean virtual**: setiap akun mendapat satu nomor, lalu dilepas bergiliran dengan kecepatan yang diatur panitia. Yang mendapat giliran langsung **memegang satu kursi selama 5 menit**, jadi tidak ada lagi "tadi masih ada". Tiket QR tersimpan di akun peserta, dan panitia men-scan QR itu di pintu memakai HP.

## Kenapa ini SaaS

| Ciri SaaS | Wujudnya di Warin |
|---|---|
| Multi-tenant | Satu deployment dipakai banyak organisasi. Data tiap org terisolasi lewat `org_id`. |
| Self-service | Siapa pun bisa membuat akun, lalu membuat organisasi sendiri tanpa campur tangan admin. |
| Diakses via web | Ada URL publik + HTTPS. Panitia dan peserta cukup pakai browser. |

## Target pengguna

Penyelenggara acara gratis yang peminatnya membludak: komunitas (tech, hobi, musik), organisasi dan BEM kampus, serta tim acara. Kuota 20–5.000 kursi, data peserta cukup nama, email, dan nomor HP opsional.

## Aktor

- **Penyelenggara** (anggota sebuah organisasi/tenant), dengan dua peran:
  - **Pemilik**: kelola event, antrean, data peserta, dan tim.
  - **Staf**: check-in dan memantau antrean. Hanya melihat nama + kode peserta (tanpa email, nomor HP, dan CSV).
- **Peserta**: publik, **wajib punya akun** (email + password) supaya satu akun hanya mendapat satu nomor antrean dan satu tiket per event.

## Alur demo (acuan semua fitur)

1. Penyelenggara membuat akun → "Jadi penyelenggara" → membuat organisasi `cloud-jakarta` → langsung ke form event pertama.
2. Membuat event: jadwal acara, kuota, **jam buka pendaftaran**, **kecepatan antrean** (orang/menit) atau antrean dimatikan, poster → publikasikan.
3. Peserta membuka link event di HP → melihat hitung mundur → masuk/daftar akun → tepat jam buka menekan **Masuk antrean** → ruang tunggu dengan posisi, orang di depan, dan perkiraan waktu.
4. Giliran tiba → **Giliranmu!** dengan timer 5 menit → cek data → **Ambil tiket** → halaman Tiket saya → QR.
5. Panitia memantau antrean secara langsung (mengantre / memegang kursi / tiket / hadir) dan bisa **menjeda** antrean.
6. Kursi habis → peserta yang masih antre melihat "Tiket habis". Yang lewat 5 menit melihat "Waktu habis" dan bisa antre lagi dari belakang.
7. Di pintu, Staf men-scan QR → ✅ HADIR. Scan ulang → ⚠️ sudah check-in. Kode asing → ❌ tidak valid.
8. Rekap peserta → ekspor CSV (Pemilik). Staf tidak bisa.
9. Organisasi kedua masuk → hanya melihat event miliknya sendiri (isolasi tenant).

Fitur yang tidak muncul di alur ini **tidak dikerjakan** sebelum MVP selesai.

## Fitur MVP (wajib)

### F1. Akun & tenant
- Satu jenis akun untuk peserta dan penyelenggara (email + password).
- Setelah masuk: punya organisasi → `/dashboard`, belum → `/tiket`. Tombol "Jadi penyelenggara" membuka onboarding (nama + slug organisasi), lalu diarahkan ke form event pertama.
- Satu akun hanya tergabung di satu organisasi.
- Penyelenggara hanya bisa melihat data organisasinya sendiri.

### F2. Kelola event
- CRUD event: judul, slug, deskripsi, waktu mulai, lokasi, kuota (maks 5.000 kursi), poster (maks 2 MB, diupload ke S3).
- **Jam buka pendaftaran** (harus sebelum acara mulai) dan **antrean virtual**: aktif dengan kecepatan 1–1.000 orang/menit (form menampilkan estimasi kursi habis), atau dimatikan untuk event yang peminatnya tidak membludak.
- Status `draft` atau `published`. Hanya event `published` yang bisa diakses publik.
- Daftar event di dashboard dengan fase: Draf, Dibuka dalam X, Antrean berjalan, Dijeda, Tiket habis, Selesai.

### F3. Halaman event publik + hitung mundur
- `/o/{orgSlug}/{eventSlug}`: poster, info, sisa kursi, dan kartu aksi sesuai fase.
- Sebelum jam buka: hitung mundur dan tombol terkunci. Tepat di detik nol tombol aktif tanpa reload (jam server, bukan jam HP).
- Jam buka terkunci begitu pendaftaran sudah dibuka (event terpublikasi, atau sudah ada antrean/tiket). Sebelum itu Pemilik masih bisa mengubahnya.
- Peserta yang belum masuk diarahkan ke masuk/daftar, lalu kembali ke event yang sama.

### F4. Antrean virtual
- Menekan "Masuk antrean" berkali-kali tetap menghasilkan **satu nomor** per akun (FIFO).
- Ruang tunggu memperbarui posisi, jumlah orang di depan, perkiraan waktu, dan sisa kursi setiap 3 detik. Halaman boleh ditutup; posisi tersimpan di akun.
- Antrean melepas orang sesuai kecepatan event dan **tidak pernah melebihi sisa kursi** (terdaftar + sedang memegang ≤ kuota).
- Giliran = kursi ditahan 5 menit. Lewat 5 menit kursi kembali ke antrean; peserta bisa antre lagi dari belakang. Peserta bisa melepas kursi atau keluar dari antrean (dengan konfirmasi).
- Panitia bisa menjeda dan melanjutkan antrean.
- Antrean dimatikan: siapa pun yang menekan "Ambil tiket" langsung memegang kursi selama masih ada.
- Pemilik dan Staf tidak bisa mengantre atau mengambil tiket di event organisasinya sendiri (dicek di server). Di event organisasi lain mereka peserta biasa.

### F5. Tiket QR
- Satu akun maksimal satu tiket per event, dijaga constraint database.
- Gambar QR dibuat oleh AWS Lambda secara asinkron lalu disimpan ke S3. Selama belum siap, kode teks tetap tampil dan halaman mencoba ulang.
- **Tiket saya** (`/tiket`) mengumpulkan semua tiket akun: akan datang dan selesai (Hadir / Tidak hadir).

### F6. Check-in
- Scan QR lewat kamera HP, plus input kode manual.
- Hasil layar penuh: ✅ HADIR (nama), ⚠️ sudah check-in (beserta jam pertama), ❌ kode tidak ditemukan di event ini. Check-in bisa dibatalkan.
- Double check-in dicegah secara atomik di database.

### F7. Pantauan event (monitor)
- Kartu angka: mengantre, memegang kursi, terdaftar, hadir. Bar kuota dua segmen (tiket + dipegang).
- Tabel peserta dengan pencarian. Pemilik melihat email + nomor HP dan bisa ekspor CSV; Staf hanya nama + kode.
- Aktivitas terbaru (giliran, waktu habis, keluar, tiket). Diperbarui otomatis setiap 3 detik saat antrean berjalan.

### F8. Tim & peran
- Undang anggota lewat link (berlaku 7 hari, dibagikan manual tanpa email).
- Dua peran: Pemilik dan Staf. Pemilik mengundang dan menghapus Staf. Pemilik tidak bisa dihapus. Staf bisa keluar dari tim.

## Nice-to-have (urut prioritas, kerjakan hanya kalau MVP beres)

1. ✅ Tim + peran (sekarang F8).
2. ✅ Halaman publik org `/o/{orgSlug}` yang mendaftar semua event published.
3. ✅ Landing page.
4. Peserta bisa membatalkan tiket dari halaman tiket (kursi kembali ke antrean).
5. Pre-queue + urutan diacak saat jam buka (detail di TASKS "Catatan tertunda").

## Di luar skop (masuk *future work* di laporan)

Paket berlangganan Free/Pro dengan batas per paket dan peran Admin di antara Pemilik dan Staf (keduanya sempat dibuat, dikeluarkan dari MVP 8 Des), pembayaran (tiket berbayar), notifikasi email/WhatsApp, verifikasi email/CAPTCHA anti-bot, custom domain per org, custom field di form, event multi-sesi, analytics lanjutan, aplikasi mobile native, autoscaling/Kubernetes.

## Keputusan terbuka (isi lalu hapus dari sini)

- [x] Stack tim: TypeScript/Next.js.
- [x] Paket Free/Pro: dikeluarkan dari MVP (8 Des). Semua organisasi gratis, kuota maksimal 5.000 kursi per event.
- [x] Role staf: dikerjakan (6 Des).
- [x] Nama app final: **Warin** (6 Des), pivot dari "Hadirin" (tiket event biasa) ke war tiket + antrean virtual.
