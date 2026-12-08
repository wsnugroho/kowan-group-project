"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { fieldErrors, formValues, safeNext } from "@/lib/form";
import { homePathFor } from "@/lib/queries";

// Spasi di tepi dibuang dulu, baru formatnya diperiksa.
const email = z.string().trim().toLowerCase().max(254, "Email terlalu panjang").pipe(z.email("Email tidak valid"));

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(80, "Nama maksimal 80 karakter"),
  email,
  password: z.string().min(8, "Password minimal 8 karakter").max(128, "Password maksimal 128 karakter"),
});

export async function signUpAction(_: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  delete values.password; // jangan kirim balik password ke browser
  const parsed = signUpSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  try {
    await auth.api.signUpEmail({ body: parsed.data, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) {
      const msg = String(e.body?.code ?? "").includes("USER_ALREADY_EXISTS")
        ? "Email sudah terdaftar. Silakan masuk."
        : (e.body?.message ?? "Gagal mendaftar");
      return { error: msg, values };
    }
    throw e;
  }
  redirect(safeNext(formData.get("next")) ?? "/tiket");
}

const signInSchema = z.object({
  email,
  password: z.string().min(1, "Password wajib diisi").max(128, "Password maksimal 128 karakter"),
});

export async function signInAction(_: FormState, formData: FormData): Promise<FormState> {
  const values = { email: formValues(formData).email ?? "" };
  const parsed = signInSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  let userId: string;
  try {
    const res = await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
    userId = res.user.id;
  } catch (e) {
    if (e instanceof APIError) return { error: "Email atau password salah. Coba lagi.", values };
    throw e;
  }
  redirect(safeNext(formData.get("next")) ?? (await homePathFor(userId)));
}

export async function signOutAction(next?: string) {
  await auth.api.signOut({ headers: await headers() });
  const to = safeNext(next);
  redirect(to ? `/sign-in?next=${encodeURIComponent(to)}` : "/");
}
