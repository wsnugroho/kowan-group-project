import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

/**
 * App ini memanggil Better Auth dari server action (`auth.api.*`), tempat aturan
 * app dicek: peran, pola slug, satu akun satu organisasi, panjang nama.
 * Endpoint HTTP bawaan Better Auth tidak tahu aturan itu, jadi hanya yang
 * membaca saja yang dibuka. Sisanya dijawab 404.
 */
const OPEN_PATHS = new Set(["/api/auth/ok", "/api/auth/get-session"]);

const handler = toNextJsHandler(auth);

export async function GET(request: Request) {
  const { pathname } = new URL(request.url);
  if (!OPEN_PATHS.has(pathname.replace(/\/+$/, ""))) return new Response(null, { status: 404 });
  return handler.GET(request);
}

export function POST() {
  return new Response(null, { status: 404 });
}
