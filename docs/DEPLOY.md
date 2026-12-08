# DEPLOY: runbook AWS Learner Lab + Dokku

Semua di region `us-east-1`. Ganti `<...>` dengan nilai kalian. Catat ID dan IP yang dipakai di bagian "Nilai aktual" paling bawah.

> Learner Lab: kredensial dan sesi bersifat sementara. EC2 otomatis berhenti saat sesi lab berakhir dan perlu di-start lagi di sesi berikutnya. Karena IP sudah dikunci pakai Elastic IP, URL tidak berubah.

## 1. EC2

- AMI: Ubuntu 24.04 LTS. Tipe: **t3.medium** (4 GB, cukup untuk `next build`). Disk: 30 GB gp3.
- Key pair: pakai key yang sudah ada di akun anggota yang bertugas.
- **IAM instance profile: `LabInstanceProfile`**. Ini yang bikin app bisa akses S3 dan Lambda tanpa access key.
- Security group inbound: 22 (SSH, sebaiknya IP sendiri saja), 80, 443.
- Alokasikan **Elastic IP**, lalu associate ke instance.

Izinkan container mengambil kredensial instance profile. IMDSv2 secara default membatasi hop ke 1, sehingga request dari dalam Docker tidak sampai:
```sh
aws ec2 modify-instance-metadata-options --instance-id <id> \
  --http-tokens required --http-put-response-hop-limit 2
```

## 2. Server dasar

```sh
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Dokku + plugin

Install Dokku versi stabil terbaru (ikuti bootstrap script di dokku.com/docs/getting-started/installation), lalu:
```sh
cat ~/.ssh/authorized_keys | sudo dokku ssh-keys:add admin   # tambahkan juga public key anggota lain
sudo dokku plugin:install https://github.com/dokku/dokku-postgres.git postgres
sudo dokku plugin:install https://github.com/dokku/dokku-letsencrypt.git
dokku domains:set-global <ELASTIC-IP-dengan-strip>.sslip.io      # contoh 3-90-12-7.sslip.io
```

## 4. App + database

```sh
dokku apps:create warin
dokku postgres:create warin-db
dokku postgres:link warin-db warin          # otomatis set DATABASE_URL
dokku config:set warin \
  BETTER_AUTH_SECRET="$(openssl rand -base64 32)" \
  BETTER_AUTH_URL=https://warin.<ip>.sslip.io \
  APP_URL=https://warin.<ip>.sslip.io \
  AWS_REGION=us-east-1 S3_BUCKET=<bucket> TICKET_LAMBDA=warin-ticket-qr
dokku builder:set warin build-dir app        # karena app ada di subfolder app/
```

Kalau `builder:set build-dir` tidak tersedia di versi Dokku kalian, deploy dengan `git subtree push --prefix app dokku main`.

## 5. Deploy

```sh
git remote add dokku dokku@<ip>:warin
git push dokku main
```

Dokku melihat ada `Dockerfile`, jadi build pakai Docker. Urutannya: predeploy (`app.json`) menjalankan migrasi, lalu healthcheck `/api/health`, lalu traffic dialihkan ke container baru (zero-downtime).

Cek port container: `dokku ports:report warin`. Harus `http:80:3000` (atau sesuai `EXPOSE`). Kalau belum, set dengan `dokku ports:set warin http:80:3000`.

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

Fallback kalau Let's Encrypt gagal (rate limit di sslip.io): jalankan `cloudflared tunnel --url http://localhost:80` di EC2 untuk dapat URL `https://*.trycloudflare.com` sementara (cukup untuk demo kamera), atau pakai domain gratis yang diarahkan ke Elastic IP.

## 7. S3

```sh
aws s3api create-bucket --bucket <bucket> --region us-east-1
aws s3api put-public-access-block --bucket <bucket> --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-cors --bucket <bucket> --cors-configuration '{
  "CORSRules":[{"AllowedOrigins":["https://warin.<ip>.sslip.io","http://localhost:3000"],
  "AllowedMethods":["PUT","GET"],"AllowedHeaders":["*"],"MaxAgeSeconds":3000}]}'
```

## 8. Lambda `warin-ticket-qr`

```sh
cd lambda/ticket-qr && npm run zip && cd ..      # menghasilkan lambda/ticket-qr.zip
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

Pakai runtime Node.js terbaru yang tersedia di konsol Lambda kalau `nodejs22.x` sudah usang. `@aws-sdk/client-s3` sudah tersedia di runtime, jadi yang perlu dibundel cuma `qrcode`.

## 9. Backup DB ke S3 (bukti availability)

```sh
dokku postgres:backup-auth warin-db <AWS_KEY> <AWS_SECRET> us-east-1   # kredensial Learner Lab sementara
dokku postgres:backup warin-db <bucket>
```

Perintah ini butuh access key. Kredensial Learner Lab sifatnya sementara, jadi cukup jalankan sekali untuk bukti di laporan, lalu hapus auth-nya (`postgres:backup-deauth`). Alternatif: `dokku postgres:export warin-db > dump.sql` lalu `aws s3 cp` dari EC2 (pakai instance profile, tanpa key).

## 10. Rutinitas tiap sesi lab

1. Start lab → start EC2 (IP tetap karena Elastic IP).
2. Cek `https://warin.<ip>.sslip.io/api/health`.
3. Selesai → biarkan lab berhenti sendiri, atau stop EC2.

## Troubleshooting cepat

| Gejala | Cek |
|---|---|
| Build ke-kill / exit 137 | Swap belum aktif atau RAM kurang, cek `free -h` |
| `CredentialsProviderError` di app | Instance profile belum terpasang atau hop limit IMDS masih 1 |
| Upload poster gagal CORS | Origin di CORS bucket belum sesuai URL app |
| Kamera tidak muncul | Bukan HTTPS, atau izin kamera di browser ditolak |
| Login redirect ke localhost | `BETTER_AUTH_URL` belum diset ke URL produksi |
| Deploy gagal di predeploy | `dokku logs warin` / jalankan `node scripts/migrate.mjs` manual via `dokku run warin` |

## Nilai aktual (isi)

| | |
|---|---|
| Instance ID | |
| Elastic IP | |
| URL app | |
| Bucket | |
| Lambda | `warin-ticket-qr` |
