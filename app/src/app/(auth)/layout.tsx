import { Logo } from "@/components/app/common";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-wrap">
      <aside className="flex flex-[1_1_420px] flex-col justify-between gap-10 border-b-2 bg-primary p-8 text-primary-foreground sm:p-12 lg:border-r-2 lg:border-b-0">
        <Logo className="text-primary-foreground [&_svg]:size-10" />
        <div className="grid gap-4">
          <p className="font-heading text-6xl leading-[0.9] font-black sm:text-7xl">Satu akun, semua tiketmu.</p>
          <p className="max-w-[32ch] text-lg">Antre, ambil tiket, dan simpan QR-nya di satu tempat.</p>
        </div>
        <span className="w-fit -rotate-3 rounded-lg border-2 border-foreground bg-ticket px-4 py-3 font-bold text-ticket-foreground shadow-brutal">
          Antre tenang, tiket aman.
        </span>
      </aside>
      <main className="flex flex-[999_1_480px] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
