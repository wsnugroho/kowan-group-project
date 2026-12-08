/** Semua waktu event ditampilkan & diinput dalam WIB. */
export const TIME_ZONE = "Asia/Jakarta";
const WIB_OFFSET = "+07:00";

/** "2026-12-12T09:00" (input datetime-local, WIB) -> Date */
export function parseLocalDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00${WIB_OFFSET}`);
  if (Number.isNaN(d.getTime())) return null;
  // Tanggal yang tidak ada (30 Februari) digeser diam-diam oleh Date, jadi ditolak di sini.
  return toLocalDateTimeInput(d) === value ? d : null;
}

/** Date -> "2026-12-12T09:00" (WIB) untuk value input datetime-local */
export function toLocalDateTimeInput(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function formatDateTime(date: Date) {
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: TIME_ZONE,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date) + " WIB"
  );
}

export function formatShortDate(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Pendaftaran ditutup 6 jam setelah event mulai. */
export function isRegistrationOver(startsAt: Date, now = new Date()) {
  return startsAt.getTime() < now.getTime() - 6 * 3600_000;
}

/** "10.11" (WIB) */
export function formatClock(date: Date) {
  return new Intl.DateTimeFormat("id-ID", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(date);
}

/** "Dibuka dalam 2 hari" */
export function formatOpensIn(opensAt: Date, now = new Date()) {
  const min = Math.max(1, Math.ceil((opensAt.getTime() - now.getTime()) / 60_000));
  if (min < 60) return `Dibuka dalam ${min} menit`;
  const h = Math.round(min / 60);
  if (h < 24) return `Dibuka dalam ${h} jam`;
  return `Dibuka dalam ${Math.round(h / 24)} hari`;
}

/** "3 menit 40 detik" / "2 jam 5 menit" */
export function formatDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} jam ${m} menit`;
  if (m > 0) return `${m} menit ${s % 60} detik`;
  return `${s} detik`;
}

/** "Dibuka 10.00 WIB" kalau hari ini, selain itu dengan tanggal. */
export function formatOpenedAt(opensAt: Date, now = new Date()) {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(d);
  return day(opensAt) === day(now) ? `${formatClock(opensAt)} WIB` : formatShortDateTime(opensAt);
}

/** "Sab, 12 Des · 10.00 WIB" */
export function formatShortDateTime(date: Date) {
  const d = new Intl.DateTimeFormat("id-ID", { timeZone: TIME_ZONE, weekday: "short", day: "numeric", month: "short" }).format(date);
  return `${d} · ${formatClock(date)} WIB`;
}
