import Link from "next/link";
import { SiteHeader } from "@/components/app/site-header";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-10">{children}</main>
      <footer className="border-t-2 py-5 text-center text-sm text-muted-foreground">
        Antrean & tiket oleh{" "}
        <Link href="/" className="font-bold text-foreground underline decoration-2 underline-offset-4 hover:text-primary">
          Warin
        </Link>
      </footer>
    </div>
  );
}
