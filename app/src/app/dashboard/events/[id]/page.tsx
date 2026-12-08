import type { Metadata } from "next";
import { DownloadIcon, ExternalLinkIcon, PencilIcon, ScanLineIcon, SearchIcon, UsersIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { PhaseBadge } from "@/components/app/event-status-badge";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { eventPhase } from "@/lib/phase";
import { listRegistrations } from "@/lib/queries";
import { type ActivityItem, advanceQueue, queueActivity, queueStats } from "@/lib/queue";
import { cleanSearch } from "@/lib/input";
import { canManage, requireEventInOrg, requireTenant } from "@/lib/tenant";
import { formatClock, formatDateTime, formatDuration, formatOpenedAt, formatShortDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { AutoRefresh, PauseQueueButton } from "./monitor-controls";

export const metadata: Metadata = { title: "Pantauan antrean" };
export const dynamic = "force-dynamic";

function Stat({ label, value, note, className }: { label: string; value: React.ReactNode; note?: string; className?: string }) {
  return (
    <Card className={cn("gap-1 p-5 shadow-none", className)}>
      <span className="font-bold opacity-80">{label}</span>
      <span className="font-heading text-6xl leading-none font-black tabular-nums">{value}</span>
      {note && <span className="text-sm opacity-80">{note}</span>}
    </Card>
  );
}

function activityText(a: ActivityItem) {
  switch (a.kind) {
    case "ticket":
      return `${a.name} mendapat tiket`;
    case "turn":
      return `#${a.position} mendapat giliran`;
    case "expired":
      return "1 kursi dilepas karena waktu habis";
    case "left":
      return "1 peserta melepas kursi";
  }
}

export default async function EventMonitorPage({ params, searchParams }: PageProps<"/dashboard/events/[id]">) {
  const { id } = await params;
  const { q } = await searchParams;
  const query = cleanSearch(q);
  const tenant = await requireTenant();
  const ev = await requireEventInOrg(id, tenant.org.id);
  const manager = canManage(tenant.role);
  const now = new Date();
  await advanceQueue(ev.id, now);
  const [stats, activity, rows] = await Promise.all([
    queueStats(ev.id),
    queueActivity(ev.id),
    listRegistrations(ev.id, query, !manager),
  ]);
  const phase = eventPhase(ev, stats.registered, now);
  const live = phase === "open" || phase === "paused" || phase === "scheduled";
  const free = Math.max(0, ev.quota - stats.registered - stats.holding);
  const pct = (n: number) => `${Math.min(100, (n / ev.quota) * 100)}%`;

  const pace = ev.queueEnabled ? `${ev.releaseRate} orang/menit` : "tanpa antrean";
  const queueLine =
    phase === "draft"
      ? "Belum dipublikasikan"
      : phase === "scheduled"
        ? `Pendaftaran dibuka ${formatShortDateTime(ev.opensAt)}`
        : phase === "open" || phase === "paused"
          ? `Dibuka ${formatOpenedAt(ev.opensAt, now)} · berjalan ${formatDuration(now.getTime() - ev.opensAt.getTime())} · ${pace}`
          : `Dibuka ${formatShortDateTime(ev.opensAt)} · ${pace}`;

  return (
    <div className="grid gap-6">
      {live && <AutoRefresh />}
      <PageHeader
        title={ev.title}
        crumbs={[{ label: "Event", href: "/dashboard" }, { label: ev.title }]}
        badge={<PhaseBadge phase={phase} queueEnabled={ev.queueEnabled} />}
        description={
          <span className="grid gap-0.5">
            <span className="font-bold text-foreground">{queueLine}</span>
            <span>
              Acara {formatDateTime(ev.startsAt)} · {ev.location}
            </span>
          </span>
        }
        actions={
          <>
            {manager && (phase === "open" || phase === "paused") && <PauseQueueButton eventId={ev.id} paused={ev.queuePaused} />}
            <ButtonLink size="lg" href={`/dashboard/events/${ev.id}/check-in`}>
              <ScanLineIcon data-icon="inline-start" /> Check-in
            </ButtonLink>
            {manager && (
              <ButtonLink size="lg" variant="outline" href={`/dashboard/events/${ev.id}/edit`}>
                <PencilIcon data-icon="inline-start" /> Edit
              </ButtonLink>
            )}
            {ev.status === "published" && (
              <ButtonLink size="lg" variant="outline" href={`/o/${tenant.org.slug}/${ev.slug}`} target="_blank">
                <ExternalLinkIcon data-icon="inline-start" /> Halaman publik
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Mengantre" value={stats.waiting.toLocaleString("id-ID")} />
        <Stat label="Memegang kursi" value={stats.holding} note="maks. 5 menit" className="bg-ticket" />
        <Stat
          label="Terdaftar"
          value={stats.registered}
          note={`dari ${ev.quota} kursi · ${stats.checkedIn} hadir`}
          className="bg-success text-white"
        />
        <Stat label="Waktu habis" value={stats.expired} note="kursi kembali ke antrean" />
      </div>

      <Card className="gap-3 p-5 shadow-none">
        <div className="flex flex-wrap justify-between gap-2 font-bold">
          <span>Kuota {ev.quota} kursi</span>
          <span className="tabular-nums">
            {stats.registered} tiket · {stats.holding} dipegang · {free} sisa
          </span>
        </div>
        <div className="flex h-5 overflow-hidden rounded-full border-2 bg-background" aria-hidden>
          <div className="h-full bg-success" style={{ width: pct(stats.registered) }} />
          <div className="h-full border-l-2 bg-ticket first:border-l-0" style={{ width: pct(stats.holding) }} />
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm border-2 bg-success" /> Sudah jadi tiket
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm border-2 bg-ticket" /> Sedang dipegang
          </span>
          {free === 0 && stats.waiting > 0 && stats.registered < ev.quota && (
            <span className="font-bold">Antrean menunggu: semua kursi sedang terisi atau dipegang.</span>
          )}
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
        <Card className="gap-0 py-0">
          <div className="flex flex-wrap items-center gap-3 border-b-2 p-4">
            <h2 className="text-4xl">Peserta</h2>
            <form className="ml-auto w-full sm:w-64" action="">
              <InputGroup>
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  name="q"
                  defaultValue={query}
                  placeholder={manager ? "Cari nama, email, HP, atau kode" : "Cari nama atau kode"}
                  aria-label="Cari peserta"
                />
              </InputGroup>
            </form>
            {manager && (
              <a className={buttonVariants({ variant: "outline", size: "lg" })} href={`/api/events/${ev.id}/export`} download>
                <DownloadIcon data-icon="inline-start" /> Ekspor CSV
              </a>
            )}
          </div>
          {rows.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">{query ? <SearchIcon /> : <UsersIcon />}</EmptyMedia>
                <EmptyTitle>{query ? "Tidak ada yang cocok" : "Belum ada peserta"}</EmptyTitle>
                <EmptyDescription>
                  {query ? `Tidak ada peserta yang cocok dengan "${query}".` : "Peserta muncul di sini begitu tiketnya terbit."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Nama</TableHead>
                  {manager && <TableHead className="hidden md:table-cell">Email</TableHead>}
                  {manager && <TableHead className="hidden xl:table-cell">Nomor HP</TableHead>}
                  <TableHead>Kode</TableHead>
                  <TableHead className="hidden sm:table-cell">Terdaftar</TableHead>
                  <TableHead className="pr-5 text-right">Kehadiran</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="pl-5 font-bold">{r.name}</TableCell>
                    {manager && <TableCell className="hidden text-muted-foreground md:table-cell">{r.email}</TableCell>}
                    {manager && <TableCell className="hidden text-muted-foreground xl:table-cell">{r.phone ?? "–"}</TableCell>}
                    <TableCell className="font-mono text-[13px] font-bold tracking-wider">{r.code}</TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">{formatClock(r.createdAt)}</TableCell>
                    <TableCell className="pr-5 text-right">
                      {r.checkedInAt ? (
                        <Badge variant="success">Hadir {formatClock(r.checkedInAt)}</Badge>
                      ) : (
                        <Badge variant="outline">Belum</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {rows.length > 0 && (
            <div className="border-t-2 px-5 py-3 text-sm text-muted-foreground">
              {query ? `${rows.length} peserta cocok dengan "${query}"` : `${rows.length} peserta terdaftar`}
            </div>
          )}
        </Card>

        <Card className="gap-0 py-0">
          <h2 className="border-b-2 p-4 text-3xl">Aktivitas terbaru</h2>
          {activity.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Belum ada aktivitas.</p>
          ) : (
            <ul>
              {activity.map((a, i) => (
                <li key={i} className="flex gap-3 border-b px-4 py-2.5 text-sm last:border-b-0">
                  <span className="font-mono text-xs leading-5 font-bold text-muted-foreground">{formatClock(a.at)}</span>
                  <span>{activityText(a)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
