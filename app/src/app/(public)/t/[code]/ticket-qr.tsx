"use client";

import { useEffect, useState } from "react";
import { retryTicketImageAction } from "@/actions/registration";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

/** QR dari S3; selama Lambda belum selesai, cek ulang tiap 2 detik. */
export function TicketQr({ code, initialUrl }: { code: string; initialUrl: string | null }) {
  const [url, setUrl] = useState(initialUrl);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (url) return;
    let tries = 0;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      tries++;
      const res = await retryTicketImageAction(code).catch(() => ({ url: null }));
      if (stopped) return;
      if (res.url) setUrl(res.url);
      else if (tries >= 20) setGaveUp(true);
      else setTimeout(tick, 2000);
    };
    const t = setTimeout(tick, 1000);
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [code, url]);

  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={`QR tiket ${code}`} className="size-56 bg-white" />;
  }
  if (gaveUp) {
    return (
      <Empty className="size-60 border border-dashed p-4">
        <EmptyHeader>
          <EmptyDescription>QR belum tersedia. Tunjukkan kode tiket di bawah ke panitia, hasilnya sama.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="relative size-56">
      <Skeleton className="size-full rounded-lg" />
      <Empty className="absolute inset-0">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Spinner />
          </EmptyMedia>
          <EmptyDescription>Membuat QR tiket…</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
