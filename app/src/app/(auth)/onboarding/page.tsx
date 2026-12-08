import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MailOpenIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemMedia, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ROLE_LABEL, listInvitationsForEmail } from "@/lib/team";
import { getTenant, requireUser } from "@/lib/tenant";
import { OnboardingForm } from "../auth-forms";

export const metadata: Metadata = { title: "Jadi penyelenggara" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const session = await requireUser();
  if (await getTenant()) redirect("/dashboard");
  const [invites, params] = await Promise.all([listInvitationsForEmail(session.user.email), searchParams]);

  return (
    <div className="grid gap-6">
      {params.left !== undefined && (
        <Alert variant="success">
          <AlertTitle>Kamu sudah keluar dari tim</AlertTitle>
          <AlertDescription>Buat organisasi sendiri atau tunggu undangan dari tim lain.</AlertDescription>
        </Alert>
      )}
      {invites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Kamu punya undangan</CardTitle>
            <CardDescription>Bergabung dengan tim yang sudah ada, tanpa perlu membuat organisasi baru.</CardDescription>
          </CardHeader>
          <CardContent>
            <ItemGroup className="gap-2">
              {invites.map((inv) => (
                <Item key={inv.id} variant="outline" className="border-2 border-foreground">
                  <ItemMedia variant="icon">
                    <MailOpenIcon />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="font-bold">{inv.orgName}</ItemTitle>
                    <ItemDescription>Sebagai {ROLE_LABEL.member}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <ButtonLink size="sm" href={`/undangan/${inv.id}`}>Lihat</ButtonLink>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </CardContent>
        </Card>
      )}
      <ol className="flex flex-wrap gap-2" aria-label="Langkah">
        <li><Badge variant="outline" className="bg-card">1 · Akun ✓</Badge></li>
        <li><Badge variant="secondary" aria-current="step">2 · Organisasi</Badge></li>
        <li><Badge variant="outline" className="border-dashed text-muted-foreground">3 · Event pertama</Badge></li>
      </ol>
      <OnboardingForm />
    </div>
  );
}
