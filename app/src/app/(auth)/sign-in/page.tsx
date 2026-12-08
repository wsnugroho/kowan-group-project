import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/form";
import { eventTitleFromPath, homePathFor } from "@/lib/queries";
import { getSession } from "@/lib/tenant";
import { SignInForm } from "../auth-forms";

export const metadata: Metadata = { title: "Masuk" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const next = safeNext((await searchParams).next) ?? undefined;
  const session = await getSession();
  if (session) redirect(next ?? (await homePathFor(session.user.id)));
  const eventTitle = await eventTitleFromPath(next);
  return <SignInForm next={next} eventTitle={eventTitle} />;
}
