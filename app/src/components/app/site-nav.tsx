"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { DoorOpenIcon, ExternalLinkIcon, LogOutIcon, PartyPopperIcon } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { leaveOrganizationAction } from "@/actions/team";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TAB =
  "h-10 flex-none rounded-lg border-2 border-transparent px-3.5 text-[15px] font-bold text-foreground data-active:border-foreground data-active:bg-ticket data-active:shadow-none!";

export type NavItem = { value: "events" | "team" | "tickets"; label: string; href: string };

/** Tautan utama navbar. Isinya ditentukan akun (peserta / Pemilik / Staf), bukan halaman. */
export function MainNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const active =
    pathname.startsWith("/tiket") || pathname.startsWith("/t/")
      ? "tickets"
      : pathname.startsWith("/dashboard/team")
        ? "team"
        : pathname.startsWith("/dashboard")
          ? "events"
          : null;
  return (
    <Tabs value={active}>
      <TabsList className="gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto">
        {items.map((item) => (
          <TabsTrigger key={item.value} value={item.value} className={TAB} nativeButton={false} render={<Link href={item.href} />}>
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/** Menu akun: identitas dan hal yang tidak ada di navbar. */
export function AccountMenu({
  name,
  email,
  org,
}: {
  name: string;
  email: string;
  org: { name: string; slug: string; roleLabel: string; isOwner: boolean } | null;
}) {
  const router = useRouter();
  const [leaving, startLeave] = useTransition();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="rounded-full p-0" aria-label="Menu akun" />}>
          <Avatar className="size-10 border-2 border-foreground">
            <AvatarFallback className="bg-primary font-bold text-primary-foreground">{initials}</AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="grid">
              <span className="truncate text-foreground">{name}</span>
              <span className="truncate font-normal">{email}</span>
              {org && (
                <span className="mt-1 truncate text-xs font-bold">
                  {org.roleLabel} · {org.name}
                </span>
              )}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {org ? (
              <DropdownMenuItem onClick={() => window.open(`/o/${org.slug}`, "_blank")}>
                <ExternalLinkIcon /> Halaman publik organisasi
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => router.push("/onboarding")}>
                <PartyPopperIcon /> Jadi penyelenggara
              </DropdownMenuItem>
            )}
            {org && !org.isOwner && (
              <DropdownMenuItem onClick={() => setConfirmLeave(true)}>
                <DoorOpenIcon /> Keluar dari tim
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => signOutAction()}>
            <LogOutIcon /> Keluar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-warning-soft text-foreground">
              <DoorOpenIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Keluar dari tim?</AlertDialogTitle>
            <AlertDialogDescription>
              Kamu tidak bisa lagi membuka dashboard dan halaman check-in organisasi ini. Untuk bergabung lagi, kamu perlu
              undangan baru.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={leaving}
              onClick={() =>
                startLeave(async () => {
                  const res = await leaveOrganizationAction();
                  if (res?.error) toast.error(res.error);
                })
              }
            >
              {leaving && <Spinner data-icon="inline-start" />}
              Keluar dari tim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
