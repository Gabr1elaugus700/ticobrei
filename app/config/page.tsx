import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";
import { salvarConfig } from "@/app/actions/tenant";

export const dynamic = "force-dynamic";

const campoCls =
  "w-full rounded-lg border border-brand-soft px-3 py-2 text-sm outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20";
const labelCls = "mb-1 block text-sm font-medium text-brand-ink";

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

      <main className="mx-auto max-w-2xl p-6">
        <h1 className="mb-1 text-2xl font-semibold text-brand-ink">
          Configurações do escritório
        </h1>
        <p className="mb-6 text-brand-ink/60">
          Credenciais, mensagem e marca deste escritório.
        </p>

        {!podeConfig ? (
          <div className="rounded-xl bg-tico-pele/30 px-4 py-3 text-sm text-brand-ink">
            Você não tem permissão para alterar as configurações. Fale com o
            administrador do escritório.
          </div>
        ) : (
          <form action={salvarConfig} className="space-y-6">
            {ok && (
              <div className="rounded-lg bg-brand-soft px-4 py-2 text-sm text-brand-strong">
                ✔ Configurações salvas.
              </div>
            )}

            <div>
              <label className={labelCls}>Nome do escritório</label>
              <input name="nome" defaultValue={tenant.nome} className={campoCls} />
            </div>

            <fieldset className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-soft">
              <legend className="px-1 text-sm font-semibold text-brand-ink">
                Omie
              </legend>
              <p className="text-xs text-brand-ink/50">
                Deixe em branco para manter a chave atual. Preencha só para
                trocar.
              </p>
              <div>
                <label className={labelCls}>App Key</label>
                <input
                  name="omieAppKey"
                  type="password"
                  autoComplete="off"
                  placeholder="••••••••  (mantém a atual)"
                  className={campoCls}
                />
              </div>
              <div>
                <label className={labelCls}>App Secret</label>
                <input
                  name="omieAppSecret"
                  type="password"
                  autoComplete="off"
                  placeholder="••••••••  (mantém a atual)"
                  className={campoCls}
                />
              </div>
            </fieldset>

            <fieldset className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-soft">
              <legend className="px-1 text-sm font-semibold text-brand-ink">
                Evolution (WhatsApp)
              </legend>
              <div>
                <label className={labelCls}>Base URL</label>
                <input
                  name="evolutionBaseUrl"
                  defaultValue={tenant.evolutionBaseUrl}
                  className={campoCls}
                />
              </div>
              <div>
                <label className={labelCls}>Instância</label>
                <input
                  name="evolutionInstance"
                  defaultValue={tenant.evolutionInstance}
                  className={campoCls}
                />
              </div>
              <div>
                <label className={labelCls}>API Key</label>
                <input
                  name="evolutionApiKey"
                  type="password"
                  autoComplete="off"
                  placeholder="••••••••  (mantém a atual)"
                  className={campoCls}
                />
              </div>
            </fieldset>

            <div>
              <label className={labelCls}>WhatsApp para avisos de erro</label>
              <input
                name="whatsappAdmin"
                defaultValue={tenant.whatsappAdmin ?? ""}
                placeholder="5544999999999"
                className={campoCls}
              />
            </div>

            <div>
              <label className={labelCls}>Cor primária (hex)</label>
              <input
                name="corPrimaria"
                defaultValue={tenant.corPrimaria}
                className={campoCls}
              />
            </div>

            <div>
              <label className={labelCls}>Mensagem enviada ao cliente</label>
              <textarea
                name="mensagemTemplate"
                defaultValue={tenant.mensagemTemplate}
                rows={10}
                className={`${campoCls} font-mono text-xs`}
              />
              <p className="mt-1 text-xs text-brand-ink/50">
                Variáveis: <code>{"{contato}"}</code>, <code>{"{valor}"}</code>,{" "}
                <code>{"{vencimento}"}</code>.
              </p>
            </div>

            <button
              type="submit"
              className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
            >
              Salvar configurações
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
