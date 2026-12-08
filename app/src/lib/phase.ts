import { isRegistrationOver } from "@/lib/time";

export type EventPhase = "draft" | "scheduled" | "open" | "paused" | "sold_out" | "closed";

type PhaseInput = {
  status: "draft" | "published";
  opensAt: Date;
  startsAt: Date;
  queuePaused: boolean;
  quota: number;
};

/** Fase pendaftaran sebuah event, dipakai di dashboard dan halaman publik. */
export function eventPhase(ev: PhaseInput, registered: number, now = new Date()): EventPhase {
  if (ev.status === "draft") return "draft";
  if (registered >= ev.quota) return "sold_out";
  if (isRegistrationOver(ev.startsAt, now)) return "closed";
  if (now < ev.opensAt) return "scheduled";
  if (ev.queuePaused) return "paused";
  return "open";
}

export const PHASE_LABEL: Record<EventPhase, string> = {
  draft: "Draf",
  scheduled: "Belum dibuka",
  open: "Antrean berjalan",
  paused: "Dijeda",
  sold_out: "Tiket habis",
  closed: "Selesai",
};

/** Label fase; event tanpa antrean virtual cukup disebut "Pendaftaran dibuka". */
export function phaseLabel(phase: EventPhase, queueEnabled: boolean) {
  return phase === "open" && !queueEnabled ? "Pendaftaran dibuka" : PHASE_LABEL[phase];
}
