import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";
import { formatBRL } from "@/lib/format";
import { statusOnboarding, TONE_CLS } from "@/lib/onboarding/status";

export const dynamic = "force-dynamic";

function dataBR(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export default async function OnboardingListPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const onboardings = await prisma.onboarding.findMany({
    where: { tenantId: tenant.id },
    orderBy: { criadoEm: "desc" },
    take: 100,
  });

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="onboarding"
      />

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
              Contratos
            </h1>
            <p className="mt-1 text-[14px] text-muted">
              Onboarding de clientes: contrato, assinatura e cadastro na Omie.
            </p>
          </div>
          <Link
            href="/onboarding/novo"
            className="shrink-0 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            Novo contrato
          </Link>
        </div>

        <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
                  <th className="px-4 py-3 pl-5">Contrato</th>
                  <th className="px-3 py-3">Cliente</th>
                  <th className="px-3 py-3 text-right">Honorário</th>
                  <th className="px-3 py-3">Criado</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {onboardings.map((o) => {
                  const st = statusOnboarding(o.status);
                  return (
                    <tr key={o.id} className="border-b border-line last:border-0 hover:bg-canvas/50">
                      <td className="px-4 py-3.5 pl-5">
                        <Link href={`/onboarding/${o.id}`} className="font-display font-semibold text-brand-strong tnum hover:underline">
                          {o.numero}
                        </Link>
                      </td>
                      <td className="px-3 py-3.5 text-ink">{o.razao}</td>
                      <td className="px-3 py-3.5 text-right font-display font-semibold text-ink tnum">
                        {formatBRL(Number(o.honorarios))}
                      </td>
                      <td className="px-3 py-3.5 text-muted tnum">{dataBR(o.criadoEm)}</td>
                      <td className="px-3 py-3.5">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLS[st.tone]}`}>
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {onboardings.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-16 text-center text-muted">
                      Nenhum contrato ainda. Clique em <strong>Novo contrato</strong> para começar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
