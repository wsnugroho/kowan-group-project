import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { PartyPopperIcon, TicketIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { db, schema } from "@/db";
import { getSession } from "@/lib/tenant";
import { formatShortDate, isRegistrationOver } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tiket saya" };

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function MyTicketsPage({ searchParams }: PageProps<"/tiket">) {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/tiket");
  const { baru } = await searchParams;

  const rows = await db
    .select({
      code: schema.registration.code,
      checkedInAt: schema.registration.checkedInAt,
      title: schema.event.title,
      startsAt: schema.event.startsAt,
      orgName: schema.organization.name,
    })
    .from(schema.registration)
    .innerJoin(schema.event, eq(schema.registration.eventId, schema.event.id))
    .innerJoin(schema.organization, eq(schema.event.orgId, schema.organization.id))
    .where(eq(schema.registration.userId, session.user.id))
    .orderBy(desc(schema.event.startsAt));

  const upcoming = rows.filter((r) => !isRegistrationOver(r.startsAt)).reverse();
  const past = rows.filter((r) => isRegistrationOver(r.startsAt));
  const fresh = typeof baru === "string" ? rows.find((r) => r.code === baru) : undefined;

  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-1 gap-4 md:max-w-none md:gap-6">
      <h1 className="text-6xl">Tiket saya</h1>
      {fresh && (
        <Alert variant="success">
          <PartyPopperIcon />
          <AlertTitle>
            Tiket {fresh.title} sudah jadi. Sampai jumpa {formatShortDate(fresh.startsAt)}!
          </AlertTitle>
        </Alert>
      )}

      {rows.length === 0 ? (
        <Empty className="border-2 border-dashed bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TicketIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada tiket</EmptyTitle>
            <EmptyDescription>Tiket dari event yang kamu menangkan muncul di sini.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <ButtonLink href="/">Ke beranda</ButtonLink>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="grid grid-cols-1 gap-3">
              <h2 className="font-sans text-sm font-bold tracking-widest text-muted-foreground uppercase">Akan datang</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
                {upcoming.map((r) => (
                  <Link key={r.code} href={`/t/${r.code}`} className="group block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    <Card className="h-full gap-0 overflow-hidden py-0 shadow-brutal-lg transition-transform group-hover:-translate-px">
                      <div className="grid flex-1 content-start gap-0.5 border-b-2 bg-ticket px-4 py-3">
                        <span className="text-sm font-bold">{r.orgName}</span>
                        <span className="font-heading text-3xl leading-[0.95] font-black">{r.title}</span>
                        <span className="mt-1 text-sm">{dateFmt.format(r.startsAt)} WIB</span>
                      </div>
                      <div className="flex items-center justify-between px-4 py-2.5">
                        <span className="font-mono font-bold tracking-widest">{r.code}</span>
                        <span className="font-bold text-primary">Buka QR →</span>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {past.length > 0 && (
            <section className="grid grid-cols-1 gap-3">
              <h2 className="font-sans text-sm font-bold tracking-widest text-muted-foreground uppercase">Selesai</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
                {past.map((r) => (
                  <Link key={r.code} href={`/t/${r.code}`} className="group block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    <Card className="flex-row items-center justify-between gap-3 bg-muted px-4 py-3 shadow-none transition-transform group-hover:-translate-px group-hover:shadow-brutal">
                      <div className="min-w-0">
                        <div className="text-sm text-muted-foreground">{formatShortDate(r.startsAt)}</div>
                        <div className="truncate font-bold">{r.title}</div>
                      </div>
                      {r.checkedInAt ? <Badge variant="success">Hadir</Badge> : <Badge variant="outline">Tidak hadir</Badge>}
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
