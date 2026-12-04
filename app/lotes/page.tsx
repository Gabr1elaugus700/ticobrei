import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { formatBRL } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { EnviadosRecentes, type LoteResumo } from "@/components/EnviadosRecentes";

export const dynamic = "force-dynamic";

export default async function HistoricoPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const lotesRaw = await prisma.sendBatch.findMany({
    where: { tenantId: tenant.id },
    orderBy: { criadoEm: "desc" },
    take: 50,
    include: { itens: { select: { valor: true, status: true } } },
  });

  const lotes: LoteResumo[] = lotesRaw.map((l) => ({
    id: l.id,
    criadoEm: l.criadoEm,
    status: l.status,
    itens: l.itens.length,
    enviados: l.itens.filter((i) => i.status === "enviado").length,
    erros: l.itens.filter((i) => i.status === "erro").length,
    total: l.itens.reduce((s, i) => s + Number(i.valor), 0),
  }));

  const totalGeral = lotes.reduce((s, l) => s + l.total, 0);
  const totalCobrancas = lotes.reduce((s, l) => s + l.itens, 0);

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="historico"
      />

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
              Histórico de envios
            </h1>
            <p className="mt-1 text-[14px] text-muted">
              Lotes criados pelo escritório, dos mais recentes aos mais antigos.
            </p>
          </div>
          {lotes.length > 0 && (
            <div className="flex gap-8">
              <div>
                <p className="text-[12px] text-muted">Lotes</p>
                <p className="font-display text-[20px] font-semibold text-ink tnum">
                  {lotes.length}
                </p>
              </div>
              <div>
                <p className="text-[12px] text-muted">Cobranças</p>
                <p className="font-display text-[20px] font-semibold text-ink tnum">
                  {totalCobrancas}
                </p>
              </div>
              <div>
                <p className="text-[12px] text-muted">Valor total</p>
                <p className="font-display text-[20px] font-semibold text-ink tnum">
                  {formatBRL(totalGeral)}
                </p>
              </div>
            </div>
          )}
        </div>

        <EnviadosRecentes lotes={lotes} />
      </main>
    </div>
  );
}
