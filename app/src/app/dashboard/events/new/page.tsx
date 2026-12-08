import type { Metadata } from "next";
import { createEventAction } from "@/actions/events";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { MAX_QUOTA } from "@/lib/limits";
import { requireManager } from "@/lib/tenant";
import { EventForm } from "../event-form";

export const metadata: Metadata = { title: "Buat event" };

export default async function NewEventPage() {
  const tenant = await requireManager();
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <PageHeader
        title="Buat event"
        crumbs={[{ label: "Event", href: "/dashboard" }, { label: "Buat event" }]}
      />
      <Card>
        <CardContent>
          <EventForm
            action={createEventAction}
            maxQuota={MAX_QUOTA}
            orgSlug={tenant.org.slug}
            submitLabel="Buat event"
          />
        </CardContent>
      </Card>
    </div>
  );
}
