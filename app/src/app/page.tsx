import {
  ActivityIcon,
  CheckIcon,
  ListOrderedIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  TicketCheckIcon,
  UserRoundCheckIcon,
} from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { SiteHeader } from "@/components/app/site-header";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getSession, getTenant } from "@/lib/tenant";

const STEPS = [
  { title: "Pasang jam buka", text: "Pilih jam dan kuota. Halaman eventmu langsung berubah jadi hitung mundur." },
  { title: "Semua antre, tanpa serobot", text: "Begitu jam buka, setiap akun dapat satu nomor. Refresh berkali-kali tidak mengubah apa pun." },
  { title: "Giliran berarti kursi", text: "Saat giliran tiba, satu kursi sudah ditahan. Lima menit cukup untuk ambil tiket." },
  { title: "Scan, masuk, selesai", text: "Kamera HP panitia jadi scanner. Tiket yang sudah dipakai langsung ketahuan." },
];

const FEATURES = [
  { icon: ListOrderedIcon, title: "Antrean virtual", text: "Ribuan orang menunggu dengan tertib, lengkap dengan posisi dan perkiraan waktu yang terus bergerak." },
  { icon: ShieldCheckIcon, title: "Kursi dijamin saat giliran", text: "Tidak ada lagi drama \"tadi masih ada\". Yang dapat giliran tidak akan kehabisan di langkah terakhir." },
  { icon: TicketCheckIcon, title: "Tidak ada kursi ganda", text: "Ribuan klik di detik yang sama, kursi terakhir tetap jatuh ke satu orang." },
  { icon: UserRoundCheckIcon, title: "Satu akun, satu tiket", text: "Satu akun cuma dapat satu tiket per event. Memborong kuota jadi jauh lebih sulit." },
  { icon: ActivityIcon, title: "Pantauan langsung", text: "Lihat antrean bergerak detik demi detik. Ada masalah? Jeda dengan satu klik." },
  { icon: QrCodeIcon, title: "Check-in dan rekap", text: "Kamera HP jadi scanner. Rekap kehadiran tinggal ekspor ke CSV." },
];

const FAQ = [
  { q: "Bagaimana urutan antrean ditentukan?", a: "Siapa cepat, dia dapat. Tombol Masuk antrean terkunci untuk semua orang sampai jam buka, jadi tidak ada yang bisa curi start." },
  { q: "Bagaimana jika halaman antrean tertutup atau HP mati?", a: "Tidak masalah. Posisimu tersimpan di akun dan bisa dilanjutkan dari perangkat mana pun." },
  { q: "Berapa lama kursi dipegang saat giliran tiba?", a: "5 menit. Lewat dari itu, kursinya pindah ke orang berikutnya." },
  { q: "Bisakah satu akun mendapat lebih dari satu tiket?", a: "Tidak. Satu akun, satu tiket per event. Adil untuk semua." },
  { q: "Apakah Warin berbayar?", a: "Tidak. Warin gratis untuk penyelenggara, dan semua tiket gratis untuk peserta." },
  { q: "Apakah perlu menginstal aplikasi?", a: "Tidak. Semuanya berjalan di browser HP." },
];

const STATS = [
  { n: "688", label: "mengantre", cls: "" },
  { n: "12", label: "memegang kursi", cls: "text-ticket" },
  { n: "88", label: "sudah dapat tiket", cls: "text-success-soft" },
  { n: "0", label: "kursi dobel", cls: "" },
];

export default async function Home() {
  const session = await getSession();
  const tenant = session ? await getTenant() : null;
  const start = !session ? "/sign-up?next=/onboarding" : tenant ? "/dashboard" : "/onboarding";

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader landing />

      <main className="flex-1">
        <section className="bg-[radial-gradient(#14141424_1.2px,transparent_1.2px)] bg-size-[14px_14px]">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 py-14 sm:py-20 lg:grid-cols-[1.2fr_1fr]">
            <div className="grid justify-items-start gap-6">
              <Badge variant="secondary" className="h-7 bg-ticket px-3 text-sm">War tiket tanpa drama</Badge>
              <h1 className="text-7xl leading-[0.9] sm:text-8xl lg:text-[6.5rem]">
                Kursinya
                <br />
                rebutan.
                <br />
                <span className="text-primary">Antreannya adil.</span>
              </h1>
              <p className="max-w-[36ch] text-xl text-muted-foreground">
                Ribuan orang menekan tombol di detik yang sama, dan eventmu tetap tenang. Warin menahan mereka di ruang
                tunggu, melepasnya bergiliran, dan memastikan yang dapat giliran pasti dapat kursi.
              </p>
              <div className="flex flex-wrap gap-3">
                <ButtonLink size="lg" href={start}>Buat event gratis</ButtonLink>
                <ButtonLink size="lg" variant="outline" href="#cara">Lihat alur antrean</ButtonLink>
              </div>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 font-bold">
                {["Gratis dipakai", "Tanpa instal aplikasi", "Nol kursi dobel"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <CheckIcon className="size-5 text-success" strokeWidth={3} /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <QueueMock />
          </div>
        </section>

        <section id="cara" className="scroll-mt-4 border-t-2 bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16">
            <h2 className="text-5xl sm:text-6xl">Satu link, dari war sampai pintu masuk</h2>
            <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="grid content-start gap-2 rounded-xl border-2 bg-background p-6">
                  <span className="font-heading text-6xl leading-none font-black text-primary">0{i + 1}</span>
                  <h3 className="font-sans text-xl leading-snug font-bold">{s.title}</h3>
                  <p className="text-muted-foreground">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-y-2 bg-foreground text-background">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 lg:grid-cols-[1.2fr_1fr]">
            <div className="grid gap-4">
              <span className="font-mono font-bold tracking-widest text-ticket">10.00.00 WIB</span>
              <h2 className="text-5xl sm:text-6xl">Yang menang yang duluan antre, bukan yang paling sering refresh</h2>
              <p className="text-lg text-background/80">
                Kamu atur kecepatannya, Warin jaga sisanya. Antrean tidak pernah melepas orang melebihi sisa kursi, jadi
                yang dapat giliran pasti kebagian.
              </p>
            </div>
            <ul className="grid grid-cols-2 gap-4">
              {STATS.map((s) => (
                <li key={s.label} className="grid gap-1 rounded-xl border-2 border-background p-5">
                  <span className={`font-heading text-6xl leading-none font-black tabular-nums ${s.cls}`}>{s.n}</span>
                  <span className="font-bold">{s.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="fitur" className="mx-auto grid max-w-6xl scroll-mt-4 gap-8 px-4 py-16">
          <div className="grid gap-2">
            <h2 className="text-5xl sm:text-6xl">Dibuat untuk lima menit paling ramai</h2>
            <p className="text-lg text-muted-foreground">Momen paling kacau di event populer, sekarang jadi urusan Warin.</p>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <Card className="h-full gap-3 p-6">
                  <span className="grid size-12 place-items-center rounded-lg border-2 bg-ticket">
                    <f.icon className="size-6" />
                  </span>
                  <h3 className="font-sans text-xl leading-snug font-bold">{f.title}</h3>
                  <p className="text-muted-foreground">{f.text}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section id="faq" className="scroll-mt-4 border-t-2 bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 lg:grid-cols-[1fr_1.6fr]">
            <h2 className="text-5xl sm:text-6xl">Pertanyaan umum</h2>
            <Card className="gap-0 bg-background py-0">
              <Accordion>
                {FAQ.map((f) => (
                  <AccordionItem key={f.q} value={f.q}>
                    <AccordionTrigger>{f.q}</AccordionTrigger>
                    <AccordionContent>{f.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Card>
          </div>
        </section>

        <section className="border-t-2 bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-8 px-4 py-16">
            <div className="grid gap-3">
              <p className="font-heading text-6xl leading-[0.9] font-black sm:text-7xl">
                Event berikutnya pasti ramai.
                <br />
                Serahkan antreannya ke Warin.
              </p>
              <p className="text-lg">Gratis, tanpa instal, siap dalam hitungan menit.</p>
            </div>
            <ButtonLink size="lg" variant="secondary" href={start}>
              Buat event gratis
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t-2 bg-foreground text-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6">
          <span className="font-heading text-3xl font-black">Warin</span>
          <span className="text-sm">Prototipe untuk mata kuliah Komputasi Awan, Fasilkom UI 2026.</span>
        </div>
      </footer>
    </div>
  );
}

/** Ruang tunggu contoh, versi statis dari halaman antrean sungguhan. */
function QueueMock() {
  return (
    <div className="relative mx-auto w-full max-w-[340px] -rotate-2 py-6">
      <Card className="gap-0 overflow-hidden py-0 shadow-[8px_8px_0_0_var(--foreground)]">
        <div className="bg-foreground px-4 py-3 text-background">
          <span className="font-heading text-2xl font-black">Ruang tunggu</span>
        </div>
        <div className="grid gap-4 p-5">
          <span className="font-bold text-muted-foreground">Seminar Karier Cloud 2026</span>
          <div>
            <div className="text-sm font-bold tracking-widest text-muted-foreground uppercase">Posisimu</div>
            <div className="font-heading text-[6.5rem] leading-[0.85] font-black text-primary">#312</div>
          </div>
          <Progress value={33} aria-label="Progres antrean" />
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border-2 px-3 py-2">
              <div className="font-heading text-3xl leading-none font-black">211</div>
              <div className="text-sm text-muted-foreground">di depanmu</div>
            </div>
            <div className="rounded-lg border-2 px-3 py-2">
              <div className="font-heading text-3xl leading-none font-black">±5 mnt</div>
              <div className="text-sm text-muted-foreground">perkiraan</div>
            </div>
          </div>
        </div>
      </Card>
      <div
        aria-hidden
        className="absolute -right-2 -bottom-2 rotate-6 rounded-xl border-2 bg-ticket px-4 py-1 font-heading text-4xl font-black shadow-brutal sm:-right-6"
      >
        Giliranmu!
      </div>
    </div>
  );
}
