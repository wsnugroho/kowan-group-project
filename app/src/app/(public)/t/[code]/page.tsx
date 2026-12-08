import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/app/button-link";
import { Card } from "@/components/ui/card";
import { getTicket } from "@/lib/queries";
import { storageEnabled } from "@/lib/s3";
import { CODE_PATTERN, ticketDataUrl, ticketImageUrl } from "@/lib/ticket";
import { formatClock, formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { TicketQr } from "./ticket-qr";

export const metadata: Metadata = { title: "Tiket", robots: { index: false } };

export default async function TicketPage({ params }: PageProps<"/t/[code]">) {
  const { code } = await params;
  if (!CODE_PATTERN.test(code)) notFound();
  const ticket = await getTicket(code);
  if (!ticket) notFound();
  const { registration: reg, event: ev, org } = ticket;
  const qr = storageEnabled() ? await ticketImageUrl(reg.code) : await ticketDataUrl(reg.code);
  const checkedIn = Boolean(reg.checkedInAt);

  return (
    <div className="mx-auto grid max-w-md gap-5">
      <div className="flex items-center justify-between">
        <span className="font-bold text-muted-foreground">Tiket masuk</span>
        <ButtonLink variant="link" href="/tiket" className="px-0">Semua tiket</ButtonLink>
      </div>

      <Card className="relative gap-0 overflow-visible py-0 shadow-brutal-lg">
        <div className="grid gap-1 rounded-t-[10px] border-b-2 bg-ticket px-5 py-4">
          <Link href={`/o/${org.slug}`} className="w-fit text-sm font-bold hover:underline">
            {org.name}
          </Link>
          <h1 className="text-5xl text-balance">{ev.title}</h1>
          <p className="mt-1 text-sm">
            {formatDateTime(ev.startsAt)}
            <br />
            {ev.location}
          </p>
        </div>

        {/* Nomor HP sengaja tidak ditampilkan: halaman tiket bisa dibuka siapa pun yang punya link-nya. */}
        <div className="px-5 py-3">
          <div className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Peserta</div>
          <div className="truncate font-bold">{reg.name}</div>
        </div>

        {/* Garis sobek dengan dua lekukan di tepi */}
        <div className="relative mx-4 border-t-2 border-dashed" aria-hidden>
          <span className="absolute -top-[15px] -left-[31px] size-7 rounded-full border-2 bg-background [clip-path:inset(0_0_0_50%)]" />
          <span className="absolute -top-[15px] -right-[31px] size-7 rounded-full border-2 bg-background [clip-path:inset(0_50%_0_0)]" />
        </div>

        <div className="relative grid justify-items-center gap-3 px-5 py-6">
          <div className={cn(checkedIn && "opacity-30")}>
            <TicketQr code={reg.code} initialUrl={qr} />
          </div>
          <span className="font-mono text-2xl font-bold tracking-[0.1em]">{reg.code}</span>
          {checkedIn && (
            <div
              aria-hidden
              className="stamp absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-2xl border-[7px] border-success bg-card/85 px-4 pb-1 text-center text-success"
            >
              <div className="font-heading text-8xl leading-none font-black">HADIR</div>
              <div className="font-mono text-sm font-bold">{formatClock(reg.checkedInAt!)} WIB</div>
            </div>
          )}
        </div>
      </Card>

      <div className={cn("rounded-lg border-2 px-4 py-3", checkedIn ? "bg-success-soft" : "bg-card")}>
        {checkedIn
          ? `Check-in ${formatClock(reg.checkedInAt!)} WIB. Selamat menikmati acaranya!`
          : "Tunjukkan QR ini ke panitia di pintu masuk."}
      </div>
    </div>
  );
}
