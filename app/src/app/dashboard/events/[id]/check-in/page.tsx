import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { eventStats } from "@/lib/queries";
import { requireEventInOrg, requireTenant } from "@/lib/tenant";
import { CheckInScanner } from "./scanner";

export const metadata: Metadata = { title: "Check-in" };

export default async function CheckInPage({ params }: PageProps<"/dashboard/events/[id]/check-in">) {
  const { id } = await params;
  const tenant = await requireTenant();
  const ev = await requireEventInOrg(id, tenant.org.id);
  const stats = await eventStats(ev.id);

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Check-in"
        crumbs={[{ label: "Event", href: "/dashboard" }, { label: ev.title, href: `/dashboard/events/${ev.id}` }, { label: "Check-in" }]}
        description={ev.title}
      />
      <Card className="max-w-md flex-row items-center gap-4 px-5 py-3 shadow-none">
        <span className="font-heading text-6xl leading-none font-black text-success tabular-nums">{stats.checkedIn}</span>
        <div className="grid flex-1 gap-1.5">
          <span className="font-bold">dari {stats.registered} sudah hadir</span>
          <Progress
            value={stats.registered ? (stats.checkedIn / stats.registered) * 100 : 0}
            className="[&_[data-slot=progress-indicator]]:bg-success"
          />
        </div>
      </Card>
      <CheckInScanner eventId={ev.id} eventTitle={ev.title} />
    </div>
  );
}
