"use client";

import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";
import { CopyIcon, EllipsisIcon, LinkIcon, UserMinusIcon, XIcon } from "lucide-react";
import {
  type InviteState,
  cancelInvitationAction,
  inviteMemberAction,
  removeMemberAction,
} from "@/actions/team";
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
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";

function copy(text: string) {
  navigator.clipboard?.writeText(text);
  toast.success("Link undangan disalin");
}

export function InviteForm() {
  const [state, action] = useActionState<InviteState, FormData>(inviteMemberAction, {});
  const v = state.values ?? {};
  return (
    <CardContent>
      <form action={action}>
        <FieldGroup>
          <FormAlert error={state.error} />
          <TextField
            name="email"
            label="Email Staf"
            type="email"
            autoComplete="off"
            placeholder="nama@contoh.id"
            defaultValue={v.email}
            error={state.fieldErrors?.email}
            required
          />
          <Field>
            <SubmitButton size="lg" pendingText="Membuat undangan…">
              <LinkIcon data-icon="inline-start" /> Buat link undangan
            </SubmitButton>
          </Field>
          {state.link && (
            <Field>
              <FormAlert success={state.success} />
              <InputGroup>
                <InputGroupInput readOnly value={state.link} aria-label="Link undangan" className="font-mono text-xs" />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton aria-label="Salin link undangan" onClick={() => copy(state.link!)}>
                    <CopyIcon /> Salin
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </Field>
          )}
        </FieldGroup>
      </form>
    </CardContent>
  );
}

function notify(res: { error?: string; success?: string }) {
  if (res.error) toast.error(res.error);
  else if (res.success) toast.success(res.success);
}

export function MemberRowActions({ memberId, name }: { memberId: string; name: string }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Aksi untuk ${name}`} disabled={pending} />}>
          {pending ? <Spinner /> : <EllipsisIcon />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem variant="destructive" onClick={() => setConfirm(true)}>
            <UserMinusIcon /> Hapus dari tim
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive text-white">
              <UserMinusIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Hapus {name} dari tim?</AlertDialogTitle>
            <AlertDialogDescription>
              {name} tidak bisa lagi membuka dashboard dan halaman check-in organisasi ini. Data event dan peserta tidak
              terhapus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                start(async () => {
                  notify(await removeMemberAction(memberId));
                  setConfirm(false);
                })
              }
            >
              Hapus dari tim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function InvitationRowActions({ invitationId, email, link }: { invitationId: string; email: string; link: string }) {
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Aksi untuk undangan ${email}`} disabled={pending} />}>
        {pending ? <Spinner /> : <EllipsisIcon />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => copy(link)}>
            <CopyIcon /> Salin link
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => start(async () => notify(await cancelInvitationAction(invitationId)))}>
          <XIcon /> Batalkan undangan
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
