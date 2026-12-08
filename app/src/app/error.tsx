"use client";

import { TriangleAlertIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { Logo } from "@/components/app/common";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-20">
      <Logo />
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon" className="bg-destructive text-white">
            <TriangleAlertIcon />
          </EmptyMedia>
          <EmptyTitle>Terjadi kesalahan</EmptyTitle>
          <EmptyDescription>Halaman ini gagal dimuat. Coba muat ulang, datamu tidak berubah.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button onClick={reset}>Coba lagi</Button>
          <ButtonLink href="/" variant="outline">
            Ke beranda
          </ButtonLink>
        </EmptyContent>
      </Empty>
    </div>
  );
}
