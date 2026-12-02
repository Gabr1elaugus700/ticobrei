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
        if (!window.confirm("Reenviar os itens que falharam?")) return;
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
      className="rounded-lg bg-brand-success px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-40"
    >
      {isPending ? "Reenviando..." : "Reenviar com erro →"}
    </button>
  );
}
