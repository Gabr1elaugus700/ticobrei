"use client";

import { useTransition } from "react";
import { retomarLote } from "@/app/actions/lotes";

export function RetomarButton({ batchId }: { batchId: string }) {
  const [isPending, start] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        if (
          !window.confirm(
            "Retomar o envio deste lote? Itens interrompidos no meio ficarão como 'incerto' para você revisar; os pendentes continuam de onde parou."
          )
        )
          return;
        start(async () => {
          try {
            await retomarLote(batchId);
          } catch (e) {
            alert(
              "Falha ao retomar: " +
                (e instanceof Error ? e.message : "erro desconhecido")
            );
          }
        });
      }}
      className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-40"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.6M20 5v6h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      {isPending ? "Retomando…" : "Retomar envio"}
    </button>
  );
}
