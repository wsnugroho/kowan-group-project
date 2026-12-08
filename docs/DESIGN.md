# DESIGN: Warin

Panduan visual dan komponen. Wajib dibaca sebelum bikin atau ubah UI.

**Sumber gambar:** canvas Claude Design "Hadirin → Warin — semua halaman" (https://claude.ai/artifact/MYqtdWHJ2XhxL7mG1d1yyo; minta akses ke pemilik), halaman **"Warin (war ticket)"**. Halaman "Hadirin (versi awal)" hanya arsip. Canvas dipakai sebagai acuan sekali jalan. Setelah diterapkan, **kode adalah pegangan**. Perubahan kecil langsung di kode. Ganti arah visual besar: edit canvas dulu, baru salin ulang ke kode.

## 1. Subjek & audiens

- **Subjek:** detik-detik war tiket event gratis yang peminatnya membludak (seminar karier, workshop, open house, konser komunitas), lalu meja registrasi di hari-H. Bendanya nyata: karcis kertas dengan sobekan, nomor antrean besar, dan cap stempel "HADIR".
- **Audiens:**
  - Peserta. Hampir selalu pakai HP, membuka link dari grup WhatsApp atau media sosial, dan tegang menunggu jam buka.
  - Penyelenggara (Pemilik, umumnya 18–35 tahun). Pakai laptop saat menyiapkan event dan memantau antrean.
  - Staf di pintu masuk. Pakai HP di lorong ramai dengan cahaya jelek.
- **Tugas utama:**
  - Peserta: siap sebelum jam buka, masuk antrean sekali tekan, tahu posisinya, dan mengambil tiket dalam 5 menit saat giliran.
  - Penyelenggara: memasang jam buka + kecepatan antrean, lalu memantau dan menjeda kalau perlu.
  - Staf: check-in orang secepat mungkin dengan status yang terbaca dari jarak 1 meter.

## 2. Konsep: **karcis, antrean & cap HADIR**

Gaya poster tebal ala neo-brutalism yang dijinakkan:

- Garis tinta **2px** `#141414` di card, tombol, input, badge.
- **Bayangan kotak tanpa blur** (offset ke kanan-bawah), bukan bayangan lembut.
- Judul besar, sempit, dan tebal seperti spanduk acara.
- Elemen yang boleh paling mencolok:
  1. **Nomor antrean**: "#312" raksasa warna kobalt di ruang tunggu, dengan header hitam "Ruang tunggu".
  2. **Giliranmu!**: blok kuning penuh dengan timer mono hitam 5 menit.
  3. **Karcis**: halaman tiket dan kartu teratas Tiket saya berkepala kuning, garis sobek putus-putus.
  4. **Cap HADIR**: cap hijau miring yang "ditekan" (satu-satunya animasi app).
  5. **Layar hasil**: full-screen satu warna (hijau / oranye / merah) untuk hasil scan; kartu hasil antrean (tiket habis / waktu habis) memakai warna yang sama.

Tidak ada gradien dekoratif, glassmorphism, emoji, atau kartu dengan garis tebal di kiri saja.

## 3. Token (`app/src/app/globals.css`)

### Warna (tanpa ungu)

| Peran | Hex | Token | Dipakai untuk |
|---|---|---|---|
| Background | `#E8EBE3` | `--background` | Latar halaman (abu-hijau kertas) |
| Surface | `#FFFFFF` | `--card`, `--popover` | Card, dialog, dropdown, input |
| Foreground / tinta | `#141414` | `--foreground`, `--border`, `--input` | Teks utama, semua garis, bayangan |
| Primary / kobalt | `#2340D9` | `--primary` | Satu aksi utama per layar, nomor antrean, progress, link fokus |
| Kuning karcis | `#FFD23F` | `--secondary`, `--accent`, `--ticket` | Kepala karcis, layar Giliranmu, kursi dipegang (monitor), tab aktif, badge dibuka dalam, hover menu |
| Muted | `#DCE0D6` | `--muted` | Header tabel, footer dialog |
| Muted foreground | `#3D423B` | `--muted-foreground` | Teks sekunder (7:1 di atas latar) |
| Success / cap | `#0E7A4F` (+ soft `#9FE3C1`) | `--success`, `--success-soft` | Cap HADIR, layar scan berhasil, sisa kursi, badge "Antrean berjalan"/"Hadir", banner tiket jadi |
| Warning | `#F08A1C` (+ soft `#FFB347`) | `--warning`, `--warning-soft` | Layar "sudah check-in", "Waktu habis", antrean dijeda |
| Destructive | `#C8312A` | `--destructive` | Tiket tidak valid, tiket habis, hapus, error form (teks error pakai `#B02A23`) |

Aturan: kobalt dipakai **satu kali per layar** untuk aksi utama. Aksi lain `outline` (putih) atau `secondary` (kuning). Teks di atas kuning/oranye selalu tinta; di atas kobalt/hijau/merah selalu putih.

### Tipografi

- **Big Shoulders** 900 (sumbu `opsz`, otomatis versi Display di ukuran besar): `h1`–`h3`, `CardTitle`, angka statistik, cap HADIR, judul layar scan. Huruf normal (bukan kapital semua), `line-height` ~0.95.
- **Atkinson Hyperlegible Next** 400/700: semua teks lain. Dipilih karena 0/O dan 1/l/I mudah dibedakan (penting saat panitia mencocokkan nama/kode). Nol-nya bergaris; itu disengaja.
- **Martian Mono** 700: kode tiket, prefix URL, timer giliran.
- Skala judul: halaman dashboard `text-5xl`–`6xl`, hero landing sampai `6.5rem`, judul card `text-3xl`–`4xl`. Teks badan 15–17px.
- Font yang **dilarang** (generik): Inter, Roboto, Montserrat, Poppins, Space Grotesk, DM Sans, Geist.

### Bentuk & ruang

- Radius 10px (`--radius: 0.625rem`); badge pill.
- Bayangan: `shadow-brutal-sm` (3px, tombol), `shadow-brutal` (4px, card), `shadow-brutal-lg` (6px, karcis, kartu daftar, dialog).
- Tombol: hover naik 1px dan bayangan membesar; ditekan turun dan bayangan hilang.
- Card statistik dan event yang **Selesai** tanpa bayangan; event selesai pakai garis putus-putus. Tombol terkunci (sebelum jam buka) bergaris putus-putus.
- Konten dashboard `max-w-6xl`, halaman publik `max-w-5xl`, tiket `max-w-md`.

### Gerak

- Satu animasi: cap HADIR (`.stamp`: scale 1.4 → 1 + fade, 180ms). Kemiringan cap lewat utilitas `-rotate-*`. Mati kalau `prefers-reduced-motion`.
- Transisi lain hanya bawaan komponen shadcn.

## 4. Halaman

| Halaman | Isi utama |
|---|---|
| Landing `/` | Hero "Kursinya rebutan. Antreannya adil." di latar bertitik + kartu ruang tunggu miring dengan stiker "Giliranmu!"; 4 langkah bernomor; blok hitam "10.00.00 WIB" dengan 4 angka antrean; 6 fitur (ikon dalam kotak kuning); FAQ (`Accordion`); pita kobalt ajakan. **Semua klaim harus fitur yang sudah jalan.** |
| Masuk/daftar | Panel kobalt kiri ("Satu akun, semua tiketmu." + stiker "Antre tenang, tiket aman."), card form kanan dengan tab Daftar/Masuk. Kalau datang dari event, deskripsi menyebut judul event |
| Onboarding "Jadi penyelenggara" | Stepper pill (1 · Akun ✓, 2 · Organisasi kuning, 3 · Event pertama putus-putus), card nama + alamat `warin.app/o/`. Selesai → form event pertama |
| Event publik (HP) | Poster (atau poster tipografi), judul, Kapan/Di mana/Kuota, lalu kartu sesuai fase: blok hitam "Pendaftaran dibuka dalam" + tombol terkunci; tombol kobalt Masuk antrean (atau Ambil tiket kalau antrean dimatikan); tiket habis / selesai; "Lanjut ke antrean" / "Lihat tiket" |
| Ruang tunggu | Header hitam "Ruang tunggu" + "Diperbarui X detik lalu"; card POSISIMU #nomor kobalt, progress, orang di depan, perkiraan; sisa kursi hijau; catatan "Boleh tutup halaman ini"; "Keluar dari antrean" (konfirmasi) |
| Giliranmu | Blok kuning "Giliranmu!" + timer mono + "Kursimu aman sampai HH.MM WIB"; card "Cek datamu" (nama + email terkunci, HP opsional), Ambil tiket kobalt; "Lepas kursi" (konfirmasi) |
| Hasil antrean | Card penuh: merah "Tiket habis", oranye "Waktu habis" (+ Antre lagi, sisa kursi), putih "Kamu keluar dari antrean"; dijeda tampil sebagai card di ruang tunggu |
| Tiket saya | Banner hijau tiket baru; "Akan datang" (kartu pertama berkepala kuning + Buka QR); "Selesai" (badge Hadir/Tidak hadir) |
| Tiket `/t/[code]` | Karcis: kepala kuning, nama peserta (nomor HP tidak ditampilkan), garis sobek, QR, kode mono; sudah check-in → QR pudar + cap HADIR |
| Dashboard | Navbar putih yang sama di semua halaman, isinya mengikuti akun: peserta → Tiket saya; Pemilik → Event, Tim, Tiket saya; Staf → Event, Tiket saya (tab aktif kuning). Avatar membuka menu akun (nama, email, peran · organisasi, halaman publik organisasi / jadi penyelenggara, keluar); tidak ada tautan yang muncul di dua tempat. Pengunjung yang belum masuk melihat Masuk, dan di landing juga Alur antrean, Fitur, Buat akun. List event: poster, badge fase, judul besar, baris antrean, progress, terdaftar/hadir |
| Buat/edit event | Fieldset "Detail acara" dan "Jam buka & antrean" (jam buka, orang per menit, checkbox antrean virtual, estimasi kursi habis). Edit: card Publikasi, Poster, Hapus |
| Pantauan event | Judul + baris antrean + aksi (Jeda antrean, Check-in kobalt, Edit, Halaman publik); 4 kartu (mengantre, memegang kursi kuning, terdaftar hijau, hadir); bar kuota dua segmen; tabel peserta; "Aktivitas terbaru". Versi Staf tanpa email/HP/CSV/jeda |
| Check-in | Counter hadir hijau, kotak kamera gelap, input kode mono. Hasil scan = overlay full-screen: hijau "HADIR", oranye "Sudah check-in" (+ batalkan), merah "Tiket tidak valid" |
| Tim | Card "Undang Staf" (email) → link + salin; tabel Anggota (badge Pemilik hitam, Staf putih) dan Menunggu diterima, aksi lewat menu `…` |
| Undangan `/undangan/[id]` | Layout auth: "{pengundang} mengundangmu ke {org}", peran + penjelasan, kotak email tujuan, tombol Gabung/Tolak atau Buat akun/Masuk |
| Publik org | Blok hitam "Papan event" + grid event dengan badge fase (Dibuka tgl, Antrean berjalan · sisa N kursi, Tiket habis, Selesai) |

## 5. Komponen

shadcn tetap dipakai. Gaya "karcis" ditanam **di file komponennya** (`components/ui/*`), bukan ditimpa per halaman:

| Komponen | Perubahan dari bawaan |
|---|---|
| `Button` | border 2px tinta + bayangan kotak; `secondary` = kuning, `destructive` = merah solid; ukuran default 40px, `lg` 48px |
| `Card` | border 2px + `shadow-brutal`; `CardTitle` pakai Big Shoulders |
| `Input`, `Textarea`, `InputGroup`, `Select` | border 2px, latar putih, tinggi 44px |
| `Badge` | border 2px; varian baru `success`, `warning`, `ink` |
| `Alert` | border 2px; varian baru `success`, `warning` |
| `Dialog`, `AlertDialog`, `DropdownMenu`, `Select` popup | border 2px + bayangan kotak |
| `Progress` | track bergaris tinta setinggi 14px |
| `Table` | header abu kapital kecil, garis baris tipis |
| `Empty` | ikon dalam kotak kuning bergaris |
| `RadioGroup` + `FieldLabel` (kartu pilihan) | border 2px, kartu terpilih kuning bergaris tinta, titik radio tinta |
| `Checkbox` | 20px, border 2px tinta, latar putih; tercentang = kotak tinta dengan centang putih |
| `Accordion` | pemisah 2px, trigger tebal 18px, hover kuning |

Komponen custom hanya: `Logo`, karcis di halaman tiket, cap HADIR, overlay hasil scan, dan susunan ruang tunggu (nomor + timer). Semuanya disusun dari token yang sama.

## 6. Bahasa

- Bahasa Indonesia yang muda tapi profesional: sapa pengguna dengan "kamu", kalimat lengkap dan baku ringan. Hindari slang ("nggak", "bikin", "biar", "gimana").
- Contoh, nama, dan placeholder harus masuk akal untuk penyelenggara umum, bukan hanya kampus.
- Tombol menyebut aksinya: "Publikasikan" → toast "Event dipublikasikan"; "Jeda antrean" → toast "Antrean dijeda".
- Jangan menambah teks panduan yang sudah jelas dari antarmuka (langkah-langkah, "klik tombol di bawah"). Copy cukup meyakinkan dan singkat.
- Error menyebut apa yang salah dan cara memperbaikinya, tanpa minta maaf.

## 7. Checklist review UI

- [ ] Komponen dari `components/ui` (shadcn); tidak ada tombol/input/dialog buatan sendiri.
- [ ] Tidak ada ungu; warna hanya dari token.
- [ ] Satu tombol kobalt per layar.
- [ ] Bisa dipakai di lebar 360px tanpa scroll horizontal.
- [ ] Fokus keyboard terlihat; tombol ikon punya `aria-label`.
- [ ] Animasi cap mati saat `prefers-reduced-motion`.
