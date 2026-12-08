"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { signOutAction } from "@/actions/auth";
import { acceptInvitationAction, rejectInvitationAction } from "@/actions/team";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function InviteResponse({ invitationId, orgName }: { invitationId: string; orgName: string }) {
  const [accepting, startAccept] = useTransition();
  const [rejecting, startReject] = useTransition();
  const busy = accepting || rejecting;
  return (
    <>
      <Button
        size="lg"
        disabled={busy}
        onClick={() =>
          startAccept(async () => {
            const res = await acceptInvitationAction(invitationId);
            if (res?.error) toast.error(res.error);
          })
        }
      >
        {accepting && <Spinner data-icon="inline-start" />}
        Gabung ke {orgName}
      </Button>
      <Button
        size="lg"
        variant="ghost"
        disabled={busy}
        onClick={() =>
          startReject(async () => {
            const res = await rejectInvitationAction(invitationId);
            if (res?.error) toast.error(res.error);
          })
        }
      >
        {rejecting && <Spinner data-icon="inline-start" />}
        Tolak
      </Button>
    </>
  );
}

export function SwitchAccountButton({ next }: { next: string }) {
  const [pending, start] = useTransition();
  return (
    <Button size="lg" variant="outline" disabled={pending} onClick={() => start(() => signOutAction(next))}>
      {pending && <Spinner data-icon="inline-start" />}
      Keluar dan ganti akun
    </Button>
  );
}
