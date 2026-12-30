import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";
import { temMigracao } from "@/lib/migracao/dados";
import { MENSAGEM_MIGRACAO_PADRAO } from "@/lib/migracao/mensagem";
import { ConfigForm } from "@/components/ConfigForm";

export const dynamic = "force-dynamic";

export default async function ConfigPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const podeConfig =
    user.role === "admin_escritorio" || user.role === "super_admin";
  const { ok } = await searchParams;

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="config"
      />

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="mb-8">
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
            Configurações
          </h1>
          <p className="mt-1 text-[14px] text-muted">
            Credenciais, marca e mensagem deste escritório.
          </p>
        </div>

        {!podeConfig ? (
          <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 8h.01M11 12h1v4h1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
              </svg>
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                Sem permissão para editar
              </p>
              <p className="mt-0.5 text-sm text-muted">
                Só o administrador do escritório pode alterar estas
                configurações. Fale com quem administra a conta.
              </p>
            </div>
          </div>
        ) : (
          <ConfigForm
            saved={ok === "1" || ok === "webhook"}
            savedWebhook={ok === "webhook"}
            tenant={{
              nome: tenant.nome,
              slug: tenant.slug,
              evolutionBaseUrl: tenant.evolutionBaseUrl,
              evolutionInstance: tenant.evolutionInstance,
              whatsappAdmin: tenant.whatsappAdmin ?? "",
              corPrimaria: tenant.corPrimaria,
              mensagemTemplate: tenant.mensagemTemplate,
              migracaoMensagem: temMigracao(tenant)
                ? (tenant.migracaoMensagem ?? MENSAGEM_MIGRACAO_PADRAO)
                : null,
              loteDoDia: tenant.loteDoDia,
              temWebhookOmie: tenant.omieWebhookTokenHash != null,
              clicksignAmbiente: tenant.clicksignAmbiente,
              omieContratoCodServico: tenant.omieContratoCodServico ?? "",
              omieContratoContaCorrente: tenant.omieContratoContaCorrente ?? "",
              omieContratoCategoria: tenant.omieContratoCategoria ?? "",
              omieContratoTipoVencimento: tenant.omieContratoTipoVencimento ?? "",
            }}
          />
        )}
      </main>
    </div>
  );
}
