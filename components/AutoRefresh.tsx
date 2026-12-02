"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Recarrega os dados do servidor em intervalo fixo (acompanhamento ao vivo). */
export function AutoRefresh({ intervalMs = 4000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(t);
  }, [router, intervalMs]);
  return null;
}
