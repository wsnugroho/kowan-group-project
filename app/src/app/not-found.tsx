import { TicketXIcon } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { Logo } from "@/components/app/common";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-20">
      <Logo />
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TicketXIcon />
          </EmptyMedia>
          <EmptyTitle>Halaman tidak ditemukan</EmptyTitle>
          <EmptyDescription>Periksa kembali link-nya. Halaman ini mungkin sudah dihapus atau belum dibuka untuk publik.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <ButtonLink href="/">Ke beranda</ButtonLink>
        </EmptyContent>
      </Empty>
    </div>
  );
}
