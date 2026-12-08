import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlusIcon, ImageIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { PhaseBadge } from "@/components/app/event-status-badge";
import { PageHeader } from "@/components/app/page-header";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { type EventPhase, eventPhase } from "@/lib/phase";
import { listOrgEvents } from "@/lib/queries";
import { posterUrl } from "@/lib/s3";
import { canManage, requireTenant } from "@/lib/tenant";
import { cn } from "@/lib/utils";
import { advanceQueue } from "@/lib/queue";
import { formatOpenedAt, formatOpensIn, formatShortDate, formatShortDateTime } from "@/lib/time";

type Row = Awaited<ReturnType<typeof listOrgEvents>>[number];

function queueLine(e: Row, phase: EventPhase) {
  switch (phase) {
    case "draft":
      return "Belum dipublikasikan";
    case "scheduled":
      return `Pendaftaran dibuka ${formatShortDateTime(e.opensAt)}`;
    case "open":
    case "paused":
      return e.queueEnabled
        ? `Dibuka ${formatOpenedAt(e.opensAt)} · ${e.waiting.toLocaleString("id-ID")} mengantre · ${e.holding} memegang kursi`
        : `Dibuka ${formatOpenedAt(e.opensAt)} · tanpa antrean · ${e.holding} memegang kursi`;
    case "sold_out":
      return `${e.queuedUsers.toLocaleString("id-ID")} orang sempat mengantre`;
    case "closed":
      return `${e.checkedIn} dari ${e.registered} peserta hadir`;
  }
}
import { Flash } from "./flash";

export const metadata: Metadata = { title: "Event" };

export default async function DashboardPage() {
  const tenant = await requireTenant();
  // Gerakkan antrean event yang sedang buka supaya angka di daftar tidak basi.
  const live = await listOrgEvents(tenant.org.id);
  const now = new Date();
  await Promise.all(
    live.filter((e) => e.status === "published" && e.opensAt <= now && e.waiting + e.holding > 0).map((e) => advanceQueue(e.id, now)),
  );
  const events = await listOrgEvents(tenant.org.id);
  const posters = await Promise.all(events.map((e) => posterUrl(e.posterKey)));
  const published = events.filter((e) => e.status === "published").length;
  const manager = canManage(tenant.role);

  return (
    <div className="grid gap-6">
      <Flash />
      <PageHeader
        title="Event"
        description={`${published} event aktif`}
        actions={
          manager && (
            <ButtonLink size="lg" href="/dashboard/events/new">
              <PlusIcon data-icon="inline-start" /> Buat event
            </ButtonLink>
          )
        }
      />

      {events.length === 0 ? (
        <Empty className="border-2 border-dashed bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarPlusIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada event</EmptyTitle>
            <EmptyDescription>Event pertamamu tinggal satu klik lagi.</EmptyDescription>
          </EmptyHeader>
          {manager && (
            <EmptyContent>
              <ButtonLink href="/dashboard/events/new">
                <PlusIcon data-icon="inline-start" /> Buat event
              </ButtonLink>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <ul className="grid gap-5">
          {events.map((e, i) => {
            const phase = eventPhase(e, e.registered);
            return (
            <li key={e.id}>
              <Link href={`/dashboard/events/${e.id}`} className="group block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                <Card
                  className={cn(
                    "flex-row flex-wrap items-center gap-5 p-4 transition-transform group-hover:-translate-px group-hover:shadow-brutal-lg",
                    e.status === "draft" && "border-dashed shadow-none",
                  )}
                >
                  <div className="aspect-video w-44 shrink-0 overflow-hidden rounded-lg border-2 bg-muted">
                    {posters[i] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={posters[i]!} alt="" className="size-full object-cover" />
                    ) : (
                      <div className="grid size-full place-items-center p-2 text-center text-xs text-muted-foreground">
                        <ImageIcon className="mb-1 size-5" />
                        Belum ada poster
                      </div>
                    )}
                  </div>
                  <div className="grid min-w-0 flex-[1_1_320px] gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <PhaseBadge phase={phase} queueEnabled={e.queueEnabled} label={phase === "scheduled" ? formatOpensIn(e.opensAt) : undefined} />
                      <span>
                        Acara {formatShortDate(e.startsAt)} · {e.location}
                      </span>
                    </div>
                    <h2 className="line-clamp-2 text-4xl">{e.title}</h2>
                    <span className="text-sm text-muted-foreground">{queueLine(e, phase)}</span>
                    <div className="flex max-w-md items-center gap-3">
                      <Progress value={Math.min(100, (e.registered / e.quota) * 100)} className="flex-1" />
                      <span className="text-sm font-bold whitespace-nowrap tabular-nums">
                        {e.registered}/{e.quota}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-6 pr-2">
                    <div>
                      <div className="font-heading text-5xl leading-none font-black tabular-nums">{e.registered}</div>
                      <div className="text-sm text-muted-foreground">terdaftar</div>
                    </div>
                    <div>
                      <div className="font-heading text-5xl leading-none font-black text-success tabular-nums">{e.checkedIn}</div>
                      <div className="text-sm text-muted-foreground">hadir</div>
                    </div>
                  </div>
                </Card>
              </Link>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
