import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { isId } from "@/lib/input";

export type Role = "owner" | "member";

export type TenantContext = {
  user: { id: string; name: string; email: string };
  org: { id: string; name: string; slug: string };
  role: Role;
};

/** Sesi saat ini atau null. Di-cache per request. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Wajib login. Kalau belum, redirect ke /sign-in. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session;
}

/**
 * Tenant aktif user. Selalu diverifikasi lewat tabel member, jadi orgId
 * tidak pernah dipercaya dari input user.
 */
export const getTenant = cache(async (): Promise<TenantContext | null> => {
  const session = await getSession();
  if (!session) return null;

  const memberships = await db
    .select({
      role: schema.member.role,
      org: {
        id: schema.organization.id,
        name: schema.organization.name,
        slug: schema.organization.slug,
      },
    })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.member.organizationId, schema.organization.id))
    .where(eq(schema.member.userId, session.user.id))
    .orderBy(asc(schema.member.createdAt));

  if (memberships.length === 0) return null;

  const activeId = session.session.activeOrganizationId;
  const m = memberships.find((x) => x.org.id === activeId) ?? memberships[0];

  return {
    user: { id: session.user.id, name: session.user.name, email: session.user.email },
    org: m.org,
    role: m.role as Role,
  };
});

/** Wajib login + punya organisasi. */
export async function requireTenant(): Promise<TenantContext> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const tenant = await getTenant();
  if (!tenant) redirect("/onboarding");
  return tenant;
}

/** Hanya owner (Pemilik) yang mengelola event dan anggota. member (Staf) hanya check-in dan memantau. */
export function canManage(role: Role) {
  return role === "owner";
}

export async function requireManager(): Promise<TenantContext> {
  const tenant = await requireTenant();
  if (!canManage(tenant.role)) redirect("/dashboard?forbidden=1");
  return tenant;
}

/** Event milik tenant, atau 404 kalau milik org lain / tidak ada. */
export async function requireEventInOrg(eventId: string, orgId: string) {
  if (!isId(eventId)) notFound();
  const [ev] = await db
    .select()
    .from(schema.event)
    .where(and(eq(schema.event.id, eventId), eq(schema.event.orgId, orgId)))
    .limit(1);
  if (!ev) notFound();
  return ev;
}
