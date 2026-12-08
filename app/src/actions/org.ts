"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { type FormState, SLUG_PATTERN, fieldErrors, formValues } from "@/lib/form";
import { getTenant, requireUser } from "@/lib/tenant";

const RESERVED = new Set(["admin", "api", "app", "dashboard", "o", "t", "sign-in", "sign-up"]);

const orgSchema = z.object({
  name: z.string().trim().min(3, "Nama minimal 3 karakter").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Slug minimal 3 karakter")
    .max(48)
    .regex(SLUG_PATTERN, "Hanya huruf kecil, angka, dan tanda hubung")
    .refine((s) => !RESERVED.has(s), "Slug ini tidak boleh dipakai"),
});

export async function createOrgAction(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (await getTenant()) redirect("/dashboard");

  const values = formValues(formData);
  const parsed = orgSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const [taken] = await db
    .select({ id: schema.organization.id })
    .from(schema.organization)
    .where(eq(schema.organization.slug, parsed.data.slug))
    .limit(1);
  if (taken) return { fieldErrors: { slug: "Slug sudah dipakai organisasi lain" }, values };

  try {
    // Membuat org + member owner + set active org.
    await auth.api.createOrganization({ body: parsed.data, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) return { error: e.body?.message ?? "Gagal membuat organisasi", values };
    throw e;
  }
  redirect("/dashboard/events/new");
}
