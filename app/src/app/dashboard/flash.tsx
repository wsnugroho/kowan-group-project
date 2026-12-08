"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const MESSAGES: Record<string, [type: "success" | "error", text: string]> = {
  deleted: ["success", "Event dihapus"],
  created: ["success", "Event dibuat. Tambahkan poster, lalu buka pendaftaran."],
  joined: ["success", "Kamu sudah bergabung dengan tim"],
  forbidden: ["error", "Hanya Pemilik organisasi yang dapat melakukan tindakan ini"],
};

/** Menampilkan toast dari query string (?deleted=1 dst), lalu membersihkan URL. */
export function Flash() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const hit = Object.keys(MESSAGES).find((k) => params.has(k));
    if (!hit || shown.current === hit) return;
    shown.current = hit;
    const [type, text] = MESSAGES[hit];
    toast[type](text);
    router.replace(pathname, { scroll: false });
  }, [params, router, pathname]);
  return null;
}
