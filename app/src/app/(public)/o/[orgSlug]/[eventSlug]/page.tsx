import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { CalendarClockIcon, ClipboardListIcon, TicketIcon, UsersIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { db, schema } from "@/db";
import { eventPhase } from "@/lib/phase";
import { getPublicEvent } from "@/lib/queries";
import { posterUrl } from "@/lib/s3";
import { getSession, getTenant } from "@/lib/tenant";
import { formatDateTime } from "@/lib/time";
import { Countdown, JoinQueueButton } from "./join-controls";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/o/[orgSlug]/[eventSlug]">): Promise<Metadata> {
  const { orgSlug, eventSlug } = await params;
  const data = await getPublicEvent(orgSlug, eventSlug);
  return { title: data ? `${data.event.title} · ${data.org.name}` : "Event tidak ditemukan" };
}

async function myQueueState(eventId: string, userId: string) {
  const [[ticket], [entry]] = await Promise.all([
    db
      .select({ code: schema.registration.code })
      .from(schema.registration)
      .where(and(eq(schema.registration.eventId, eventId), eq(schema.registration.userId, userId)))
      .limit(1),
    db
      .select({ status: schema.queueEntry.status })
      .from(schema.queueEntry)
      .where(
        and(
          eq(schema.queueEntry.eventId, eventId),
          eq(schema.queueEntry.userId, userId),
          inArray(schema.queueEntry.status, ["waiting", "holding"]),
        ),
      )
      .orderBy(desc(schema.queueEntry.position))
      .limit(1),
  ]);
  return { ticket: ticket?.code ?? null, inQueue: Boolean(entry) };
}

export default async function PublicEventPage({ params }: PageProps<"/o/[orgSlug]/[eventSlug]">) {
  const { orgSlug, eventSlug } = await params;
  const data = await getPublicEvent(orgSlug, eventSlug);
  if (!data) notFound();
  const { event: ev, org, registered } = data;
  const path = `/o/${org.slug}/${ev.slug}`;
  const [poster, session] = await Promise.all([posterUrl(ev.posterKey), getSession()]);
  const mine = session ? await myQueueState(ev.id, session.user.id) : null;
  // Pemilik dan Staf tidak ikut antrean event organisasinya sendiri (dicek lagi di server action).
  const committee = session ? (await getTenant())?.org.id === org.id : false;
  const now = new Date();
  const phase = eventPhase(ev, registered, now);
  const remaining = Math.max(0, ev.quota - registered);
  const signInHref = `/sign-in?next=${encodeURIComponent(path)}`;

  const joinLabel = ev.queueEnabled ? "Masuk antrean" : "Ambil tiket";
  let action: React.ReactNode;
  if (mine?.ticket) {
    action = (
      <Alert variant="success">
        <TicketIcon />
        <AlertTitle>Kamu sudah punya tiket</AlertTitle>
        <AlertDescription>
          <ButtonLink href={`/t/${mine.ticket}`} className="mt-2">Buka tiket</ButtonLink>
        </AlertDescription>
      </Alert>
    );
  } else if (committee) {
    action = (
      <Alert>
        <ClipboardListIcon />
        <AlertTitle>Kamu panitia event ini</AlertTitle>
        <AlertDescription>
          Panitia tidak ikut antrean di event organisasinya sendiri.
          <ButtonLink href={`/dashboard/events/${ev.id}`} variant="outline" className="mt-2">Buka pantauan</ButtonLink>
        </AlertDescription>
      </Alert>
    );
  } else if (mine?.inQueue && (phase === "open" || phase === "paused")) {
    action = <ButtonLink size="lg" className="h-14 w-full text-lg" href={`${path}/antrean`}>Lanjut ke antrean</ButtonLink>;
  } else if (phase === "sold_out") {
    action = (
      <Alert variant="warning">
        <UsersIcon />
        <AlertTitle>Tiket habis</AlertTitle>
        <AlertDescription>Semua {ev.quota} kursi sudah terisi. Antrean ditutup.</AlertDescription>
      </Alert>
    );
  } else if (phase === "closed") {
    action = (
      <Alert>
        <CalendarClockIcon />
        <AlertTitle>Pendaftaran ditutup</AlertTitle>
        <AlertDescription>Event ini sudah berlangsung.</AlertDescription>
      </Alert>
    );
  } else if (phase === "scheduled") {
    action = (
      <div className="grid gap-3">
        <Button size="lg" className="h-14 w-full text-lg" disabled>
          {joinLabel}
        </Button>
        {!session && (
          <p className="text-sm text-muted-foreground">
            <Link href={signInHref} className="font-bold text-foreground underline decoration-2 underline-offset-4">
              Masuk sekarang
            </Link>{" "}
            supaya siap saat jam buka.
          </p>
        )}
      </div>
    );
  } else if (!session) {
    action = <ButtonLink size="lg" className="h-14 w-full text-lg" href={signInHref}>{joinLabel}</ButtonLink>;
  } else {
    action = <JoinQueueButton eventId={ev.id} label={joinLabel} />;
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px] lg:gap-x-10">
      <header className="grid gap-5 lg:col-start-1">
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt={`Poster ${ev.title}`} className="aspect-video w-full rounded-xl border-2 object-cover shadow-brutal" />
        ) : (
          <PosterFallback org={org.name} title={ev.title} />
        )}
        <div className="grid gap-3">
          <Link href={`/o/${org.slug}`} className="w-fit font-bold underline decoration-2 underline-offset-4 hover:text-primary">
            {org.name}
          </Link>
          <h1 className="text-5xl text-balance sm:text-6xl">{ev.title}</h1>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="font-bold">Kapan</dt>
            <dd>{formatDateTime(ev.startsAt)}</dd>
            <dt className="font-bold">Di mana</dt>
            <dd>{ev.location}</dd>
            <dt className="font-bold">Kuota</dt>
            <dd>{ev.quota.toLocaleString("id-ID")} kursi · gratis</dd>
          </dl>
        </div>
      </header>

      <Card className="shadow-brutal-lg lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {phase === "scheduled" ? (
          <CardHeader className="gap-3">
            <div className="grid gap-3 rounded-xl bg-foreground p-4 text-background">
              <span className="text-sm font-bold tracking-widest text-ticket uppercase">Pendaftaran dibuka dalam</span>
              <Countdown opensAt={ev.opensAt.toISOString()} serverNow={now.toISOString()} />
              <span className="text-sm">{formatDateTime(ev.opensAt)}</span>
            </div>
          </CardHeader>
        ) : (
          <CardHeader>
            <CardTitle className="text-4xl">
              {phase === "open" ? "Antrean dibuka" : phase === "paused" ? "Antrean dijeda" : "Pendaftaran"}
            </CardTitle>
          </CardHeader>
        )}
        <CardContent className="grid gap-5">
          <div className="flex items-center gap-3 rounded-lg border-2 bg-background px-3 py-2.5">
            <span className="font-heading text-5xl leading-none font-black text-primary tabular-nums">{remaining}</span>
            <div className="grid flex-1 gap-1.5">
              <span className="text-sm font-bold">kursi tersisa dari {ev.quota}</span>
              <Progress value={Math.min(100, (registered / ev.quota) * 100)} />
            </div>
          </div>
          {action}
        </CardContent>
      </Card>

      {ev.description && (
        <section className="grid gap-2 lg:col-start-1">
          <h2 className="text-4xl">Tentang acara</h2>
          <div className="text-lg leading-relaxed whitespace-pre-line">{ev.description}</div>
        </section>
      )}
    </div>
  );
}

/** Kalau panitia belum upload poster: poster tipografi dari judul event. */
function PosterFallback({ org, title }: { org: string; title: string }) {
  return (
    <div className="relative grid aspect-video w-full content-end overflow-hidden rounded-xl border-2 bg-primary p-6 text-primary-foreground shadow-brutal">
      <div aria-hidden className="absolute -top-16 -right-16 size-64 rounded-full border-2 border-foreground bg-ticket" />
      <span className="relative text-sm font-bold tracking-widest text-ticket uppercase">{org}</span>
      <span className="relative font-heading text-6xl leading-[0.88] font-black uppercase sm:text-7xl">{title}</span>
    </div>
  );
}
