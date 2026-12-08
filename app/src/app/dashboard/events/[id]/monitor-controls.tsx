"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PauseIcon, PlayIcon } from "lucide-react";
import { setQueuePausedAction } from "@/actions/queue";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** Muat ulang data monitor secara berkala selama tab terlihat. */
export function AutoRefresh({ ms = 3000 }: { ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, ms);
    return () => clearInterval(t);
  }, [ms, router]);
  return null;
}

export function PauseQueueButton({ eventId, paused }: { eventId: string; paused: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      variant={paused ? "default" : "outline"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await setQueuePausedAction(eventId, !paused);
          toast.success(res.success);
          router.refresh();
        })
      }
    >
      {pending ? <Spinner data-icon="inline-start" /> : paused ? <PlayIcon data-icon="inline-start" /> : <PauseIcon data-icon="inline-start" />}
      {paused ? "Lanjutkan antrean" : "Jeda antrean"}
    </Button>
  );
}
