import "server-only";
import { customAlphabet } from "nanoid";
import QRCode from "qrcode";
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { objectExists, presignGet, putObject, storageEnabled } from "@/lib/s3";

// Tanpa 0/O/1/I/L supaya kode mudah dibaca dan diketik manual.
export const generateCode = customAlphabet("23456789ABCDEFGHJKMNPQRSTUVWXYZ", 8);
export const newId = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 16);

export const CODE_PATTERN = /^[2-9A-HJ-KM-NP-Z]{8}$/;

export function isTicketCode(value: unknown): value is string {
  return typeof value === "string" && CODE_PATTERN.test(value);
}

export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const ticketUrl = (code: string) => `${appUrl()}/t/${code}`;
export const ticketKey = (code: string) => `tickets/${code}.png`;

const lambda = new LambdaClient({ region: process.env.AWS_REGION ?? "us-east-1" });

/**
 * Minta pembuatan gambar QR tiket (PNG) ke S3.
 * - Produksi: invoke AWS Lambda secara asinkron (InvocationType "Event").
 * - Lokal (TICKET_LAMBDA kosong): dibuat langsung di proses app, tanpa menunggu.
 * Tidak pernah melempar error: pendaftaran tetap sukses walau QR gagal dibuat.
 */
export function requestTicketImage(code: string): Promise<void> {
  if (!storageEnabled()) return Promise.resolve();
  const payload = { code, url: ticketUrl(code) };
  const fn = process.env.TICKET_LAMBDA;

  const job = fn
    ? lambda.send(
        new InvokeCommand({
          FunctionName: fn,
          InvocationType: "Event",
          Payload: Buffer.from(JSON.stringify(payload)),
        }),
      )
    : QRCode.toBuffer(payload.url, { type: "png", width: 512, margin: 2 }).then((png) =>
        putObject(ticketKey(code), png, "image/png"),
      );

  return job.then(
    () => undefined,
    (err) => console.error(`[ticket] gagal membuat QR ${code}:`, err),
  );
}

/** URL gambar QR di S3 kalau sudah ada, null kalau belum. */
export async function ticketImageUrl(code: string) {
  if (!storageEnabled()) return null;
  if (!(await objectExists(ticketKey(code)))) return null;
  return presignGet(ticketKey(code));
}

/** Fallback tanpa object storage: QR sebagai data URL. */
export function ticketDataUrl(code: string) {
  return QRCode.toDataURL(ticketUrl(code), { width: 512, margin: 2 });
}

/** Ambil kode dari hasil scan: URL tiket penuh atau kode saja. */
export function parseTicketInput(raw: string): string | null {
  const trimmed = raw.trim();
  const last = trimmed.split(/[/?#]/).filter(Boolean).pop() ?? "";
  const candidate = (trimmed.includes("/t/") ? trimmed.split("/t/")[1].split(/[/?#]/)[0] : last)
    .toUpperCase();
  return CODE_PATTERN.test(candidate) ? candidate : null;
}
