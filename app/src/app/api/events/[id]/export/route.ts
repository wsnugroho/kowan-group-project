import { canManage, getTenant, requireEventInOrg } from "@/lib/tenant";
import { listRegistrations } from "@/lib/queries";
import { TIME_ZONE } from "@/lib/time";

export const dynamic = "force-dynamic";

function csvCell(value: string) {
  // Cegah CSV/formula injection saat dibuka di Excel/Sheets.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

const fmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "medium",
});

export async function GET(_: Request, ctx: RouteContext<"/api/events/[id]/export">) {
  const tenant = await getTenant();
  if (!tenant) return new Response("Unauthorized", { status: 401 });
  // Staf hanya melihat nama dan kode peserta, jadi tidak boleh mengekspor data lengkap.
  if (!canManage(tenant.role)) return new Response("Forbidden", { status: 403 });
  const { id } = await ctx.params;
  const ev = await requireEventInOrg(id, tenant.org.id);
  const rows = await listRegistrations(ev.id);

  const header = ["nama", "email", "nomor hp", "kode", "terdaftar (WIB)", "check-in (WIB)"];
  const lines = [header.map(csvCell).join(",")];
  for (const r of rows.reverse()) {
    lines.push(
      [r.name, r.email, r.phone ?? "", r.code, fmt.format(r.createdAt), r.checkedInAt ? fmt.format(r.checkedInAt) : ""]
        .map(csvCell)
        .join(","),
    );
  }

  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="peserta-${ev.slug}.csv"`,
      "cache-control": "no-store",
    },
  });
}
