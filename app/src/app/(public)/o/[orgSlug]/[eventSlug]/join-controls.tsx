"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { joinQueueAction } from "@/actions/queue";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** Selisih jam server dan perangkat, supaya hitung mundur tidak ikut jam HP yang salah. */
export function useServerClock(serverNow: string) {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 250);
    return () => clearInterval(t);
  }, [offset]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Hitung mundur sampai jam buka. Begitu nol, halaman dimuat ulang dan tombol aktif. */
export function Countdown({ opensAt, serverNow }: { opensAt: string; serverNow: string }) {
  const router = useRouter();
  const now = useServerClock(serverNow);
  const left = Math.max(0, new Date(opensAt).getTime() - now);
  const done = left === 0;

  useEffect(() => {
    if (done) router.refresh();
  }, [done, router]);

  const s = Math.floor(left / 1000);
  const days = Math.floor(s / 86400);
  const parts = [
    ...(days > 0 ? [{ v: String(days), u: "hari" }] : []),
    { v: pad(Math.floor((s % 86400) / 3600)), u: "jam" },
    { v: pad(Math.floor((s % 3600) / 60)), u: "menit" },
    { v: pad(s % 60), u: "detik" },
  ];
  return (
    <div className="flex gap-2" role="timer" aria-live="off">
      {parts.map((p) => (
        <div key={p.u} className="flex-1 rounded-lg bg-card py-1.5 text-center text-foreground">
          <div className="font-heading text-5xl leading-none font-black tabular-nums">{p.v}</div>
          <div className="text-xs font-bold">{p.u}</div>
        </div>
      ))}
    </div>
  );
}

export function JoinQueueButton({ eventId, label = "Masuk antrean" }: { eventId: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      className="h-14 w-full text-lg"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await joinQueueAction(eventId);
          if (res?.error) toast.error(res.error);
        })
      }
    >
      {pending && <Spinner data-icon="inline-start" />}
      {label}
    </Button>
  );
}
