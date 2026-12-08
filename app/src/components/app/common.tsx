"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-heading text-3xl leading-none font-black", className)}>
      {/* Tanda: karcis kuning, sobekan putus-putus, baris antrean */}
      <svg viewBox="0 0 34 34" className="size-9 shrink-0" aria-hidden>
        <rect x="1" y="6" width="32" height="22" rx="3" fill="var(--color-ticket)" stroke="var(--color-foreground)" strokeWidth="2" />
        <path d="M22 6v22" stroke="var(--color-foreground)" strokeWidth="2" strokeDasharray="3 3" />
        <path d="M7 13h9M7 18h9M7 23h5" stroke="var(--color-foreground)" strokeWidth="2.5" />
      </svg>
      <span>Warin</span>
    </Link>
  );
}

export function SubmitButton({
  children,
  pendingText,
  ...props
}: React.ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending && <Spinner data-icon="inline-start" />}
      {pending ? (pendingText ?? children) : children}
    </Button>
  );
}

/** Pesan level form (bukan per field). */
export function FormAlert({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null;
  return error ? (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  ) : (
    <Alert variant="success">
      <CircleCheckIcon />
      <AlertDescription>{success}</AlertDescription>
    </Alert>
  );
}
