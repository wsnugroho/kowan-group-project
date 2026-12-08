import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { getPublicOrg } from "@/lib/queries";
import { posterUrl } from "@/lib/s3";
import { eventPhase } from "@/lib/phase";
import { formatShortDate, formatShortDateTime } from "@/lib/time";

export async function generateMetadata({ params }: PageProps<"/o/[orgSlug]">): Promise<Metadata> {
  const data = await getPublicOrg((await params).orgSlug);
  return { title: data?.org.name ?? "Organisasi" };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export default async function OrgPublicPage({ params }: PageProps<"/o/[orgSlug]">) {
  const { orgSlug } = await params;
  const data = await getPublicOrg(orgSlug);
  if (!data) notFound();
  const posters = await Promise.all(data.events.map((e) => posterUrl(e.posterKey)));

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end gap-5 rounded-xl border-2 bg-foreground p-6 text-background sm:p-8">
        <span className="grid size-20 place-items-center rounded-xl border-2 border-background bg-ticket font-heading text-4xl font-black text-foreground">
          {initials(data.org.name)}
        </span>
        <div className="grid gap-1">
          <span className="text-sm font-bold tracking-widest text-ticket uppercase">Papan event</span>
          <h1 className="text-5xl sm:text-7xl">{data.org.name}</h1>
        </div>
      </div>

      <h2 className="text-4xl">Event</h2>
      {data.events.length === 0 ? (
        <Empty className="border-2 border-dashed bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarIcon />
            </EmptyMedia>
            <EmptyTitle>Event berikutnya segera hadir</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2">
          {data.events.map((e, i) => {
            const left = Math.max(0, e.quota - e.registered);
            const phase = eventPhase(e, e.registered);
            return (
              <li key={e.id}>
                <Link href={`/o/${data.org.slug}/${e.slug}`} className="group block h-full rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  <Card className="h-full gap-0 py-0 transition-transform group-hover:-translate-px group-hover:shadow-brutal-lg">
                    <div className="aspect-video border-b-2 bg-primary">
                      {posters[i] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={posters[i]!} alt="" className="size-full object-cover" />
                      ) : (
                        <div className="grid size-full content-end p-4 font-heading text-5xl leading-[0.88] font-black text-primary-foreground uppercase">
                          {e.title}
                        </div>
                      )}
                    </div>
                    <div className="grid gap-1.5 p-4">
                      <span className="text-sm text-muted-foreground">{formatShortDate(e.startsAt)}</span>
                      <h3 className="text-3xl">{e.title}</h3>
                      <span className="text-sm">{e.location}</span>
                      {phase === "scheduled" ? (
                        <Badge variant="secondary" className="mt-1 bg-ticket">Dibuka {formatShortDateTime(e.opensAt)}</Badge>
                      ) : phase === "open" ? (
                        <Badge variant="success" className="mt-1">{e.queueEnabled ? "Antrean berjalan" : "Pendaftaran dibuka"} · sisa {left} kursi</Badge>
                      ) : phase === "paused" ? (
                        <Badge variant="warning" className="mt-1">Antrean dijeda · sisa {left} kursi</Badge>
                      ) : phase === "sold_out" ? (
                        <Badge variant="ink" className="mt-1">Tiket habis</Badge>
                      ) : (
                        <Badge variant="outline" className="mt-1">Selesai</Badge>
                      )}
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
