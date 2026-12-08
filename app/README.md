# Warin: aplikasi web (Next.js)

Cara menjalankan ada di [README root](../README.md). Arsitektur dan aturan kode ada di [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).

```
src/
├── actions/      server actions: auth, org, events, queue (antrean + ambil tiket), registration (check-in), team
├── app/          routes: (auth) sign-in/up/onboarding/undangan, dashboard/*, (public) o/* t/* tiket, api/*
├── components/   ui/ (shadcn) + app/ (komponen aplikasi)
├── db/           skema Drizzle + koneksi
└── lib/          auth, tenant, limits, queue, phase, s3, ticket, queries, time, form
scripts/          migrate.mjs (predeploy Dokku), setup-local.mjs, seed.ts, queue-check.ts
drizzle/          file migrasi SQL
```
