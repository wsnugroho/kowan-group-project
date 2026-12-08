"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { type FormState, fieldErrors, formValues } from "@/lib/form";
import { isId } from "@/lib/input";
import { findMembershipByEmail, inviteUrl } from "@/lib/team";
import { getTenant, requireManager, requireTenant, requireUser } from "@/lib/tenant";

export type InviteState = FormState & { link?: string };

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().max(254, "Email terlalu panjang").pipe(z.email("Email tidak valid")),
});

/** Pesan Better Auth → bahasa app. */
function authError(e: unknown, fallback: string) {
  if (!(e instanceof APIError)) throw e;
  const code = String(e.body?.code ?? "");
  if (code.includes("ALREADY_A_MEMBER")) return "Orang ini sudah menjadi anggota tim.";
  if (code.includes("NOT_THE_RECIPIENT")) return "Undangan ini ditujukan untuk email lain.";
  if (code.includes("INVITATION_NOT_FOUND")) return "Undangan tidak ditemukan atau sudah tidak berlaku.";
  if (code.includes("NOT_ALLOWED") || code.includes("CANNOT")) return "Kamu tidak punya izin untuk tindakan ini.";
  return fallback;
}

/** Pemilik mengundang Staf. Hasilnya link yang dibagikan manual (tanpa email). */
export async function inviteMemberAction(_: InviteState, formData: FormData): Promise<InviteState> {
  const tenant = await requireManager();
  const values = formValues(formData);
  const parsed = inviteSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  const { email } = parsed.data;

  // Satu akun hanya boleh tergabung di satu organisasi.
  const existing = await findMembershipByEmail(email);
  if (existing) {
    const msg =
      existing.orgId === tenant.org.id
        ? "Orang ini sudah menjadi anggota tim."
        : "Email ini sudah tergabung di organisasi lain. Satu akun hanya bisa tergabung di satu organisasi.";
    return { fieldErrors: { email: msg }, values };
  }

  try {
    // resend: kalau email ini sudah punya undangan aktif, masa berlakunya diperpanjang dan link-nya dipakai ulang.
    const inv = await auth.api.createInvitation({
      body: { email, role: "member", organizationId: tenant.org.id, resend: true },
      headers: await headers(),
    });
    revalidatePath("/dashboard/team");
    return { success: `Undangan untuk ${email} siap dibagikan.`, link: inviteUrl(inv.id) };
  } catch (e) {
    return { error: authError(e, "Gagal membuat undangan."), values };
  }
}

async function invitationInOrg(invitationId: string, orgId: string) {
  const [inv] = await db
    .select({ id: schema.invitation.id })
    .from(schema.invitation)
    .where(and(eq(schema.invitation.id, invitationId), eq(schema.invitation.organizationId, orgId)))
    .limit(1);
  return inv;
}

export async function cancelInvitationAction(invitationId: string): Promise<{ error?: string; success?: string }> {
  const tenant = await requireManager();
  if (!isId(invitationId) || !(await invitationInOrg(invitationId, tenant.org.id))) {
    return { error: "Undangan tidak ditemukan." };
  }
  try {
    await auth.api.cancelInvitation({ body: { invitationId }, headers: await headers() });
  } catch (e) {
    return { error: authError(e, "Gagal membatalkan undangan.") };
  }
  revalidatePath("/dashboard/team");
  return { success: "Undangan dibatalkan" };
}

/** Anggota target harus di org yang sama dan bukan pemilik. */
async function removableMember(memberId: string) {
  const tenant = await requireManager();
  if (!isId(memberId)) return { tenant, error: "Anggota tidak ditemukan." };
  const [m] = await db
    .select({ id: schema.member.id, role: schema.member.role, userId: schema.member.userId })
    .from(schema.member)
    .where(and(eq(schema.member.id, memberId), eq(schema.member.organizationId, tenant.org.id)))
    .limit(1);
  if (!m) return { tenant, error: "Anggota tidak ditemukan." };
  if (m.role === "owner" || m.userId === tenant.user.id) return { tenant, error: "Pemilik organisasi tidak bisa dihapus." };
  return { tenant, member: m };
}

export async function removeMemberAction(memberId: string): Promise<{ error?: string; success?: string }> {
  const { tenant, error } = await removableMember(memberId);
  if (error) return { error };
  try {
    await auth.api.removeMember({
      body: { memberIdOrEmail: memberId, organizationId: tenant.org.id },
      headers: await headers(),
    });
  } catch (e) {
    return { error: authError(e, "Gagal menghapus anggota.") };
  }
  revalidatePath("/dashboard/team");
  return { success: "Anggota dihapus dari tim" };
}

/** Penerima undangan bergabung. Email sesi harus sama dengan email undangan (dicek Better Auth). */
export async function acceptInvitationAction(invitationId: string): Promise<{ error?: string }> {
  await requireUser();
  if (!isId(invitationId)) return { error: "Undangan tidak ditemukan atau sudah tidak berlaku." };
  if (await getTenant()) return { error: "Akunmu sudah tergabung di sebuah organisasi." };
  try {
    await auth.api.acceptInvitation({ body: { invitationId }, headers: await headers() });
  } catch (e) {
    return { error: authError(e, "Gagal menerima undangan.") };
  }
  redirect("/dashboard?joined=1");
}

export async function rejectInvitationAction(invitationId: string): Promise<{ error?: string }> {
  await requireUser();
  if (!isId(invitationId)) return { error: "Undangan tidak ditemukan atau sudah tidak berlaku." };
  try {
    await auth.api.rejectInvitation({ body: { invitationId }, headers: await headers() });
  } catch (e) {
    return { error: authError(e, "Gagal menolak undangan.") };
  }
  redirect((await getTenant()) ? "/dashboard" : "/onboarding");
}

/** Staf keluar dari tim. Pemilik tidak bisa keluar. */
export async function leaveOrganizationAction(): Promise<{ error?: string }> {
  const tenant = await requireTenant();
  if (tenant.role === "owner") return { error: "Pemilik organisasi tidak bisa keluar dari timnya sendiri." };
  try {
    await auth.api.leaveOrganization({ body: { organizationId: tenant.org.id }, headers: await headers() });
  } catch (e) {
    return { error: authError(e, "Gagal keluar dari tim.") };
  }
  redirect("/onboarding?left=1");
}
