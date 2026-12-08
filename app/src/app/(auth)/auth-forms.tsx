"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signInAction, signUpAction } from "@/actions/auth";
import { createOrgAction } from "@/actions/org";
import { FormAlert, SubmitButton } from "@/components/app/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { TextField } from "@/components/app/text-field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type FormState, slugify } from "@/lib/form";

function AuthTabs({ active, next }: { active: "sign-up" | "sign-in"; next?: string }) {
  const withNext = (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);
  const tab =
    "h-10 flex-1 rounded-lg border-2 border-transparent text-[15px] font-bold text-foreground data-active:border-foreground data-active:bg-ticket data-active:shadow-none!";
  return (
    <Tabs value={active}>
      <TabsList className="w-full gap-1 border-2 bg-background p-1 group-data-horizontal/tabs:h-auto">
        <TabsTrigger value="sign-up" className={tab} nativeButton={false} render={<Link href={withNext("/sign-up")} />}>
          Daftar
        </TabsTrigger>
        <TabsTrigger value="sign-in" className={tab} nativeButton={false} render={<Link href={withNext("/sign-in")} />}>
          Masuk
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

/** `next`: kembali ke halaman asal (event/undangan) setelah daftar. `email`: isi awal dari undangan. */
export function SignUpForm({ next, email, eventTitle }: { next?: string; email?: string; eventTitle?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signUpAction, {});
  const v = state.values ?? {};
  return (
    <Card className="shadow-brutal-lg">
      <CardHeader className="gap-4">
        <AuthTabs active="sign-up" next={next} />
        <CardTitle className="text-4xl">Buat akun</CardTitle>
        <CardDescription>
          {eventTitle ? (
            <>
              Setelah ini kamu kembali ke <b className="text-foreground">{eventTitle}</b>.
            </>
          ) : (
            "Daftar sekali, antre di event mana pun."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action}>
          <FieldGroup>
            <FormAlert error={state.error} />
            {next && <input type="hidden" name="next" value={next} />}
            <TextField name="name" label="Nama lengkap" autoComplete="name" defaultValue={v.name} error={state.fieldErrors?.name} required />
            <TextField name="email" label="Email" type="email" autoComplete="email" defaultValue={v.email ?? email} error={state.fieldErrors?.email} required />
            <TextField name="password" label="Password" type="password" autoComplete="new-password" minLength={8} error={state.fieldErrors?.password} required />
            <Field>
              <SubmitButton size="lg" pendingText="Membuat akun…">Buat akun</SubmitButton>
              <FieldDescription className="text-center">
                Sudah punya akun?{" "}
                <Link href={next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in"} className="font-bold">
                  Masuk
                </Link>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

export function SignInForm({ next, eventTitle }: { next?: string; eventTitle?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signInAction, {});
  const v = state.values ?? {};
  return (
    <Card className="shadow-brutal-lg">
      <CardHeader className="gap-4">
        <AuthTabs active="sign-in" next={next} />
        <CardTitle className="text-4xl">Masuk</CardTitle>
        <CardDescription>
          {eventTitle ? (
            <>
              Selangkah lagi menuju antrean <b className="text-foreground">{eventTitle}</b>.
            </>
          ) : (
            "Tiket dan eventmu sudah menunggu."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action}>
          <FieldGroup>
            <FormAlert error={state.error} />
            {next && <input type="hidden" name="next" value={next} />}
            <TextField name="email" label="Email" type="email" autoComplete="email" defaultValue={v.email} error={state.fieldErrors?.email} required />
            <TextField name="password" label="Password" type="password" autoComplete="current-password" error={state.fieldErrors?.password} required />
            <Field>
              <SubmitButton size="lg" pendingText="Masuk…">Masuk</SubmitButton>
              <FieldDescription className="text-center">
                Belum punya akun?{" "}
                <Link href={next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"} className="font-bold">
                  Buat akun
                </Link>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

export function OnboardingForm() {
  const [state, action] = useActionState<FormState, FormData>(createOrgAction, {});
  const [name, setName] = useState(state.values?.name ?? "");
  const [slug, setSlug] = useState(state.values?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(false);
  const slugError = state.fieldErrors?.slug;
  return (
    <Card className="shadow-brutal-lg">
      <CardHeader>
        <CardTitle className="text-4xl">Jadi penyelenggara</CardTitle>
        <CardDescription>Semua eventmu tampil di satu halaman publik.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action}>
          <FieldGroup>
            <FormAlert error={state.error} />
            <TextField
              name="name"
              label="Nama organisasi"
              placeholder="Komunitas Lari Bandung"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              error={state.fieldErrors?.name}
              required
            />
            <Field data-invalid={Boolean(slugError) || undefined}>
              <FieldLabel htmlFor="slug">Alamat halaman publik</FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <InputGroupText>warin.app/o/</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id="slug"
                  name="slug"
                  placeholder="lari-bandung"
                  value={slug}
                  aria-invalid={Boolean(slugError) || undefined}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase());
                  }}
                  required
                />
              </InputGroup>
              <FieldDescription>Huruf kecil, angka, dan tanda hubung.</FieldDescription>
              <FieldError>{slugError}</FieldError>
            </Field>
            <SubmitButton size="lg" pendingText="Membuat…">Buat organisasi</SubmitButton>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
