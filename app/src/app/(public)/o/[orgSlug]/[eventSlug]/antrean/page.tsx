import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { claimTicketAction } from "@/actions/queue";
import { getPublicEvent } from "@/lib/queries";
import { getQueueSnapshot } from "@/lib/queue";
import { getSession } from "@/lib/tenant";
import { QueueRoom } from "./queue-room";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ruang tunggu", robots: { index: false } };

export default async function QueuePage({ params }: PageProps<"/o/[orgSlug]/[eventSlug]/antrean">) {
  const { orgSlug, eventSlug } = await params;
  const eventPath = `/o/${orgSlug}/${eventSlug}`;
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(eventPath)}`);
  const data = await getPublicEvent(orgSlug, eventSlug);
  if (!data) notFound();
  const snapshot = await getQueueSnapshot(data.event.id, session.user.id);
  if (!snapshot) notFound();
  if (snapshot.state === "done") redirect(`/t/${snapshot.code}`);
  if (snapshot.state === "none" || snapshot.state === "not_open") redirect(eventPath);

  return (
    <QueueRoom
      eventId={data.event.id}
      title={data.event.title}
      orgPath={`/o/${orgSlug}`}
      user={{ name: session.user.name, email: session.user.email }}
      initial={snapshot}
      claim={claimTicketAction.bind(null, data.event.id)}
    />
  );
}
