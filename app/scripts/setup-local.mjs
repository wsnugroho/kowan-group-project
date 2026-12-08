// Development lokal: bikin bucket di MinIO (compose.yaml) kalau belum ada.
import { CreateBucketCommand, HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";

try {
  process.loadEnvFile(".env.local");
} catch {}

const bucket = process.env.S3_BUCKET;
if (!bucket) {
  console.log("S3_BUCKET kosong, lewati setup storage.");
  process.exit(0);
}

const s3 = new S3Client({
  region: process.env.AWS_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
});

try {
  await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  console.log(`bucket "${bucket}" sudah ada`);
} catch {
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  console.log(`bucket "${bucket}" dibuat`);
}
// MinIO mengizinkan CORS dari semua origin secara default; di AWS S3 CORS diset manual.
