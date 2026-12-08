"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CircleXIcon, ClockIcon, PauseIcon, TicketCheckIcon } from "lucide-react";
import { joinQueueAction, leaveQueueAction } from "@/actions/queue";
import { ButtonLink } from "@/components/app/button-link";
import { FormAlert, SubmitButton } from "@/components/app/common";
import { TextField } from "@/components/app/text-field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/form";
import type { QueueSnapshot } from "@/lib/queue";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useServerClock } from "../join-controls";

type Props = {
  eventId: string;
  title: string;
  orgPath: string;
  user: { name: string; email: string };
  initial: QueueSnapshot;
  claim: (state: FormState, formData: FormData) => Promise<FormState>;
};

const POLL_MS: Partial<Record<QueueSnapshot["state"], number>> = {
  waiting: 3000,
  holding: 10_000,
  expired: 10_000,
  left: 10_000,
};

export function QueueRoom({ eventId, title, orgPath, user, initial, claim }: Props) {
  const router = useRouter();
  const [snap, setSnap] = useState(initial);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const res = await fetch(`/api/queue/${eventId}`, { cache: "no-store" });
      if (res.ok) {
        setSnap(await res.json());
        setFetchedAt(Date.now());
      }
    } finally {
      busy.current = false;
    }
  }, [eventId]);

  useEffect(() => {
    const ms = POLL_MS[snap.state];
    if (!ms) return;
    const t = setInterval(refresh, ms);
    return () => clearInterval(t);
  }, [snap.state, refresh]);

  useEffect(() => {
    if (snap.state === "done") router.replace(`/tiket?baru=${snap.code}`);
  }, [snap, router]);

  return (
    <div className="mx-auto grid w-full max-w-md gap-4">
      {snap.state === "waiting" && <Waiting snap={snap} title={title} eventId={eventId} fetchedAt={fetchedAt} onLeft={refresh} />}
      {snap.state === "holding" && <Holding snap={snap} title={title} eventId={eventId} user={user} claim={claim} onExpire={refresh} />}
      {snap.state === "expired" && (
        <Outcome
          tone="warning"
          icon={<ClockIcon />}
          title="Waktu habis"
          text="Lima menitnya lewat, kursimu sudah pindah ke orang berikutnya."
          note={`Masih ada ${snap.remaining} kursi. Peluangmu belum habis.`}
          action={<RejoinButton eventId={eventId} />}
          eventTitle={title}
        />
      )}
      {snap.state === "left" && (
        <Outcome
          icon={<CircleXIcon />}
          title="Kamu keluar dari antrean"
          text="Kursimu sudah diberikan ke orang berikutnya."
          note={`Masih ada ${snap.remaining} kursi.`}
          action={<RejoinButton eventId={eventId} />}
          eventTitle={title}
        />
      )}
      {(snap.state === "sold_out" || snap.state === "closed") && (
        <Outcome
          tone="destructive"
          icon={<CircleXIcon />}
          title={snap.state === "sold_out" ? "Tiket habis" : "Pendaftaran ditutup"}
          text={snap.state === "sold_out" ? `Semua ${snap.quota} kursi sudah terisi. Antrean ditutup.` : "Event ini sudah berlangsung."}
          note="Terima kasih sudah ikut antre. Sampai jumpa di event berikutnya!"
          action={<ButtonLink size="lg" variant="outline" className="w-full" href={orgPath}>Lihat event lain</ButtonLink>}
          eventTitle={title}
        />
      )}
      {snap.state === "done" && (
        <Outcome icon={<TicketCheckIcon />} title="Tiketmu sudah jadi" text="Membuka tiket…" eventTitle={title} />
      )}
    </div>
  );
}

function Waiting({
  snap,
  title,
  eventId,
  fetchedAt,
  onLeft,
}: {
  snap: Extract<QueueSnapshot, { state: "waiting" }>;
  title: string;
  eventId: string;
  fetchedAt: number;
  onLeft: () => void;
}) {
  const [ago, setAgo] = useState(0);
  const [leaving, startLeave] = useTransition();
  useEffect(() => {
    const t = setInterval(() => setAgo(Math.floor((Date.now() - fetchedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [fetchedAt]);

  return (
    <>
      <div className="flex items-center justify-between rounded-xl bg-foreground px-4 py-3 text-background">
        <span className="font-heading text-2xl font-black">Ruang tunggu</span>
        <span className="flex items-center gap-1.5 text-sm font-bold">
          <span className={cn("size-2 rounded-full", snap.paused ? "bg-warning-soft" : "bg-success-soft")} />
          {ago <= 1 ? "Baru saja diperbarui" : `Diperbarui ${ago} detik lalu`}
        </span>
      </div>
      <span className="font-bold text-muted-foreground">{title}</span>

      {snap.paused && (
        <Card className="flex-row items-center gap-3 bg-warning-soft p-4 shadow-none">
          <PauseIcon className="size-6 shrink-0" />
          <div>
            <div className="font-bold">Antrean dijeda</div>
            <div className="text-sm">Panitia menjeda antrean sebentar. Posisimu tetap #{snap.position}. Antrean lanjut otomatis.</div>
          </div>
        </Card>
      )}

      <Card className="gap-4 p-5 shadow-brutal-lg">
        <div>
          <div className="text-sm font-bold tracking-widest text-muted-foreground uppercase">Posisimu</div>
          <div className="font-heading text-[7.5rem] leading-[0.85] font-black text-primary tabular-nums">#{snap.position}</div>
        </div>
        <Progress value={snap.progress} aria-label="Progres antrean" />
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border-2 px-3 py-2">
            <div className="font-heading text-4xl leading-none font-black tabular-nums">{snap.ahead.toLocaleString("id-ID")}</div>
            <div className="text-sm text-muted-foreground">orang di depanmu</div>
          </div>
          <div className="rounded-lg border-2 px-3 py-2">
            <div className="font-heading text-4xl leading-none font-black tabular-nums">
              {snap.etaMin === null ? "–" : `±${snap.etaMin} mnt`}
            </div>
            <div className="text-sm text-muted-foreground">perkiraan giliran</div>
          </div>
        </div>
      </Card>

      <Card className="flex-row items-center gap-3 px-4 py-3 shadow-none">
        <span className="font-heading text-4xl leading-none font-black text-success tabular-nums">{snap.remaining}</span>
        <span className="text-sm">
          <b>kursi tersisa</b> dari {snap.quota}
        </span>
      </Card>

      <p className="rounded-lg border-2 border-dashed px-4 py-3 text-sm text-muted-foreground">
        Boleh tutup halaman ini. Posisimu tetap aman di akun.
      </p>

      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="link" className="justify-self-center text-muted-foreground" />}>
          Keluar dari antrean
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Keluar dari antrean?</AlertDialogTitle>
            <AlertDialogDescription>Nomor #{snap.position} akan hangus. Jika antre lagi, kamu mulai dari belakang.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Tetap antre</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={leaving}
              onClick={() =>
                startLeave(async () => {
                  await leaveQueueAction(eventId);
                  onLeft();
                })
              }
            >
              {leaving && <Spinner data-icon="inline-start" />}
              Keluar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Holding({
  snap,
  title,
  eventId,
  user,
  claim,
  onExpire,
}: {
  snap: Extract<QueueSnapshot, { state: "holding" }>;
  title: string;
  eventId: string;
  user: { name: string; email: string };
  claim: Props["claim"];
  onExpire: () => void;
}) {
  const now = useServerClock(snap.serverNow);
  const left = Math.max(0, new Date(snap.holdExpiresAt).getTime() - now);
  const [state, formAction] = useActionState(claim, {});
  const [releasing, startRelease] = useTransition();
  const expired = left === 0;

  useEffect(() => {
    if (expired) onExpire();
  }, [expired, onExpire]);

  const s = Math.ceil(left / 1000);
  const mmss = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <>
      <Card className="gap-1.5 bg-ticket p-5 shadow-brutal-lg">
        <span className="font-bold">{title}</span>
        <h1 className="text-7xl">Giliranmu!</h1>
        <div className="mt-1 flex items-center gap-3">
          <span className="rounded-lg bg-foreground px-2.5 py-0.5 font-mono text-4xl font-bold text-ticket tabular-nums" role="timer">
            {mmss}
          </span>
          <span className="text-sm font-bold">Kursimu aman sampai {formatClock(new Date(snap.holdExpiresAt))} WIB.</span>
        </div>
      </Card>

      <Card className="p-5">
        <form action={formAction}>
          <FieldGroup>
            <h2 className="text-3xl">Cek datamu</h2>
            <FormAlert error={state.error} />
            <Field>
              <FieldLabel htmlFor="ticket-name">Nama di tiket</FieldLabel>
              <Input id="ticket-name" value={user.name} readOnly className="bg-muted" />
            </Field>
            <Field>
              <FieldLabel htmlFor="ticket-email">Email</FieldLabel>
              <Input id="ticket-email" value={user.email} readOnly className="bg-muted" />
            </Field>
            <TextField
              name="phone"
              label={<>Nomor HP <span className="font-normal text-muted-foreground">(opsional)</span></>}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0812 3456 7890"
              defaultValue={state.values?.phone}
              error={state.fieldErrors?.phone}
            />
            <SubmitButton size="lg" className="h-14 text-lg" pendingText="Mengambil tiket…" disabled={expired}>
              Ambil tiket
            </SubmitButton>
          </FieldGroup>
        </form>
      </Card>

      <div className="grid justify-items-center gap-3 text-center">
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="outline" disabled={releasing} />}>
            {releasing && <Spinner data-icon="inline-start" />}
            Lepas kursi
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Lepas kursi ini?</AlertDialogTitle>
              <AlertDialogDescription>Kursimu langsung pindah ke orang berikutnya di antrean.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Tetap ambil</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() =>
                  startRelease(async () => {
                    await leaveQueueAction(eventId);
                    onExpire();
                  })
                }
              >
                Lepas kursi
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <span className="text-sm text-muted-foreground">Tidak jadi datang? Berikan kursimu ke orang berikutnya.</span>
      </div>
    </>
  );
}

function RejoinButton({ eventId }: { eventId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      className="w-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await joinQueueAction(eventId);
          if (res?.error) toast.error(res.error);
        })
      }
    >
      {pending && <Spinner data-icon="inline-start" />}
      Antre lagi
    </Button>
  );
}

function Outcome({
  tone,
  icon,
  title,
  text,
  note,
  action,
  eventTitle,
}: {
  tone?: "warning" | "destructive";
  icon: React.ReactNode;
  title: string;
  text: string;
  note?: string;
  action?: React.ReactNode;
  eventTitle: string;
}) {
  return (
    <Card
      className={cn(
        "items-start gap-4 p-6 shadow-brutal-lg [&>svg]:size-14",
        tone === "warning" && "bg-warning-soft",
        tone === "destructive" && "bg-destructive text-white",
      )}
    >
      <span className="text-sm font-bold">{eventTitle}</span>
      <span className="[&>svg]:size-14">{icon}</span>
      <h1 className="text-6xl">{title}</h1>
      <p className="text-lg">{text}</p>
      {action}
      {note && <span className="text-sm font-bold">{note}</span>}
    </Card>
  );
}
