"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CameraIcon, CameraOffIcon, CircleCheckIcon, CircleXIcon, KeyboardIcon, ScanLineIcon, TriangleAlertIcon, Undo2Icon } from "lucide-react";
import { type CheckInResult, checkInAction, undoCheckInAction } from "@/actions/registration";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

type Html5QrcodeT = import("html5-qrcode").Html5Qrcode;

const timeFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });

function feedback(ok: boolean) {
  try {
    navigator.vibrate?.(ok ? 80 : [60, 60, 60]);
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.12 : 0.3));
  } catch {}
}

export function CheckInScanner({ eventId, eventTitle }: { eventId: string; eventTitle: string }) {
  const router = useRouter();
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [history, setHistory] = useState<CheckInResult[]>([]);
  const [camera, setCamera] = useState<"off" | "starting" | "on" | "error">("off");
  const [cameraError, setCameraError] = useState("");
  const [manual, setManual] = useState("");
  const [pending, start] = useTransition();
  const scanner = useRef<Html5QrcodeT | null>(null);
  const busy = useRef(false);
  const last = useRef<{ text: string; at: number }>({ text: "", at: 0 });

  const submit = useCallback(
    (raw: string) => {
      if (busy.current) return;
      busy.current = true;
      start(async () => {
        try {
          const res = await checkInAction(eventId, raw);
          setResult(res);
          setHistory((h) => [res, ...h].slice(0, 10));
          feedback(res.status === "ok");
          if (res.status === "ok") router.refresh();
        } finally {
          busy.current = false;
        }
      });
    },
    [eventId, router],
  );

  const stopCamera = useCallback(async () => {
    const s = scanner.current;
    scanner.current = null;
    if (s) {
      try {
        if (s.isScanning) await s.stop();
        s.clear();
      } catch {}
    }
    setCamera("off");
  }, []);

  const startCamera = useCallback(async () => {
    setCamera("starting");
    setCameraError("");
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      const s = new Html5Qrcode("qr-reader", { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
      scanner.current = s;
      await s.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: (w, h) => { const size = Math.floor(Math.min(w, h) * 0.7); return { width: size, height: size }; } },
        (text) => {
          const now = Date.now();
          // QR yang sama dalam 3 detik diabaikan supaya tidak terkirim dobel.
          if (text === last.current.text && now - last.current.at < 3000) return;
          last.current = { text, at: now };
          submit(text);
        },
        () => {},
      );
      setCamera("on");
    } catch (e) {
      scanner.current = null;
      setCamera("error");
      const msg = e instanceof Error ? e.message : String(e);
      setCameraError(
        !window.isSecureContext || /secure|https/i.test(msg)
          ? "Kamera hanya bisa dipakai lewat HTTPS. Pakai input kode di bawah."
          : /permission|notallowed/i.test(msg)
            ? "Izin kamera ditolak. Izinkan kamera di pengaturan browser, lalu coba lagi."
            : "Kamera tidak ditemukan di perangkat ini. Pakai input kode di bawah.",
      );
    }
  }, [submit]);

  useEffect(() => () => void stopCamera(), [stopCamera]);

  const undo = (code: string) =>
    start(async () => {
      await undoCheckInAction(eventId, code);
      setResult(null);
      setHistory((h) => h.filter((x) => !("code" in x) || x.code !== code));
      router.refresh();
    });

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
      <div className="grid gap-3">
        <div className="relative aspect-square overflow-hidden rounded-xl border-2 bg-[#1e2420] shadow-brutal sm:aspect-video">
          <div id="qr-reader" className="size-full [&_video]:!size-full [&_video]:object-cover" />
          {camera !== "on" && (
            <Empty className="absolute inset-0 text-background">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {camera === "starting" ? <Spinner /> : <CameraIcon />}
                </EmptyMedia>
                <EmptyTitle>{camera === "error" ? "Kamera tidak bisa dipakai" : "Scan tiket peserta"}</EmptyTitle>
                <EmptyDescription className="text-background/80">
                  {camera === "error" ? cameraError : "Arahkan ke QR peserta."}
                </EmptyDescription>
              </EmptyHeader>
              {camera !== "starting" && (
                <EmptyContent>
                  <Button size="lg" variant="secondary" onClick={startCamera} className="border-background shadow-[3px_3px_0_0_var(--background)]">
                    <CameraIcon data-icon="inline-start" />
                    {camera === "error" ? "Coba lagi" : "Nyalakan kamera"}
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          )}
          {result && <ResultOverlay result={result} eventTitle={eventTitle} onClose={() => setResult(null)} onUndo={undo} />}
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) submit(manual);
            setManual("");
          }}
        >
          <InputGroup className="h-12">
            <InputGroupAddon>
              <KeyboardIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={manual}
              onChange={(e) => setManual(e.target.value.toUpperCase())}
              placeholder="Ketik kode tiket"
              aria-label="Kode tiket"
              className="font-mono text-base font-bold tracking-widest placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
              maxLength={64}
              autoCapitalize="characters"
              autoComplete="off"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton type="submit" variant="default" disabled={pending || !manual.trim()} className="h-9">
                {pending ? <Spinner /> : null} Check-in
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {camera === "on" && (
            <Button type="button" variant="outline" size="icon-lg" onClick={stopCamera} aria-label="Matikan kamera" className="shrink-0">
              <CameraOffIcon />
            </Button>
          )}
        </form>
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b-2 py-4">
          <CardTitle className="text-2xl">Baru di-scan</CardTitle>
        </CardHeader>
        {history.length === 0 ? (
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ScanLineIcon />
              </EmptyMedia>
              <EmptyDescription>Hasil scan di perangkat ini akan muncul di sini.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ItemGroup className="p-2">
            {history.map((h, i) => (
              <Item key={i} size="sm">
                <ItemMedia variant="icon">
                  <StatusIcon status={h.status} />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{h.status === "invalid" ? "Tiket tidak valid" : h.name}</ItemTitle>
                  <ItemDescription>
                    {h.status === "ok" && `Masuk ${timeFmt.format(new Date(h.at))}`}
                    {h.status === "already" && `Sudah masuk ${timeFmt.format(new Date(h.at))}`}
                    {h.status === "invalid" && (h.input || "Kode kosong")}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        )}
      </Card>
    </div>
  );
}

function StatusIcon({ status, className }: { status: CheckInResult["status"]; className?: string }) {
  if (status === "ok") return <CircleCheckIcon className={cn("text-success", className)} />;
  if (status === "already") return <TriangleAlertIcon className={cn("text-warning", className)} />;
  return <CircleXIcon className={cn("text-destructive", className)} />;
}

/** Hasil check-in. Sukses = cap HADIR (satu-satunya animasi di app). */
function ResultOverlay({
  result,
  eventTitle,
  onClose,
  onUndo,
}: {
  result: CheckInResult;
  eventTitle: string;
  onClose: () => void;
  onUndo: (code: string) => void;
}) {
  useEffect(() => {
    const t = setTimeout(onClose, result.status === "ok" ? 2500 : 5000);
    return () => clearTimeout(t);
  }, [result, onClose]);

  const next = (
    <Button size="lg" variant="outline" className="w-full text-foreground" onClick={onClose}>
      Scan berikutnya
    </Button>
  );

  return (
    <div
      role="status"
      aria-live="assertive"
      className={cn(
        "fixed inset-0 z-50 flex flex-col items-center justify-between gap-6 p-6 pb-8 text-center",
        result.status === "ok" && "bg-success text-white",
        result.status === "already" && "bg-warning text-foreground",
        result.status === "invalid" && "bg-destructive text-white",
      )}
    >
      <span className="font-bold opacity-90">{eventTitle}</span>
      <div className="grid justify-items-center gap-5">
        {result.status === "ok" && (
          <>
            <div className="stamp -rotate-6 rounded-2xl border-8 border-current px-6 font-heading text-[6rem] leading-[1.05] font-black sm:text-[9rem]">
              HADIR
            </div>
            <div>
              <p className="font-heading text-5xl leading-none font-black text-balance">{result.name}</p>
              <p className="mt-2 font-mono text-base font-bold tracking-wider">{result.code}</p>
            </div>
            <p className="text-xl font-bold">Masuk {timeFmt.format(new Date(result.at))} WIB</p>
          </>
        )}
        {result.status === "already" && (
          <>
            <TriangleAlertIcon className="size-24" strokeWidth={2.2} />
            <p className="font-heading text-7xl leading-[0.95] font-black">Sudah check-in</p>
            <div>
              <p className="font-heading text-4xl leading-none font-black">{result.name}</p>
              <p className="mt-2 text-lg font-bold">Check-in pertama {timeFmt.format(new Date(result.at))} WIB</p>
            </div>
            <p className="max-w-[30ch]">Tiket ini sudah dipakai. Cek identitas sebelum mengizinkan masuk.</p>
          </>
        )}
        {result.status === "invalid" && (
          <>
            <CircleXIcon className="size-24" strokeWidth={2.2} />
            <p className="font-heading text-7xl leading-[0.95] font-black">Tiket tidak valid</p>
            {result.input && (
              <p className="max-w-full truncate rounded-lg border-2 border-dashed border-current px-3 py-1 font-mono text-lg font-bold">{result.input}</p>
            )}
            <p className="max-w-[30ch] text-lg">Kode tidak ditemukan di event ini.</p>
          </>
        )}
      </div>
      <div className="grid w-full max-w-sm gap-2">
        {next}
        {result.status !== "invalid" && (
          <Button variant="ghost" className="text-current hover:bg-black/10" onClick={() => onUndo(result.code)}>
            <Undo2Icon data-icon="inline-start" /> Batalkan check-in
          </Button>
        )}
      </div>
    </div>
  );
}
