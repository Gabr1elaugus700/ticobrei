import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";
import { OnboardingForm } from "@/components/OnboardingForm";
import { hojeInput } from "@/lib/format";
import { prazoSugerido, temMigracao } from "@/lib/migracao/dados";
import { MENSAGEM_MIGRACAO_PADRAO } from "@/lib/migracao/mensagem";
import { peekProximoNumeroContrato } from "@/lib/contrato/numero";

export const dynamic = "force-dynamic";

export default async function NovoOnboardingPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const numeroSugerido = await peekProximoNumeroContrato(
    tenant.id,
    new Date().getFullYear()
  );
  const clicksignConfigurado = Boolean(tenant.clicksignToken);

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="onboarding"
      />

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="mb-8">
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
            Novo contrato
          </h1>
          <p className="mt-1 text-[14px] text-muted">
            Preencha os dados do cliente e do contrato. Ao criar, geramos o PDF e
            enviamos para a assinatura do cliente no ClickSign.
          </p>
        </div>

        {!clicksignConfigurado && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-soon/20 bg-soon/5 px-4 py-3 text-sm text-ink">
            <svg className="mt-0.5 shrink-0 text-soon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>
              O ClickSign ainda não está configurado neste escritório. O contrato
              será criado, mas o envio para assinatura falhará até configurar o
              token em <strong>Config → ClickSign</strong>.
            </span>
          </div>
        )}

        <OnboardingForm
          numeroSugerido={numeroSugerido}
          migracao={
            temMigracao(tenant)
              ? {
                  prazo: prazoSugerido(hojeInput()),
                  mensagem: tenant.migracaoMensagem ?? MENSAGEM_MIGRACAO_PADRAO,
                }
              : undefined
          }
        />
      </main>
    </div>
  );
}
