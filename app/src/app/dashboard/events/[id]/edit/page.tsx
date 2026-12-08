import type { Metadata } from "next";
import { updateEventAction } from "@/actions/events";
import { EventStatusBadge } from "@/components/app/event-status-badge";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MAX_QUOTA } from "@/lib/limits";
import { eventStats, opensAtLocked } from "@/lib/queries";
import { posterUrl } from "@/lib/s3";
import { requireEventInOrg, requireManager } from "@/lib/tenant";
import { appUrl } from "@/lib/ticket";
import { toLocalDateTimeInput } from "@/lib/time";
import { Flash } from "../../../flash";
import { EventForm } from "../../event-form";
import { DeleteEventButton, PosterUploader, StatusControls } from "../../event-controls";

export const metadata: Metadata = { title: "Edit event" };

export default async function EditEventPage({ params }: PageProps<"/dashboard/events/[id]/edit">) {
  const { id } = await params;
  const tenant = await requireManager();
  const ev = await requireEventInOrg(id, tenant.org.id);
  const [poster, stats, opensLocked] = await Promise.all([posterUrl(ev.posterKey), eventStats(ev.id), opensAtLocked(ev)]);
  const publicUrl = `${appUrl()}/o/${tenant.org.slug}/${ev.slug}`;

  return (
    <div className="grid gap-6">
      <Flash />
      <PageHeader
        title="Edit event"
        crumbs={[{ label: "Event", href: "/dashboard" }, { label: ev.title, href: `/dashboard/events/${ev.id}` }, { label: "Edit" }]}
        badge={<EventStatusBadge status={ev.status} />}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardContent>
            <EventForm
              key={ev.id}
              action={updateEventAction.bind(null, ev.id)}
              defaults={{
                title: ev.title,
                slug: ev.slug,
                description: ev.description,
                startsAt: toLocalDateTimeInput(ev.startsAt),
                opensAt: toLocalDateTimeInput(ev.opensAt),
                location: ev.location,
                quota: String(ev.quota),
                releaseRate: String(ev.releaseRate),
                queueEnabled: String(ev.queueEnabled),
              }}
              maxQuota={MAX_QUOTA}
              opensAtLocked={opensLocked}
              orgSlug={tenant.org.slug}
              submitLabel="Simpan perubahan"
            />
          </CardContent>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Publikasi</CardTitle>
            </CardHeader>
            <CardContent>
              <StatusControls eventId={ev.id} status={ev.status} publicUrl={publicUrl} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Poster</CardTitle>
            </CardHeader>
            <CardContent>
              <PosterUploader eventId={ev.id} currentUrl={poster} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Hapus event</CardTitle>
            </CardHeader>
            <CardContent>
              <DeleteEventButton eventId={ev.id} title={ev.title} registered={stats.registered} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
