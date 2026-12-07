"use client";

import { useTransition } from "react";
import { reenviarErros } from "@/app/actions/lotes";

export function ReenviarButton({ batchId }: { batchId: string }) {
  const [isPending, start] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        if (!window.confirm("Reenviar os itens com erro e os incertos?")) return;
        start(async () => {
          try {
            await reenviarErros(batchId);
          } catch (e) {
            alert(
              "Falha ao reenviar: " +
                (e instanceof Error ? e.message : "erro desconhecido")
            );
          }
        });
      }}
      className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.6M20 5v6h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      {isPending ? "Reenviando…" : "Reenviar pendências"}
    </button>
  );
}
