import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { formatBRL } from "@/lib/format";
import { removerItem, excluirLote } from "@/app/actions/lotes";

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

  const total = batch.itens.reduce((s, i) => s + Number(i.valor), 0);
  const semTelefone = batch.itens.filter((i) => !i.numeroWhatsapp).length;

  async function descartar() {
    "use server";
    await excluirLote(id);
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-brand-soft bg-white px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-primary font-bold text-white">
            T
          </div>
          <div>
            <p className="font-semibold text-brand-ink">{tenant.nome}</p>
            <p className="text-xs text-brand-ink/60">Confirmação do lote</p>
          </div>
        </div>
        <Link
          href="/"
          className="rounded-lg border border-brand-soft px-3 py-1.5 text-sm font-medium text-brand-ink transition hover:bg-brand-soft/50"
        >
          ← Voltar à lista
        </Link>
      </header>

      <main className="mx-auto max-w-5xl p-6">
        <div className="mb-1 flex items-center gap-3">
          <h1 className="text-2xl font-semibold text-brand-ink">
            Revisar envio
          </h1>
          <span className="rounded-full bg-brand-soft px-3 py-0.5 text-xs font-medium text-brand-strong">
            {batch.status}
          </span>
        </div>
        <p className="mb-6 text-brand-ink/60">
          Confira os destinatários antes de disparar. Remova o que não deve ser
          enviado.
        </p>

        {/* Resumo */}
        <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-soft">
          <div>
            <p className="text-xs text-brand-ink/60">Itens</p>
            <p className="text-lg font-semibold text-brand-ink">
              {batch.itens.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-brand-ink/60">Total</p>
            <p className="text-lg font-semibold text-brand-ink">
              {formatBRL(total)}
            </p>
          </div>
          {semTelefone > 0 && (
            <div>
              <p className="text-xs text-brand-ink/60">Sem telefone</p>
              <p className="text-lg font-semibold text-red-600">{semTelefone}</p>
            </div>
          )}
        </div>

        {semTelefone > 0 && (
          <div className="mb-4 rounded-xl bg-tico-pele/30 px-4 py-3 text-sm text-brand-ink">
            ⚠️ {semTelefone} item(ns) sem telefone cadastrado na Omie — não serão
            enviados no disparo. Cadastre o telefone 1 do cliente ou remova o item.
          </div>
        )}

        {/* Itens */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-brand-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-brand-soft bg-brand-soft/30 text-left text-xs uppercase tracking-wide text-brand-ink/60">
                <th className="px-4 py-3">Cliente (cód.)</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Vencimento</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3">Destino (WhatsApp)</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {batch.itens.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-brand-soft/60 last:border-0"
                >
                  <td className="px-4 py-3 text-brand-ink">{item.codCliente}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-strong">
                      {item.tipoDoc || "—"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-brand-ink/80">
                    {item.vencimento || "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-brand-ink">
                    {formatBRL(Number(item.valor))}
                  </td>
                  <td className="px-4 py-3">
                    {item.numeroWhatsapp ? (
                      <span className="text-brand-ink/80">
                        {item.numeroWhatsapp}
                      </span>
                    ) : (
                      <span className="text-red-600">sem telefone</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <form action={removerItem.bind(null, item.id)}>
                      <button className="text-xs font-medium text-red-600 hover:underline">
                        Remover
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
              {batch.itens.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-brand-ink/50"
                  >
                    Lote vazio. Volte à lista e selecione os títulos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Ações */}
        <div className="mt-6 flex items-center justify-between">
          <form action={descartar}>
            <button className="text-sm font-medium text-red-600 hover:underline">
              Descartar lote
            </button>
          </form>

          <div className="flex items-center gap-3">
            <span className="text-sm text-brand-ink/60">
              Disparo entra na Fase 3
            </span>
            <button
              type="button"
              disabled
              title="O disparo real é implementado na Fase 3"
              className="cursor-not-allowed rounded-lg bg-brand-success px-5 py-2.5 text-sm font-semibold text-white opacity-40"
            >
              Disparar lote →
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
