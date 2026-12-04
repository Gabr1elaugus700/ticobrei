import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { removerItem, excluirLote } from "@/app/actions/lotes";
import { DispararButton } from "@/components/DispararButton";
import { ReenviarButton } from "@/components/ReenviarButton";
import { LoteView, type LoteItemView } from "@/components/LoteView";

export const dynamic = "force-dynamic";

export default async function LotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { id } = await params;
  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const batch = await prisma.sendBatch.findUnique({
    where: { id },
    include: { itens: { orderBy: { codCliente: "asc" } } },
  });
  if (!batch || batch.tenantId !== tenant.id) notFound();

  const itens: LoteItemView[] = batch.itens.map((i) => ({
    id: i.id,
    codCliente: i.codCliente,
    contato: i.contato,
    tipoDoc: i.tipoDoc,
    vencimento: i.vencimento,
    valor: Number(i.valor),
    numeroWhatsapp: i.numeroWhatsapp,
    status: i.status,
    erroMsg: i.erroMsg,
  }));

  const erros = itens.filter((i) => i.status === "erro").length;

  async function descartar() {
    "use server";
    await excluirLote(id);
  }

  return (
    <LoteView
      tenantNome={tenant.nome}
      status={batch.status}
      itens={itens}
      autoRefresh
      botaoRemover={(itemId) => (
        <form action={removerItem.bind(null, itemId)}>
          <button className="text-[13px] font-medium text-overdue transition hover:text-overdue/80 hover:underline">
            Remover
          </button>
        </form>
      )}
      slotDescartar={
        <form action={descartar}>
          <button className="text-sm font-medium text-overdue transition hover:text-overdue/80 hover:underline">
            Descartar lote
          </button>
        </form>
      }
      slotDisparar={
        <DispararButton batchId={batch.id} disabled={itens.length === 0} />
      }
      slotReenviar={
        batch.status === "concluido" && erros > 0 ? (
          <ReenviarButton batchId={batch.id} />
        ) : undefined
      }
    />
  );
}
