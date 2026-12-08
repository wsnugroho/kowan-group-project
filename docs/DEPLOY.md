# DEPLOY: panduan deploy Warin ke AWS Learner Lab + Dokku

Panduan ini membawa Warin dari nol sampai hidup di URL HTTPS publik, di **akun AWS Learner Lab kamu sendiri** dan dengan **subdomain DuckDNS kamu sendiri**. Ikuti dari atas ke bawah. Waktu yang dibutuhkan sekitar 45 sampai 60 menit.

Tiap blok perintah diberi tanda tempat menjalankannya:

- **💻 Laptop**: terminal di laptopmu (Linux, macOS, atau WSL di Windows), di folder repo ini.
- **🖥️ EC2**: terminal di server, setelah `ssh ubuntu@...`.

Kalau satu langkah gagal, jangan lanjut. Lihat [Troubleshooting](#troubleshooting) dulu.

## Gambaran

```mermaid
flowchart LR
    laptop["Laptop<br/>git push dokku main"] --> dokku
    subgraph ec2["EC2 (akun lab kamu)"]
        dokku["Dokku<br/>build + jalankan app"] --> db[("Postgres")]
    end
    dokku --> s3[("S3<br/>poster, QR, backup")]
    dokku --> lambda["Lambda<br/>buat QR tiket"]
    lambda --> s3
    duck["DuckDNS<br/>nama.duckdns.org"] -. menunjuk IP .-> ec2
```

Yang akan dibuat:

| Resource | Untuk apa |
|---|---|
| EC2 `t3.medium` + security group | Server tempat Dokku, app, dan Postgres berjalan |
| Subdomain DuckDNS | Alamat tetap untuk server, karena IP EC2 berganti tiap kali di-start |
| Bucket S3 (privat) | Poster event, gambar QR tiket, backup database |
| Lambda `warin-ticket-qr` | Membuat gambar QR tiket |

Tidak ada access key AWS yang disimpan di app. App memakai `LabInstanceProfile` yang ditempel ke EC2.

## 0. Prasyarat

Di laptop harus ada:

- `git`, `ssh`, Node.js 22 atau lebih baru (`node -v`), dan `zip`.
- AWS CLI v2 (`aws --version`).
- SSH key. Kalau `~/.ssh/id_ed25519.pub` belum ada, buat dengan `ssh-keygen -t ed25519`.
- Akses ke AWS Academy Learner Lab dan akun di [duckdns.org](https://www.duckdns.org) (login dengan GitHub atau Google).

Pilih dua nama sekarang, lalu pakai terus sampai akhir:

- **Subdomain DuckDNS**, misalnya `warin-kelompok3`. URL app nanti `https://warin-kelompok3.duckdns.org`.
- **Nama bucket S3**, harus unik sedunia, misalnya `warin-kelompok3-a1b2`.

## 1. Kredensial Learner Lab

1. Buka Learner Lab, klik **Start Lab**, tunggu sampai lingkaran di samping "AWS" berwarna hijau.
2. Klik **AWS Details**, lalu **Show** di bagian AWS CLI.
3. Salin seluruh isinya ke file `~/.aws/credentials` di laptop (timpa isi lama).

**💻 Laptop**
```sh
export AWS_DEFAULT_REGION=us-east-1
aws sts get-caller-identity --query Arn --output text
```
✅ Harus mencetak ARN yang memuat `voclabs`. Kalau muncul `ExpiredToken`, ulangi langkah 2 dan 3.

> Kredensial ini berganti tiap kali lab di-start. Ulangi langkah ini di setiap sesi baru sebelum menjalankan perintah `aws`.

## 2. Subdomain DuckDNS

1. Login di [duckdns.org](https://www.duckdns.org), ketik nama subdomain di kolom **sub domain**, klik **add domain**.
2. Catat **token** yang tertulis di bagian atas halaman. Token ini rahasia: jangan ditaruh di repo atau grup chat.

Kolom "current ip" biarkan dulu. Nanti server yang mengisinya sendiri.

## 3. EC2

**💻 Laptop.** Jalankan satu blok ini sekaligus di terminal yang sama.
```sh
# Key pair dari SSH key laptopmu
aws ec2 import-key-pair --key-name warin \
  --public-key-material fileb://$HOME/.ssh/id_ed25519.pub

# Security group: SSH, HTTP, HTTPS
SG=$(aws ec2 create-security-group --group-name warin-sg \
  --description "Warin Dokku: SSH, HTTP, HTTPS" --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $SG --ip-permissions \
  'IpProtocol=tcp,FromPort=22,ToPort=22,IpRanges=[{CidrIp=0.0.0.0/0}]' \
  'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]' \
  'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]'

# Ubuntu 24.04 terbaru
AMI=$(aws ssm get-parameter --query Parameter.Value --output text \
  --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id)

# Instance
IID=$(aws ec2 run-instances --image-id $AMI --instance-type t3.medium \
  --key-name warin --security-group-ids $SG \
  --iam-instance-profile Name=LabInstanceProfile \
  --block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=30,VolumeType=gp3}' \
  --metadata-options 'HttpTokens=required,HttpPutResponseHopLimit=2,HttpEndpoint=enabled' \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=warin}]' \
  --query 'Instances[0].InstanceId' --output text)
aws ec2 wait instance-running --instance-ids $IID

IP=$(aws ec2 describe-instances --instance-ids $IID \
  --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
echo "Instance $IID, IP $IP"
```

Tunggu sekitar satu menit, lalu masuk ke server:
```sh
ssh ubuntu@$IP
```
✅ Prompt berubah menjadi `ubuntu@ip-...`. Semua blok **🖥️ EC2** dijalankan di sini.

Kenapa pengaturannya begitu:

- **`t3.medium` (4 GB RAM)**: `next build` dijalankan di server ini, dan tipe yang lebih kecil kehabisan memori.
- **`LabInstanceProfile`**: memberi app izin ke S3 dan Lambda tanpa access key.
- **`HttpPutResponseHopLimit=2`**: tanpa ini, container Docker tidak bisa mengambil kredensial dari instance profile dan app gagal dengan `CredentialsProviderError`.
- **Port 22 terbuka untuk semua IP**: supaya semua anggota bisa push. Login tetap hanya bisa dengan SSH key.

> Learner Lab membatasi 9 instance berjalan per region. Kalau `run-instances` ditolak, stop instance lain dulu.

## 4. Server dasar

Isi dua nama yang kamu pilih di langkah 0. Variabel ini dipakai sampai langkah 9, jadi kalau sambungan SSH putus, jalankan lagi dua baris ini setelah masuk kembali.

**🖥️ EC2**
```sh
SUB=<subdomain-duckdns>          # contoh: warin-kelompok3 (tanpa .duckdns.org)
BUCKET=<nama-bucket>             # contoh: warin-kelompok3-a1b2
```

### Swap

**🖥️ EC2**
```sh
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```
✅ Baris `Swap:` menunjukkan `2.0Gi`. Swap menjaga supaya build tidak mati kehabisan RAM (`exit 137`), karena build, app, dan Postgres berbagi satu mesin.

### Pembaru DuckDNS

IP publik EC2 berganti tiap kali instance di-start. Skrip ini melaporkan IP terbaru ke DuckDNS saat server menyala dan tiap 5 menit.

**🖥️ EC2**
```sh
echo '<token-duckdns>' | sudo tee /etc/duckdns.token >/dev/null
sudo chmod 600 /etc/duckdns.token

sudo tee /usr/local/bin/duckdns-update >/dev/null <<EOF
#!/bin/sh
# ip= dikosongkan: DuckDNS memakai IP asal request, yaitu IP publik server ini.
R=\$(curl -fsS -m 20 "https://www.duckdns.org/update?domains=$SUB&token=\$(cat /etc/duckdns.token)&ip=")
echo "\$(date -u +%FT%TZ) \${R:-GAGAL}" > /var/log/duckdns.log
[ "\$R" = OK ]
EOF
sudo chmod 755 /usr/local/bin/duckdns-update

sudo tee /etc/cron.d/duckdns >/dev/null <<'EOF'
@reboot root sleep 15; /usr/local/bin/duckdns-update
*/5 * * * * root /usr/local/bin/duckdns-update
EOF

sudo /usr/local/bin/duckdns-update; cat /var/log/duckdns.log
```
✅ Log berakhir dengan `OK`. Kalau `KO`, token atau nama subdomainnya salah.

Cek bahwa nama itu sudah menunjuk ke server:
```sh
dig +short $SUB.duckdns.org @8.8.8.8; curl -s https://checkip.amazonaws.com
```
✅ Dua baris itu menampilkan IP yang sama. Kalau belum, tunggu satu menit lalu ulangi.

## 5. Bucket S3

Buka terminal baru di laptop (biarkan sambungan SSH tetap terbuka).

**💻 Laptop**
```sh
export AWS_DEFAULT_REGION=us-east-1
SUB=<subdomain-duckdns>
BUCKET=<nama-bucket>

aws s3api create-bucket --bucket $BUCKET
aws s3api put-public-access-block --bucket $BUCKET --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-cors --bucket $BUCKET --cors-configuration "{
  \"CORSRules\":[{\"AllowedOrigins\":[\"https://$SUB.duckdns.org\",\"http://localhost:3000\"],
  \"AllowedMethods\":[\"PUT\",\"GET\"],\"AllowedHeaders\":[\"*\"],\"MaxAgeSeconds\":3000}]}"
aws s3api get-bucket-cors --bucket $BUCKET --query 'CORSRules[0].AllowedOrigins'
```
✅ Perintah terakhir mencetak URL app kamu. Bucket tetap privat: browser mengunggah dan membaca file lewat presigned URL, dan CORS mengizinkan itu hanya dari URL app.

## 6. Lambda `warin-ticket-qr`

**💻 Laptop**, di terminal yang sama dengan langkah 5.
```sh
cd lambda/ticket-qr && npm run zip && cd ..        # menghasilkan lambda/ticket-qr.zip
ROLE=$(aws iam get-role --role-name LabRole --query Role.Arn --output text)
aws lambda create-function --function-name warin-ticket-qr \
  --runtime nodejs22.x --handler index.handler --role "$ROLE" \
  --zip-file fileb://ticket-qr.zip --timeout 15 --memory-size 256 \
  --environment "Variables={BUCKET=$BUCKET}" --query State --output text
aws lambda wait function-active-v2 --function-name warin-ticket-qr

# Tes
aws lambda invoke --function-name warin-ticket-qr \
  --cli-binary-format raw-in-base64-out \
  --payload '{"code":"TEST2345","url":"https://example.com/t/TEST2345"}' /dev/stdout
aws s3 ls s3://$BUCKET/tickets/
cd ..
```
✅ Hasil invoke memuat `{"key":"tickets/TEST2345.png"}` dan file itu muncul di daftar S3. Hapus file tesnya: `aws s3 rm s3://$BUCKET/tickets/TEST2345.png`.

Setelah mengubah kode Lambda, cukup `npm run zip` lalu:
```sh
aws lambda update-function-code --function-name warin-ticket-qr --zip-file fileb://ticket-qr.zip
```

## 7. Dokku

**🖥️ EC2**
```sh
TAG=v0.38.34        # versi yang sudah dites; versi stabil lain juga boleh
curl -fsSL -o /tmp/bootstrap.sh https://raw.githubusercontent.com/dokku/dokku/$TAG/bootstrap.sh
sudo DOKKU_TAG=$TAG bash /tmp/bootstrap.sh          # sekitar 3 sampai 5 menit
dokku version

cat ~/.ssh/authorized_keys | sudo dokku ssh-keys:add admin
sudo dokku plugin:install https://github.com/dokku/dokku-postgres.git postgres
sudo dokku plugin:install https://github.com/dokku/dokku-letsencrypt.git
dokku domains:set-global duckdns.org
```
✅ `dokku version` mencetak nomor versi, dan `sudo dokku plugin:list` memuat `postgres` dan `letsencrypt`.

Supaya anggota lain bisa ikut deploy, tambahkan public key mereka (isi file `~/.ssh/id_ed25519.pub` di laptop mereka):
```sh
echo '<public-key-anggota>' | sudo dokku ssh-keys:add <nama-anggota>
```

## 8. App, database, dan env

**🖥️ EC2**
```sh
dokku apps:create warin
dokku postgres:create warin-db
dokku postgres:link warin-db warin               # otomatis mengisi DATABASE_URL
dokku domains:set warin $SUB.duckdns.org
dokku builder:set warin build-dir app            # app ada di subfolder app/
dokku config:set --no-restart warin \
  BETTER_AUTH_SECRET="$(openssl rand -base64 32)" \
  BETTER_AUTH_URL=https://$SUB.duckdns.org \
  APP_URL=https://$SUB.duckdns.org \
  AWS_REGION=us-east-1 S3_BUCKET=$BUCKET TICKET_LAMBDA=warin-ticket-qr
dokku config:keys warin
```
✅ Daftar kunci memuat tujuh nama (setelah deploy pertama bertambah `GIT_REV`): `APP_URL`, `AWS_REGION`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DATABASE_URL`, `S3_BUCKET`, `TICKET_LAMBDA`.

Env produksi hanya diatur lewat `dokku config:set`. Jangan menaruh nilainya di repo.

## 9. Deploy pertama dan HTTPS

**💻 Laptop**, di root repo.
```sh
git remote add dokku dokku@<subdomain-duckdns>.duckdns.org:warin
git push dokku main
```
Build pertama memakan sekitar 5 menit. Dokku membangun image dari `app/Dockerfile`, menjalankan migrasi database (`predeploy` di `app/app.json`), mengecek `/api/health`, lalu mengalihkan traffic ke container baru.

✅ Keluaran berakhir dengan `=====> Application deployed:`.

**🖥️ EC2.** Arahkan port 80 ke app, lalu pasang sertifikat.
```sh
dokku ports:set warin http:80:3000
dokku letsencrypt:set warin email <email-kamu>
dokku letsencrypt:enable warin
dokku letsencrypt:cron-job --add
curl -s https://$SUB.duckdns.org/api/health
```
✅ Perintah terakhir mencetak `ok`.

`ports:set` wajib dijalankan sebelum `letsencrypt:enable`: pada deploy pertama Dokku memetakan port 3000 ke 3000, sehingga Let's Encrypt tidak bisa menjangkau app lewat port 80. Email dipakai Let's Encrypt untuk pemberitahuan sertifikat yang hampir kedaluwarsa.

## 10. Cek akhir

Buka `https://<subdomain-duckdns>.duckdns.org` di browser dan jalankan alur ini. Pakai dua browser (atau satu jendela biasa dan satu incognito) untuk penyelenggara dan peserta.

- [ ] Daftar akun, lalu buat organisasi.
- [ ] Buat event dengan jam buka beberapa menit lagi, unggah poster, publikasikan. Poster tampil di halaman publik event.
- [ ] Di browser kedua: daftar akun peserta, tunggu jam buka, **Masuk antrean**, lalu **Ambil tiket**.
- [ ] Halaman tiket menampilkan gambar QR (dibuat Lambda, biasanya dalam beberapa detik).
- [ ] Di browser pertama: buka Check-in event itu, ketik kode tiket. Jumlah hadir bertambah.
- [ ] Dari HP: buka halaman Check-in, nyalakan kamera, scan QR tiket.

Data demo dibuat lewat UI seperti di atas. **Jangan menjalankan `npm run seed` ke database produksi**: password akun demonya tertulis di repo publik.

## Deploy berikutnya

Setelah semua di atas selesai, deploy perubahan cukup satu perintah.

**💻 Laptop**
```sh
git push dokku main
```

Migrasi database jalan otomatis. Kalau healthcheck gagal, Dokku membatalkan deploy dan versi lama tetap melayani.

Melihat keadaan app:

**🖥️ EC2**
```sh
dokku logs warin -t            # log langsung, Ctrl+C untuk keluar
dokku ps:report warin          # status container
dokku config:show warin        # env yang terpasang
```

## Tiap sesi lab

Learner Lab menghentikan EC2 saat sesi berakhir. Data di disk dan database tetap ada.

1. **Start Lab**, lalu start instance `warin` di konsol EC2, atau dari laptop setelah memperbarui kredensial (langkah 1):
   ```sh
   aws ec2 start-instances --instance-ids <instance-id>
   ```
2. Tunggu 1 sampai 5 menit. Server melaporkan IP barunya ke DuckDNS sendiri.
3. Buka `https://<subdomain-duckdns>.duckdns.org/api/health`. Kalau jawabannya `ok`, app siap.
4. Selesai bekerja: stop instance, atau biarkan lab berhenti sendiri.

Untuk SSH ketika nama DuckDNS belum mengikuti, pakai IP publik yang tertera di konsol EC2.

## Backup database ke S3

Dijalankan di server dengan instance profile, tanpa access key.

**🖥️ EC2**
```sh
sudo snap install aws-cli --classic               # sekali saja
F=warin-db-$(date -u +%Y%m%dT%H%MZ).dump
dokku postgres:export warin-db > /tmp/$F
aws s3 cp /tmp/$F s3://$BUCKET/backups/$F --region us-east-1 && rm /tmp/$F
aws s3 ls s3://$BUCKET/backups/
```
✅ File `.dump` muncul di daftar. Memulihkan: unduh file itu ke server, lalu `dokku postgres:import warin-db < file.dump`.

## Troubleshooting

| Gejala | Penyebab dan perbaikan |
|---|---|
| Perintah `aws` gagal dengan `ExpiredToken` atau `InvalidClientTokenId` | Kredensial lab sudah berganti. Ulangi langkah 1 |
| `ssh` menolak dengan `Permission denied (publickey)` | Key pair instance bukan dari SSH key laptop ini. Untuk `git push`, public key belum ditambahkan lewat `dokku ssh-keys:add` |
| Build berhenti dengan `Killed` atau `exit 137` | RAM habis. Cek `free -h`, pastikan swap aktif (langkah 4) |
| Deploy gagal di `predeploy` | Migrasi gagal. Baca pesannya di keluaran `git push`, lalu `dokku logs warin` |
| Deploy gagal di healthcheck | App tidak bisa menjangkau database. Cek `dokku postgres:info warin-db` dan bahwa `DATABASE_URL` ada di `dokku config:keys warin` |
| `letsencrypt:enable` gagal | Nama DuckDNS belum menunjuk ke server, atau `ports:set` belum dijalankan. Cek dengan `dig +short` seperti di langkah 4 |
| `CredentialsProviderError` di log app | Instance profile belum terpasang, atau hop limit IMDS masih 1. Perbaiki dengan `aws ec2 modify-instance-metadata-options --instance-id <id> --http-tokens required --http-put-response-hop-limit 2` |
| Unggah poster gagal (error CORS di konsol browser) | Origin di CORS bucket tidak sama dengan URL app. Ulangi `put-bucket-cors` di langkah 5 |
| QR tiket tidak muncul | Cek `TICKET_LAMBDA` dan `S3_BUCKET` di env app, dan variabel `BUCKET` di Lambda. Log Lambda ada di CloudWatch, grup `/aws/lambda/warin-ticket-qr` |
| Login berhasil lalu dilempar ke `localhost` | `BETTER_AUTH_URL` belum berisi URL produksi |
| Kamera tidak muncul di halaman Check-in | Halaman dibuka tanpa HTTPS, atau izin kamera ditolak di browser |
| URL tidak bisa dibuka setelah EC2 di-start | DuckDNS belum mengikuti IP baru. SSH lewat IP publik, lihat `/var/log/duckdns.log`, jalankan `sudo /usr/local/bin/duckdns-update` |
| URL gagal dibuka hanya di jaringan atau perangkat tertentu | Pemblokir DNS (misalnya NextDNS dengan "Block Dynamic DNS Hostnames") memblokir domain DuckDNS. Masukkan domainnya ke allowlist |
| `dokku.com` tidak bisa dijangkau dari EC2 | Pakai URL GitHub seperti di langkah 7, bukan `dokku.com/bootstrap.sh` |

## Membersihkan

Kalau deploy ini sudah tidak dipakai, hapus resource supaya kredit lab tidak terpakai.

**💻 Laptop**
```sh
aws ec2 terminate-instances --instance-ids <instance-id>     # disk dan database ikut terhapus
aws lambda delete-function --function-name warin-ticket-qr
aws s3 rb s3://<nama-bucket> --force                         # menghapus semua isi bucket
```
Security group `warin-sg` dan key pair `warin` tidak ditagih dan boleh dibiarkan. Subdomain DuckDNS dihapus dari halaman duckdns.org.

## Catatan

- **Jangan menulis nilai asli di repo ini.** Repo publik: instance ID, IP, nama bucket, token DuckDNS, dan isi env disimpan di catatan tim, bukan di file mana pun di sini.
- **Deploy resmi tim belum dibuat.** Panduan ini baru dicoba sekali di akun uji (8 Des 2026, Dokku 0.38.34, plugin postgres 2.7.0, letsencrypt 0.25.2): seluruh alur di langkah 10 kecuali scan kamera dari HP, ditambah backup ke S3. Centang task terkait di `TASKS.md` setelah deploy tim selesai.
- **Yang belum diuji**: menyalakan ulang EC2 untuk membuktikan IP baru terlapor ke DuckDNS saat boot. Cron-nya sudah terpasang, tetapi belum pernah dicoba lewat stop lalu start.
- **Kenapa DuckDNS, bukan Elastic IP**: Elastic IP memberi IP tetap tetapi tetap ditagih saat instance mati. DuckDNS gratis dan URL-nya enak dibaca. Bayarannya jeda beberapa menit setelah instance di-start dan kemungkinan diblokir pemblokir DNS tertentu.
