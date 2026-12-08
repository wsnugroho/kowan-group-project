// Jalankan handler ke MinIO lokal (docker compose up -d): npm run test:local
process.env.BUCKET ??= "warin";
process.env.S3_ENDPOINT ??= "http://localhost:9000";
process.env.S3_FORCE_PATH_STYLE ??= "true";
process.env.AWS_REGION ??= "us-east-1";
process.env.AWS_ACCESS_KEY_ID ??= "warin";
process.env.AWS_SECRET_ACCESS_KEY ??= "warin-secret";
const { handler } = await import("./index.mjs");
console.log(await handler({ code: "TEST2345", url: "http://localhost:3000/t/TEST2345" }));
