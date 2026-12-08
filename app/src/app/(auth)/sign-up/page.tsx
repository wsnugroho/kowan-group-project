import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/form";
import { eventTitleFromPath, homePathFor } from "@/lib/queries";
import { getSession } from "@/lib/tenant";
import { SignUpForm } from "../auth-forms";

export const metadata: Metadata = { title: "Daftar" };

export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  const params = await searchParams;
  const next = safeNext(params.next) ?? undefined;
  const session = await getSession();
  if (session) redirect(next ?? (await homePathFor(session.user.id)));
  const eventTitle = await eventTitleFromPath(next);
  const email = typeof params.email === "string" ? params.email : undefined;
  return <SignUpForm next={next} email={email} eventTitle={eventTitle} />;
}
