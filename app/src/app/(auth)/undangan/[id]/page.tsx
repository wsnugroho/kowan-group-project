import type { Metadata } from "next";
import { CircleXIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ROLE_LABEL, getInvitation } from "@/lib/team";
import { getSession, getTenant } from "@/lib/tenant";
import { InviteResponse, SwitchAccountButton } from "./invite-actions";

export const metadata: Metadata = { title: "Undangan tim" };

export default async function InvitationPage({ params }: PageProps<"/undangan/[id]">) {
  const { id } = await params;
  const [inv, session] = await Promise.all([getInvitation(id), getSession()]);

  if (!inv || !inv.active) {
    return (
      <Card className="shadow-brutal-lg">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon" className="bg-destructive text-white">
              <CircleXIcon />
            </EmptyMedia>
            <EmptyTitle>Undangan tidak berlaku</EmptyTitle>
            <EmptyDescription>
              Link ini sudah dipakai atau kedaluwarsa. Minta link baru ke yang mengundangmu.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <ButtonLink variant="outline" href={session ? "/dashboard" : "/"}>
              {session ? "Ke dashboard" : "Ke beranda"}
            </ButtonLink>
          </EmptyContent>
        </Empty>
      </Card>
    );
  }

  const self = `/undangan/${inv.id}`;
  const tenant = session ? await getTenant() : null;
  const emailMatches = session?.user.email.toLowerCase() === inv.email.toLowerCase();

  return (
    <Card className="shadow-brutal-lg">
      <CardHeader>
        <span className="text-sm font-bold text-muted-foreground">{inv.inviterName} mengundangmu ke</span>
        <CardTitle className="text-4xl">{inv.orgName}</CardTitle>
        <CardDescription>
          Sebagai <b className="text-foreground">{ROLE_LABEL.member}</b>: jaga pintu masuk dan pantau antrean.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="rounded-lg border-2 bg-muted px-4 py-3">
          <div className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Untuk email</div>
          <div className="font-bold break-all">{inv.email}</div>
        </div>

        {!session ? (
          <p className="text-muted-foreground">
            Masuk dengan email di atas untuk menerima undangan.
          </p>
        ) : !emailMatches ? (
          <Alert variant="warning">
            <AlertTitle>Kamu masuk dengan email lain</AlertTitle>
            <AlertDescription>
              Akun yang aktif sekarang {session.user.email}. Keluar, lalu masuk dengan {inv.email}.
            </AlertDescription>
          </Alert>
        ) : tenant ? (
          <Alert variant={tenant.org.id === inv.orgId ? "success" : "warning"}>
            <AlertTitle>
              {tenant.org.id === inv.orgId ? "Kamu sudah anggota tim ini" : `Akunmu sudah tergabung di ${tenant.org.name}`}
            </AlertTitle>
            <AlertDescription>
              {tenant.org.id === inv.orgId
                ? "Tidak ada yang perlu dilakukan lagi."
                : "Satu akun hanya bisa tergabung di satu organisasi. Keluar dari tim tersebut atau gunakan akun lain."}
            </AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
      <CardFooter className="flex-wrap gap-2">
        {!session ? (
          <>
            <ButtonLink size="lg" href={`/sign-up?next=${encodeURIComponent(self)}&email=${encodeURIComponent(inv.email)}`}>
              Buat akun
            </ButtonLink>
            <ButtonLink size="lg" variant="outline" href={`/sign-in?next=${encodeURIComponent(self)}`}>
              Masuk
            </ButtonLink>
          </>
        ) : !emailMatches ? (
          <SwitchAccountButton next={self} />
        ) : tenant ? (
          <ButtonLink size="lg" variant="outline" href="/dashboard">
            Ke dashboard
          </ButtonLink>
        ) : (
          <InviteResponse invitationId={inv.id} orgName={inv.orgName} />
        )}
      </CardFooter>
    </Card>
  );
}
