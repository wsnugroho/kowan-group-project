import { Badge } from "@/components/ui/badge";
import { type EventPhase, phaseLabel } from "@/lib/phase";

export function EventStatusBadge({ status }: { status: "draft" | "published" }) {
  return status === "published" ? <Badge variant="success">Dipublikasikan</Badge> : <Badge variant="outline">Draf</Badge>;
}

const PHASE_VARIANT: Record<EventPhase, React.ComponentProps<typeof Badge>["variant"]> = {
  draft: "outline",
  scheduled: "secondary",
  open: "success",
  paused: "warning",
  sold_out: "ink",
  closed: "outline",
};

export function PhaseBadge({ phase, label, queueEnabled = true }: { phase: EventPhase; label?: string; queueEnabled?: boolean }) {
  return (
    <Badge variant={PHASE_VARIANT[phase]} className={phase === "scheduled" ? "bg-ticket" : undefined}>
      {label ?? phaseLabel(phase, queueEnabled)}
    </Badge>
  );
}
