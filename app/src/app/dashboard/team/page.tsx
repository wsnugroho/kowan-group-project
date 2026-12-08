import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_LABEL, inviteUrl, listMembers, listPendingInvitations } from "@/lib/team";
import { requireManager } from "@/lib/tenant";
import { TIME_ZONE } from "@/lib/time";
import { InvitationRowActions, InviteForm, MemberRowActions } from "./team-client";

export const metadata: Metadata = { title: "Tim" };

const dateFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TIME_ZONE, day: "numeric", month: "short", year: "numeric" });

export default async function TeamPage() {
  const tenant = await requireManager();
  const [members, invites] = await Promise.all([listMembers(tenant.org.id), listPendingInvitations(tenant.org.id)]);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Tim"
        description={`Orang-orang di balik ${tenant.org.name}.`}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Card>
          <CardHeader>
            <CardTitle>Undang Staf</CardTitle>
            <CardDescription>
              Staf menjaga pintu masuk dan memantau antrean. Link berlaku 7 hari.
            </CardDescription>
          </CardHeader>
          <InviteForm />
        </Card>

        <div className="grid gap-6">
          <Card className="gap-0 overflow-hidden py-0">
            <CardHeader className="py-5">
              <CardTitle>Anggota</CardTitle>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead className="hidden sm:table-cell">Bergabung</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Aksi</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => {
                  const self = m.userId === tenant.user.id;
                  return (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div className="font-bold">
                          {m.name}
                          {self && <span className="font-normal text-muted-foreground"> (kamu)</span>}
                        </div>
                        <div className="text-sm break-all text-muted-foreground">{m.email}</div>
                      </TableCell>
                      <TableCell>
                        <RoleBadge role={m.role} />
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{dateFmt.format(m.joinedAt)}</TableCell>
                      <TableCell className="text-right">
                        {m.role !== "owner" && !self && <MemberRowActions memberId={m.id} name={m.name} />}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <CardFooter className="py-3 text-sm text-muted-foreground">{members.length} anggota</CardFooter>
          </Card>

          {invites.length > 0 && (
            <Card className="gap-0 overflow-hidden py-0">
              <CardHeader className="py-5">
                <CardTitle>Menunggu diterima</CardTitle>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead className="hidden sm:table-cell">Berlaku sampai</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invites.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-bold break-all">{inv.email}</TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{dateFmt.format(inv.expiresAt)}</TableCell>
                      <TableCell className="text-right">
                        <InvitationRowActions invitationId={inv.id} email={inv.email} link={inviteUrl(inv.id)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  if (role === "owner") return <Badge variant="ink">{ROLE_LABEL.owner}</Badge>;
  return <Badge variant="secondary">{ROLE_LABEL.member}</Badge>;
}
