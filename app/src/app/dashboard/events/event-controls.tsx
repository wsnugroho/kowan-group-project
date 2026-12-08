"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CopyIcon, EyeIcon, EyeOffIcon, ImageUpIcon, Trash2Icon } from "lucide-react";
import {
  createPosterUploadAction,
  deleteEventAction,
  setEventStatusAction,
  setPosterAction,
} from "@/actions/events";
import { ButtonLink } from "@/components/app/button-link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";

const MAX = 2 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function PosterUploader({ eventId, currentUrl }: { eventId: string; currentUrl: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentUrl);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    if (!TYPES.includes(file.type)) return void toast.error("Format poster harus JPG, PNG, atau WEBP.");
    if (file.size > MAX) return void toast.error("Ukuran poster maksimal 2 MB. Kompres gambar, lalu unggah ulang.");
    setBusy(true);
    try {
      const res = await createPosterUploadAction(eventId, file.type, file.size);
      if ("error" in res) throw new Error(res.error);
      const put = await fetch(res.url, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!put.ok) throw new Error(`Upload ke storage gagal (HTTP ${put.status}).`);
      const saved = await setPosterAction(eventId, res.key);
      if ("error" in saved && saved.error) throw new Error(saved.error);
      setPreview(URL.createObjectURL(file));
      toast.success("Poster diperbarui");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload gagal");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const pick = () => input.current?.click();

  return (
    <div
      className="grid gap-3"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f) upload(f);
      }}
    >
      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        className="hidden"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
      {preview ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Poster event" className="aspect-video w-full rounded-lg border-2 object-cover" />
          <Button variant="outline" onClick={pick} disabled={busy}>
            {busy ? <Spinner data-icon="inline-start" /> : <ImageUpIcon data-icon="inline-start" />}
            Ganti poster
          </Button>
        </>
      ) : (
        <Empty className="border-2 border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ImageUpIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada poster</EmptyTitle>
            <EmptyDescription>JPG, PNG, atau WEBP, maks 2 MB.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={pick} disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              Pilih gambar
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </div>
  );
}

export function StatusControls({
  eventId,
  status,
  publicUrl,
}: {
  eventId: string;
  status: "draft" | "published";
  publicUrl: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const res = await setEventStatusAction(eventId, status === "published" ? "draft" : "published");
      toast.success(res.success);
      router.refresh();
    });

  return (
    <div className="grid gap-3">
      {status === "published" ? (
        <>
          <InputGroup>
            <InputGroupInput readOnly value={publicUrl} aria-label="Link pendaftaran" className="font-mono text-xs" />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                aria-label="Salin link"
                onClick={() => {
                  navigator.clipboard?.writeText(publicUrl);
                  toast.success("Link disalin");
                }}
              >
                <CopyIcon /> Salin
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <div className="flex flex-wrap gap-2">
            <ButtonLink variant="outline" href={publicUrl} target="_blank">
              <EyeIcon data-icon="inline-start" /> Lihat halaman publik
            </ButtonLink>
            <Button variant="ghost" onClick={toggle} disabled={pending}>
              {pending ? <Spinner data-icon="inline-start" /> : <EyeOffIcon data-icon="inline-start" />}
              Jadikan draf
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Event masih draf.</p>
          <Button size="lg" onClick={toggle} disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : <EyeIcon data-icon="inline-start" />}
            Publikasikan
          </Button>
        </>
      )}
    </div>
  );
}

export function DeleteEventButton({ eventId, title, registered }: { eventId: string; title: string; registered: number }) {
  const [pending, start] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <Trash2Icon data-icon="inline-start" /> Hapus event
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive text-white">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Hapus &ldquo;{title}&rdquo;?</AlertDialogTitle>
          <AlertDialogDescription>
            {registered > 0
              ? `${registered} data pendaftar dan riwayat check-in ikut terhapus. Tindakan ini tidak bisa dibatalkan.`
              : "Event ini belum punya pendaftar. Tindakan ini tidak bisa dibatalkan."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={pending} onClick={() => start(() => deleteEventAction(eventId))}>
            {pending && <Spinner data-icon="inline-start" />}
            Hapus event
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
