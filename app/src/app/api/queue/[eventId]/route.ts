import { isId } from "@/lib/input";
import { getSession } from "@/lib/tenant";
import { getQueueSnapshot } from "@/lib/queue";

export const dynamic = "force-dynamic";

/** Status antrean akun yang sedang login. Dipanggil berkala oleh halaman ruang tunggu. */
export async function GET(_: Request, ctx: RouteContext<"/api/queue/[eventId]">) {
  const session = await getSession();
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { eventId } = await ctx.params;
  if (!isId(eventId)) return Response.json({ error: "not_found" }, { status: 404 });
  const snapshot = await getQueueSnapshot(eventId, session.user.id);
  if (!snapshot) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json(snapshot, { headers: { "cache-control": "no-store" } });
}
