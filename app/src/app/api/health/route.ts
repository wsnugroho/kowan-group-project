import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

/** Dipakai healthcheck Dokku: app hidup dan database bisa dihubungi. */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return new Response("ok", { headers: { "content-type": "text/plain" } });
  } catch {
    return new Response("database unreachable", { status: 503 });
  }
}
