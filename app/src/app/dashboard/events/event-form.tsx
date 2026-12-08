"use client";

import { useActionState, useState } from "react";
import { FormAlert, SubmitButton } from "@/components/app/common";
import { Checkbox } from "@/components/ui/checkbox";
import { TextField } from "@/components/app/text-field";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { type FormState, slugify } from "@/lib/form";

export type EventFormDefaults = {
  title?: string;
  slug?: string;
  description?: string;
  startsAt?: string; // yyyy-MM-ddTHH:mm (WIB)
  opensAt?: string; // yyyy-MM-ddTHH:mm (WIB)
  location?: string;
  quota?: string;
  releaseRate?: string;
  queueEnabled?: string; // "true" | "false"
};

/** "±2 menit" / "±1 jam 10 menit" */
function estimate(quota: number, rate: number) {
  if (!(quota > 0) || !(rate > 0)) return null;
  const min = Math.max(1, Math.ceil(quota / rate));
  if (min < 60) return `±${min} menit`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `±${h} jam${m ? ` ${m} menit` : ""}`;
}

export function EventForm({
  action,
  defaults = {},
  maxQuota,
  opensAtLocked = false,
  orgSlug,
  submitLabel,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  defaults?: EventFormDefaults;
  maxQuota: number;
  /** Pendaftaran sudah dibuka, jam buka tidak bisa diubah (dicek ulang di server). */
  opensAtLocked?: boolean;
  orgSlug: string;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const v = { ...defaults, ...state.values };
  const e = state.fieldErrors ?? {};
  const [slug, setSlug] = useState(v.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(defaults.slug));
  const [quota, setQuota] = useState(v.quota ?? "50");
  const [rate, setRate] = useState(v.releaseRate ?? "50");
  const [queueOn, setQueueOn] = useState((v.queueEnabled ?? "true") === "true");
  const eta = queueOn ? estimate(Number(quota), Number(rate)) : null;

  return (
    <form action={formAction}>
      <FieldGroup>
        <FormAlert error={state.error} success={state.success} />
        <FieldSet>
          <FieldLegend className="font-heading text-3xl! font-black">Detail acara</FieldLegend>
          <FieldGroup>
            <TextField
              name="title"
              label="Judul event"
              defaultValue={v.title}
              placeholder="Seminar Karier Cloud 2026"
              onChange={(ev) => !slugTouched && setSlug(slugify(ev.target.value))}
              error={e.title}
              required
            />
            <Field data-invalid={Boolean(e.slug) || undefined}>
              <FieldLabel htmlFor="slug">Link pendaftaran</FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <InputGroupText className="max-w-40 truncate">/o/{orgSlug}/</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id="slug"
                  name="slug"
                  value={slug}
                  placeholder="seminar-karier-2026"
                  aria-invalid={Boolean(e.slug) || undefined}
                  onChange={(ev) => {
                    setSlugTouched(true);
                    setSlug(ev.target.value.toLowerCase());
                  }}
                />
              </InputGroup>
              <FieldError>{e.slug}</FieldError>
            </Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <TextField name="startsAt" label="Acara mulai (WIB)" type="datetime-local" min="2020-01-01T00:00" max="2100-12-31T23:59" defaultValue={v.startsAt} error={e.startsAt} required />
              <TextField
                name="quota"
                label="Kuota peserta"
                type="number"
                min={1}
                value={quota}
                onChange={(ev) => setQuota(ev.target.value)}
                description={`Maksimal ${maxQuota.toLocaleString("id-ID")} kursi.`}
                error={e.quota}
                required
              />
            </div>
            <TextField name="location" label="Lokasi" defaultValue={v.location} placeholder="Aula Serbaguna, Jl. Kemang Raya 12, Jakarta Selatan" error={e.location} required />
            <Field data-invalid={Boolean(e.description) || undefined}>
              <FieldLabel htmlFor="description">Deskripsi</FieldLabel>
              <Textarea id="description" name="description" rows={5} defaultValue={v.description} placeholder="Pembicara, susunan acara, dan hal yang perlu dibawa peserta." />
              <FieldError>{e.description}</FieldError>
            </Field>
          </FieldGroup>
        </FieldSet>

        <Separator />

        <FieldSet>
          <FieldLegend className="font-heading text-3xl! font-black">Jam buka & antrean</FieldLegend>
          <FieldGroup>
            <div className="grid gap-6 sm:grid-cols-2">
              <TextField name="opensAt" label="Pendaftaran dibuka (WIB)" type="datetime-local" min="2020-01-01T00:00" max="2100-12-31T23:59" defaultValue={v.opensAt} error={e.opensAt} readOnly={opensAtLocked} description={opensAtLocked ? "Pendaftaran sudah dibuka, jam buka tidak bisa diubah lagi." : undefined} required />
              {queueOn ? (
                <TextField
                  name="releaseRate"
                  label="Orang per menit"
                  type="number"
                  min={1}
                  max={1000}
                  value={rate}
                  onChange={(ev) => setRate(ev.target.value)}
                  error={e.releaseRate}
                  required
                />
              ) : (
                <input type="hidden" name="releaseRate" value={rate} />
              )}
            </div>
            <input type="hidden" name="queueEnabled" value={String(queueOn)} />
            <Field orientation="horizontal">
              <Checkbox id="queueEnabled" checked={queueOn} onCheckedChange={(c) => setQueueOn(c === true)} />
              <FieldContent>
                <FieldLabel htmlFor="queueEnabled">
                  <FieldTitle className="font-bold">Gunakan antrean virtual</FieldTitle>
                </FieldLabel>
                <FieldDescription>Untuk event yang peminatnya jauh melebihi kuota.</FieldDescription>
              </FieldContent>
            </Field>
            {eta && (
              <FieldDescription className="rounded-lg border-2 border-dashed px-4 py-3 text-foreground">
                Estimasi: {Number(quota).toLocaleString("id-ID")} kursi habis dalam <b>{eta}</b>.
              </FieldDescription>
            )}
          </FieldGroup>
        </FieldSet>

        <Field orientation="horizontal">
          <SubmitButton size="lg" pendingText="Menyimpan…">{submitLabel}</SubmitButton>
        </Field>
      </FieldGroup>
    </form>
  );
}
