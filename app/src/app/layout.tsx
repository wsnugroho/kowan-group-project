import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Big_Shoulders, Martian_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Judul: Big Shoulders (sumbu opsz → otomatis versi Display di ukuran besar).
// Teks: Atkinson Hyperlegible Next (0/O dan 1/l/I mudah dibedakan). Kode tiket: Martian Mono.
const heading = Big_Shoulders({ variable: "--font-big-shoulders", subsets: ["latin"], axes: ["opsz"] });
const sans = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin"] });
const mono = Martian_Mono({ variable: "--font-martian", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Warin: war tiket tanpa drama", template: "%s · Warin" },
  description:
    "Antrean virtual, tiket QR, dan check-in untuk event yang kuotanya selalu kurang. Kursinya rebutan, antreannya adil.",
};

export const viewport: Viewport = { themeColor: "#2340d9" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${sans.variable} ${heading.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
