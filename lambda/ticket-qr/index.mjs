// AWS Lambda: membuat gambar QR tiket (PNG) dan menyimpannya ke S3.
// Dipanggil async oleh app (InvocationType "Event") dengan payload { code, url }.
// Lambda TIDAK mengakses database; key S3 sudah ditentukan dari kode tiket.
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import QRCode from "qrcode";

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT || undefined, // hanya untuk tes lokal ke MinIO
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
});
const CODE = /^[2-9A-HJ-KM-NP-Z]{8}$/;

export const handler = async (event) => {
  const { code, url } = typeof event === "string" ? JSON.parse(event) : event;
  if (!CODE.test(code ?? "") || typeof url !== "string" || !url.endsWith(`/t/${code}`)) {
    throw new Error(`payload tidak valid: ${JSON.stringify(event)}`);
  }
  const png = await QRCode.toBuffer(url, { type: "png", width: 512, margin: 2 });
  const key = `tickets/${code}.png`;
  await s3.send(
    new PutObjectCommand({ Bucket: process.env.BUCKET, Key: key, Body: png, ContentType: "image/png" }),
  );
  console.log(JSON.stringify({ msg: "ticket generated", code, key, bytes: png.length }));
  return { key };
};
