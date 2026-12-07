import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { removerItem, excluirLote } from "@/app/actions/lotes";
import { DispararButton } from "@/components/DispararButton";
import { ReenviarButton } from "@/components/ReenviarButton";
import { RetomarButton } from "@/components/RetomarButton";
import {
  LoteView,
  type LoteItemView,
  type LoteEventoView,
} from "@/components/LoteView";

export const dynamic = "force-dynamic";

// Sem heartbeat há mais que isto, um lote "enviando" é considerado travado
// (o delay máximo entre itens é 60s; damos folga para chamadas Omie/Evolution).
const HEARTBEAT_LIMITE_MS = 5 * 60 * 1000;

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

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
    include: {
      itens: { orderBy: { codCliente: "asc" } },
      eventos: { orderBy: { criadoEm: "asc" } },
    },
  });
  if (!batch || batch.tenantId !== tenant.id) notFound();

  const controle = tenant.controleLote;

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
  const incertos = itens.filter((i) => i.status === "incerto").length;

  const eventos: LoteEventoView[] = controle
    ? batch.eventos.map((e) => ({
        id: e.id,
        tipo: e.tipo,
        mensagem: e.mensagem,
        criadoEm: dataHora.format(e.criadoEm),
      }))
    : [];

  const travado =
    controle &&
    batch.status === "enviando" &&
    batch.heartbeatEm != null &&
    Date.now() - batch.heartbeatEm.getTime() > HEARTBEAT_LIMITE_MS;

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
      controle={controle}
      totalItens={batch.totalItens}
      iniciadoEm={batch.iniciadoEm ? dataHora.format(batch.iniciadoEm) : null}
      concluidoEm={batch.concluidoEm ? dataHora.format(batch.concluidoEm) : null}
      travado={travado}
      eventos={eventos}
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
      slotRetomar={<RetomarButton batchId={batch.id} />}
      slotReenviar={
        batch.status === "concluido" && (erros > 0 || incertos > 0) ? (
          <ReenviarButton batchId={batch.id} />
        ) : undefined
      }
    />
  );
}
