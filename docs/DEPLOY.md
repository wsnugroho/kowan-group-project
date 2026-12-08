# DEPLOY: runbook AWS Learner Lab + Dokku

Semua di region `us-east-1`. Ganti `<...>` dengan nilai kalian. Catat nilai yang dipakai di bagian "Nilai aktual" paling bawah.

> Learner Lab: kredensial dan sesi bersifat sementara. EC2 otomatis berhenti saat sesi lab berakhir dan perlu di-start lagi di sesi berikutnya. Tidak ada Elastic IP, jadi IP publik EC2 berganti tiap kali instance di-start. URL tetap `https://warin.duckdns.org` karena DuckDNS (DNS dinamis) diperbarui otomatis dari EC2, lihat §2.

## 1. EC2

- AMI: Ubuntu 24.04 LTS. Tipe: **t3.medium** (4 GB, cukup untuk `next build`). Disk: 30 GB gp3.
- Key pair: pakai key yang sudah ada di akun anggota yang bertugas.
- **IAM instance profile: `LabInstanceProfile`**. Ini yang bikin app bisa akses S3 dan Lambda tanpa access key.
- Security group inbound: 22 (SSH, sebaiknya IP sendiri saja), 80, 443.
- IP publik: otomatis (auto-assign), **tanpa Elastic IP**. Elastic IP sempat dibuat, lalu dilepas dan dihapus untuk menghemat kredit Learner Lab karena tetap ditagih saat instance mati. Akibatnya IP berganti tiap kali instance di-start, dan domain diurus DuckDNS (§2).
- Learner Lab membatasi **9 instance berjalan** per region. Kalau sudah penuh, stop atau hapus instance lain dulu sebelum membuat yang ini.

Izinkan container mengambil kredensial instance profile. IMDSv2 secara default membatasi hop ke 1, sehingga request dari dalam Docker tidak sampai:
```sh
aws ec2 modify-instance-metadata-options --instance-id <id> \
  --http-tokens required --http-put-response-hop-limit 2
```
Bisa juga langsung saat membuat instance (ini yang dipakai): `aws ec2 run-instances ... --metadata-options 'HttpTokens=required,HttpPutResponseHopLimit=2,HttpEndpoint=enabled'`.

## 2. Server dasar

```sh
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### Pembaru DuckDNS

Domain app adalah subdomain gratis DuckDNS: `warin.duckdns.org`. Buat subdomain `warin` di duckdns.org, lalu salin token akunnya. Token hanya disimpan di server, **bukan di repo**.

```sh
echo '<token>' | sudo tee /etc/duckdns.token >/dev/null
sudo chown root:root /etc/duckdns.token && sudo chmod 600 /etc/duckdns.token

sudo tee /usr/local/bin/duckdns-update >/dev/null <<'EOF'
#!/bin/sh
# ip= dikosongkan: DuckDNS memakai IP asal request (IP publik EC2 saat ini)
curl -fsS "https://www.duckdns.org/update?domains=warin&token=$(cat /etc/duckdns.token)&ip=" \
  -o /var/log/duckdns.log
EOF
sudo chmod 755 /usr/local/bin/duckdns-update

sudo tee /etc/cron.d/duckdns >/dev/null <<'EOF'
@reboot root sleep 15; /usr/local/bin/duckdns-update
*/5 * * * * root /usr/local/bin/duckdns-update
EOF

sudo /usr/local/bin/duckdns-update && sudo cat /var/log/duckdns.log    # harus OK
```

Hasil terakhir ada di `/var/log/duckdns.log` (`OK` atau `KO`). Cron `@reboot` memperbarui IP saat instance menyala, dan cron 5 menit menjadi jaring pengaman.

Alasan tidak memakai Elastic IP: Elastic IP memberi IP tetap, tetapi tetap ditagih saat instance mati. DuckDNS gratis dan URL-nya lebih rapi. Konsekuensinya: ada jeda DNS beberapa menit setelah EC2 di-start, dan sebagian pemblokir DNS memblokir domain DNS dinamis (lihat Troubleshooting).

## 3. Dokku + plugin

Install Dokku versi stabil terbaru (ikuti bootstrap script di dokku.com/docs/getting-started/installation). Yang terpasang: Dokku 0.38.34, plugin postgres 2.7.0, letsencrypt 0.25.2. Saat deploy, `dokku.com` tidak bisa dijangkau dari EC2, jadi bootstrap diambil dari GitHub:
```sh
curl -fsSL -o /tmp/bootstrap.sh https://raw.githubusercontent.com/dokku/dokku/<tag>/bootstrap.sh
sudo DOKKU_TAG=<tag> bash /tmp/bootstrap.sh
```
Lalu:
```sh
cat ~/.ssh/authorized_keys | sudo dokku ssh-keys:add admin   # tambahkan juga public key anggota lain
sudo dokku plugin:install https://github.com/dokku/dokku-postgres.git postgres
sudo dokku plugin:install https://github.com/dokku/dokku-letsencrypt.git
dokku domains:set-global duckdns.org
```

## 4. App + database

```sh
dokku apps:create warin
dokku postgres:create warin-db
dokku postgres:link warin-db warin          # otomatis set DATABASE_URL
dokku domains:set warin warin.duckdns.org
dokku config:set warin \
  BETTER_AUTH_SECRET="$(openssl rand -base64 32)" \
  BETTER_AUTH_URL=https://warin.duckdns.org \
  APP_URL=https://warin.duckdns.org \
  AWS_REGION=us-east-1 S3_BUCKET=<bucket> TICKET_LAMBDA=warin-ticket-qr
dokku builder:set warin build-dir app        # karena app ada di subfolder app/
```

Kalau `builder:set build-dir` tidak tersedia di versi Dokku kalian, deploy dengan `git subtree push --prefix app dokku main`.

## 5. Deploy

```sh
git remote add dokku dokku@warin.duckdns.org:warin
git push dokku main
```

SSH admin: `ubuntu@warin.duckdns.org`, atau IP publik saat itu (lihat konsol EC2) kalau DNS belum menunjuk IP baru.

Dokku melihat ada `Dockerfile`, jadi build pakai Docker. Urutannya: predeploy (`app.json`) menjalankan migrasi, lalu healthcheck `/api/health`, lalu traffic dialihkan ke container baru (zero-downtime).

Cek port container: `dokku ports:report warin`. Harus `http:80:3000`. Pada deploy pertama Dokku memetakan `http:3000:3000` (mengikuti `EXPOSE`), jadi wajib dijalankan sekali sebelum Let's Encrypt: `dokku ports:set warin http:80:3000`. Setelah `letsencrypt:enable`, petanya menjadi `http:80:3000 https:443:3000`.

Contoh `app/app.json`:
```json
{
  "scripts": { "dokku": { "predeploy": "node scripts/migrate.mjs" } },
  "healthchecks": {
    "web": [{ "type": "startup", "name": "health", "path": "/api/health", "attempts": 5 }]
  }
}
```
`app/Dockerfile` sudah menangani ini: stage `migrator` memasang `drizzle-orm` + `pg` ke `scripts/node_modules`, dan folder `drizzle/` ikut di-COPY. Sudah dites lokal: `docker build` → `node scripts/migrate.mjs` ke DB kosong → `node server.js` → `/api/health` 200.

## 6. HTTPS

```sh
dokku letsencrypt:set warin email <email-salah-satu-anggota>
dokku letsencrypt:enable warin
dokku letsencrypt:cron-job --add
```

Sertifikat terikat ke nama domain, bukan ke IP, jadi tidak terpengaruh pergantian IP. Syaratnya `warin.duckdns.org` sudah menunjuk IP EC2 saat `letsencrypt:enable` dijalankan.

Fallback kalau Let's Encrypt gagal: jalankan `cloudflared tunnel --url http://localhost:80` di EC2 untuk dapat URL `https://*.trycloudflare.com` sementara (cukup untuk demo kamera).

## 7. S3

```sh
aws s3api create-bucket --bucket <bucket> --region us-east-1
aws s3api put-public-access-block --bucket <bucket> --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-cors --bucket <bucket> --cors-configuration '{
  "CORSRules":[{"AllowedOrigins":["https://warin.duckdns.org","http://localhost:3000"],
  "AllowedMethods":["PUT","GET"],"AllowedHeaders":["*"],"MaxAgeSeconds":3000}]}'
```

## 8. Lambda `warin-ticket-qr`

```sh
cd lambda/ticket-qr && npm run zip && cd ..      # menghasilkan lambda/ticket-qr.zip (butuh perintah `zip`)
ROLE=$(aws iam get-role --role-name LabRole --query Role.Arn --output text)
aws lambda create-function --function-name warin-ticket-qr \
  --runtime nodejs22.x --handler index.handler --role "$ROLE" \
  --zip-file fileb://ticket-qr.zip --timeout 15 --memory-size 256 \
  --environment Variables={BUCKET=<bucket>}
# update kode berikutnya:
aws lambda update-function-code --function-name warin-ticket-qr --zip-file fileb://ticket-qr.zip
# tes:
aws lambda invoke --function-name warin-ticket-qr \
  --cli-binary-format raw-in-base64-out \
  --payload '{"code":"TEST2345","url":"https://example.com/t/TEST2345"}' /dev/stdout
```

Kalau `zip` tidak terpasang, isi yang sama bisa dibuat dengan `npm ci --omit=dev` lalu `python3 -m zipfile -c ../ticket-qr.zip index.mjs package.json node_modules`.

Pakai runtime Node.js terbaru yang tersedia di konsol Lambda kalau `nodejs22.x` sudah usang. `@aws-sdk/client-s3` sudah tersedia di runtime, jadi yang perlu dibundel cuma `qrcode`.

## 9. Backup DB ke S3 (bukti availability)

```sh
dokku postgres:backup-auth warin-db <AWS_KEY> <AWS_SECRET> us-east-1   # kredensial Learner Lab sementara
dokku postgres:backup warin-db <bucket>
```

Perintah ini butuh access key. Kredensial Learner Lab sifatnya sementara, jadi cukup jalankan sekali untuk bukti di laporan, lalu hapus auth-nya (`postgres:backup-deauth`).

Yang dipakai (8 Des) adalah jalur tanpa access key, dijalankan di EC2 dengan instance profile:
```sh
sudo snap install aws-cli --classic              # sekali saja
F=warin-db-$(date -u +%Y%m%dT%H%MZ).dump
dokku postgres:export warin-db > /tmp/$F          # format pg_dump custom
aws s3 cp /tmp/$F s3://<bucket>/backups/$F --region us-east-1 && rm /tmp/$F
```
Pulihkan dengan `dokku postgres:import warin-db < file.dump`.

## 10. Rutinitas tiap sesi lab

1. Start lab → start EC2. IP publiknya baru.
2. Tunggu ±1–5 menit sampai DuckDNS menunjuk IP baru (cron `@reboot`, TTL DuckDNS 60 detik).
3. Cek `https://warin.duckdns.org/api/health`.
4. Selesai → biarkan lab berhenti sendiri, atau stop EC2.

Catatan: start ulang EC2 untuk membuktikan pembaruan IP otomatis saat boot **belum pernah dicoba**. Yang sudah diverifikasi di `https://warin.duckdns.org`: alur lengkap daftar → organisasi → event + poster S3 → antre → tiket → QR Lambda → check-in kode manual. Kalau URL tidak bisa dibuka setelah start, lihat Troubleshooting.

## Troubleshooting cepat

| Gejala | Cek |
|---|---|
| Build ke-kill / exit 137 | Swap belum aktif atau RAM kurang, cek `free -h` |
| `CredentialsProviderError` di app | Instance profile belum terpasang atau hop limit IMDS masih 1 |
| Upload poster gagal CORS | Origin di CORS bucket belum sesuai URL app |
| Kamera tidak muncul | Bukan HTTPS, atau izin kamera di browser ditolak |
| Login redirect ke localhost | `BETTER_AUTH_URL` belum diset ke URL produksi |
| URL tidak bisa dibuka setelah EC2 di-start | DuckDNS belum menunjuk IP baru. SSH lewat IP publik saat itu, cek `/var/log/duckdns.log`, lalu jalankan `sudo /usr/local/bin/duckdns-update` |
| `warin.duckdns.org` dijawab `0.0.0.0`, atau hanya gagal dibuka di jaringan tertentu | Pemblokir DNS (mis. NextDNS dengan opsi "Block Dynamic DNS Hostnames") memblokir domain DuckDNS. Allowlist `warin.duckdns.org` |
| Deploy gagal di predeploy | `dokku logs warin` / jalankan `node scripts/migrate.mjs` manual via `dokku run warin` |

## Nilai aktual

Repo ini publik, jadi instance ID, IP publik, token DuckDNS, dan nama bucket **tidak ditulis di sini**. Simpan di catatan tim. Instance dan IP saat ini bisa dilihat lagi dengan `aws ec2 describe-instances --filters Name=tag:Project,Values=warin`, dan env app dengan `dokku config:show warin`.

| | |
|---|---|
| Deploy pertama | 8 Des 2026 |
| Instance | tag `Name=warin`, `t3.medium`, Ubuntu 24.04, key pair milik anggota yang deploy |
| Security group | `warin-sg`: 22, 80, 443 terbuka ke publik (SSH hanya dengan key) |
| IP publik | otomatis, berganti tiap start. Tidak ada Elastic IP |
| URL app | `https://warin.duckdns.org` (DuckDNS, diperbarui oleh `/etc/cron.d/duckdns`) |
| Bucket | `warin-<acak>`: `posters/`, `tickets/`, `backups/` |
| Lambda | `warin-ticket-qr` (`nodejs22.x`, `LabRole`) |
