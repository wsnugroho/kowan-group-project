import "server-only";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { isId } from "@/lib/input";
import { appUrl } from "@/lib/ticket";

export const ROLE_LABEL: Record<string, string> = { owner: "Pemilik", member: "Staf" };

export const inviteUrl = (invitationId: string) => `${appUrl()}/undangan/${invitationId}`;

/** Organisasi tempat email ini sudah jadi anggota (satu akun = satu organisasi). */
export async function findMembershipByEmail(email: string) {
  const [row] = await db
    .select({ orgId: schema.member.organizationId })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
    .where(eq(sql`lower(${schema.user.email})`, email.toLowerCase()))
    .limit(1);
  return row ?? null;
}

export async function listMembers(orgId: string) {
  return db
    .select({
      id: schema.member.id,
      role: schema.member.role,
      joinedAt: schema.member.createdAt,
      userId: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
    })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
    .where(eq(schema.member.organizationId, orgId))
    .orderBy(sql`case ${schema.member.role} when 'owner' then 0 else 1 end`, asc(schema.member.createdAt));
}

export async function listPendingInvitations(orgId: string) {
  return db
    .select({
      id: schema.invitation.id,
      email: schema.invitation.email,
      role: schema.invitation.role,
      expiresAt: schema.invitation.expiresAt,
    })
    .from(schema.invitation)
    .where(
      and(
        eq(schema.invitation.organizationId, orgId),
        eq(schema.invitation.status, "pending"),
        gt(schema.invitation.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(schema.invitation.createdAt));
}

/** Detail undangan untuk halaman /undangan/[id]. Data yang ditampilkan sengaja minimal. */
export async function getInvitation(id: string) {
  if (!isId(id)) return null;
  const [row] = await db
    .select({
      id: schema.invitation.id,
      email: schema.invitation.email,
      role: schema.invitation.role,
      status: schema.invitation.status,
      expiresAt: schema.invitation.expiresAt,
      orgId: schema.organization.id,
      orgName: schema.organization.name,
      inviterName: schema.user.name,
    })
    .from(schema.invitation)
    .innerJoin(schema.organization, eq(schema.invitation.organizationId, schema.organization.id))
    .innerJoin(schema.user, eq(schema.invitation.inviterId, schema.user.id))
    .where(eq(schema.invitation.id, id))
    .limit(1);
  if (!row) return null;
  return { ...row, active: row.status === "pending" && row.expiresAt > new Date() };
}

/** Undangan aktif untuk email ini (ditampilkan di onboarding). */
export async function listInvitationsForEmail(email: string) {
  return db
    .select({
      id: schema.invitation.id,
      role: schema.invitation.role,
      orgName: schema.organization.name,
    })
    .from(schema.invitation)
    .innerJoin(schema.organization, eq(schema.invitation.organizationId, schema.organization.id))
    .where(
      and(
        eq(sql`lower(${schema.invitation.email})`, email.toLowerCase()),
        eq(schema.invitation.status, "pending"),
        gt(schema.invitation.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(schema.invitation.createdAt));
}
