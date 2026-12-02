import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { formatBRL } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";

export const dynamic = "force-dynamic";

const STATUS_LOTE: Record<string, string> = {
  rascunho: "bg-gray-100 text-gray-600",
  enviando: "bg-tico-pele/50 text-brand-ink",
  concluido: "bg-brand-soft text-brand-strong",
};

export default async function HistoricoPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const lotes = await prisma.sendBatch.findMany({
    where: { tenantId: tenant.id },
    orderBy: { criadoEm: "desc" },
    take: 50,
    include: { itens: { select: { valor: true, status: true } } },
  });

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="historico"
      />

      <main className="mx-auto max-w-5xl p-6">
        <h1 className="mb-1 text-2xl font-semibold text-brand-ink">
          Histórico de envios
        </h1>
        <p className="mb-6 text-brand-ink/60">
          Lotes criados pelo escritório, mais recentes primeiro.
        </p>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-brand-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-brand-soft bg-brand-soft/30 text-left text-xs uppercase tracking-wide text-brand-ink/60">
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Itens</th>
                <th className="px-4 py-3">Enviados</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {lotes.map((l) => {
                const total = l.itens.reduce((s, i) => s + Number(i.valor), 0);
                const enviados = l.itens.filter(
                  (i) => i.status === "enviado"
                ).length;
                return (
                  <tr
                    key={l.id}
                    className="border-b border-brand-soft/60 last:border-0"
                  >
                    <td className="px-4 py-3 text-brand-ink/80">
                      {l.criadoEm.toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          STATUS_LOTE[l.status] ?? "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-brand-ink/80">
                      {l.itens.length}
                    </td>
                    <td className="px-4 py-3 text-brand-strong">
                      {enviados}/{l.itens.length}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-brand-ink">
                      {formatBRL(total)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/lotes/${l.id}`}
                        className="text-xs font-medium text-brand-strong hover:underline"
                      >
                        ver →
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {lotes.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-brand-ink/50"
                  >
                    Nenhum lote ainda. Crie o primeiro na aba Boletos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
