"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import {
  salvarConfig,
  registrarWebhookClicksign,
  gerarUrlWebhookOmie,
} from "@/app/actions/tenant";
import { CampoMensagem } from "@/components/CampoMensagem";
import { mensagemSchema } from "@/lib/migracao/dados";
import { VARIAVEIS_MIGRACAO } from "@/lib/migracao/mensagem";

type TenantData = {
  nome: string;
  slug: string;
  evolutionBaseUrl: string;
  evolutionInstance: string;
  whatsappAdmin: string;
  corPrimaria: string;
  mensagemTemplate: string;
  migracaoMensagem: string | null; // nulo: escritório sem migração contábil
  loteDoDia: boolean;
  temWebhookOmie: boolean;
  clicksignAmbiente: string;
  omieContratoCodServico: string;
  omieContratoContaCorrente: string;
  omieContratoCategoria: string;
  omieContratoTipoVencimento: string;
};

const field =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/12";
const label = "mb-1.5 block text-[13px] font-semibold text-ink";
const hint = "mt-1.5 text-[12px] text-muted";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Salvando…" : "Salvar configurações"}
    </button>
  );
}

/** Uma linha de seção: título + descrição à esquerda, campos à direita. */
function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-5 border-t border-line pt-8 md:grid-cols-[260px_1fr] md:gap-10">
      <div className="md:pt-1">
        <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{desc}</p>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        {children}
      </div>
    </section>
  );
}

/** Gera a URL do webhook da Omie, exibida só nesta vez. */
function WebhookOmie({ jaExiste }: { jaExiste: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  const [pending, startTransition] = useTransition();
  const existe = jaExiste || url != null;

  function gerar() {
    if (
      existe &&
      !window.confirm(
        "A URL atual vai parar de funcionar. Será preciso cadastrar a nova na Omie. Continuar?"
      )
    ) {
      return;
    }
    setErro(false);
    startTransition(async () => {
      try {
        setUrl(await gerarUrlWebhookOmie());
      } catch {
        setErro(true);
      }
    });
  }

  return (
    <div className="border-t border-line pt-4">
      <button
        type="button"
        onClick={gerar}
        disabled={pending}
        className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:bg-canvas disabled:opacity-60"
      >
        {pending ? "Gerando…" : existe ? "Gerar nova URL" : "Gerar URL do webhook"}
      </button>
      {url ? (
        <div className="mt-4">
          <label className={label} htmlFor="urlWebhookOmie">
            URL do webhook
          </label>
          <input
            id="urlWebhookOmie"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
            className={`${field} tnum`}
          />
          <p className={hint}>
            Copie agora e cadastre na Omie. Por segurança, ela não será exibida
            de novo.
          </p>
        </div>
      ) : (
        <p className={hint}>
          {existe
            ? "Já existe uma URL ativa. Gere outra só se precisar trocá-la."
            : "Cadastre a URL gerada nos webhooks do aplicativo na Omie."}
        </p>
      )}
      {erro && (
        <p className="mt-1.5 text-[12px] font-medium text-overdue" role="alert">
          Não foi possível gerar a URL. Tente de novo.
        </p>
      )}
    </div>
  );
}

export function ConfigForm({
  tenant,
  saved,
  savedWebhook = false,
}: {
  tenant: TenantData;
  saved: boolean;
  savedWebhook?: boolean;
}) {
  const [cor, setCor] = useState(tenant.corPrimaria || "#4B3BEB");
  const [dirty, setDirty] = useState(false);

  return (
    <form action={salvarConfig} onChange={() => setDirty(true)} className="pb-28">
      {saved && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-received/20 bg-received/10 px-4 py-3 text-sm font-medium text-received">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="m5 13 4 4L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {savedWebhook
            ? "Webhook registrado na ClickSign e segredo salvo."
            : "Configurações salvas."}
        </div>
      )}

      <div className="space-y-8">
        {/* Identidade */}
        <section className="grid gap-5 md:grid-cols-[260px_1fr] md:gap-10">
          <div className="md:pt-1">
            <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em] text-ink">
              Identidade
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Como o escritório aparece no portal.
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <label className={label} htmlFor="nome">
              Nome do escritório
            </label>
            <input id="nome" name="nome" defaultValue={tenant.nome} className={field} />
          </div>
        </section>

        {/* Omie */}
        <Section
          title="Omie"
          desc="Chaves da API usadas para ler os títulos a receber. Deixe em branco para manter as atuais."
        >
          <div className="space-y-5">
            <div>
              <label className={label} htmlFor="omieAppKey">App Key</label>
              <input
                id="omieAppKey"
                name="omieAppKey"
                type="password"
                autoComplete="off"
                placeholder="•••••••• — mantém a atual"
                className={field}
              />
            </div>
            <div>
              <label className={label} htmlFor="omieAppSecret">App Secret</label>
              <input
                id="omieAppSecret"
                name="omieAppSecret"
                type="password"
                autoComplete="off"
                placeholder="•••••••• — mantém a atual"
                className={field}
              />
            </div>
          </div>
        </Section>

        {/* Lote do dia */}
        <Section
          title="Lote do dia"
          desc="A Omie avisa o portal quando um título é faturado. Nesta fase, os avisos são apenas registrados: nenhum lote é montado e nada é enviado."
        >
          <div className="space-y-5">
            <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
              <input
                type="checkbox"
                name="loteDoDia"
                defaultChecked={tenant.loteDoDia}
                className="h-4 w-4 accent-brand"
              />
              Receber avisos de faturamento da Omie
            </label>
            <WebhookOmie jaExiste={tenant.temWebhookOmie} />
            <Link
              href="/config/avisos-omie"
              className="inline-block text-sm font-semibold text-brand-strong hover:underline"
            >
              Ver avisos recebidos
            </Link>
          </div>
        </Section>

        {/* Evolution */}
        <Section
          title="WhatsApp"
          desc="Conexão com a Evolution API, por onde as cobranças são enviadas."
        >
          <div className="space-y-5">
            <div>
              <label className={label} htmlFor="evolutionBaseUrl">Base URL</label>
              <input
                id="evolutionBaseUrl"
                name="evolutionBaseUrl"
                defaultValue={tenant.evolutionBaseUrl}
                placeholder="https://api.exemplo.com.br"
                className={`${field} tnum`}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="evolutionInstance">Instância</label>
                <input
                  id="evolutionInstance"
                  readOnly
                  value={tenant.evolutionInstance}
                  className={`${field} bg-canvas text-muted`}
                />
                {tenant.evolutionInstance !== tenant.slug && (
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px] text-ink">
                    <input type="checkbox" name="instanciaPadrao" className="h-4 w-4 accent-brand" />
                    Mudar para o nome padrão: {tenant.slug}
                  </label>
                )}
              </div>
              <div>
                <label className={label} htmlFor="evolutionApiKey">API Key</label>
                <input
                  id="evolutionApiKey"
                  name="evolutionApiKey"
                  type="password"
                  autoComplete="off"
                  placeholder="•••••••• — mantém a atual"
                  className={field}
                />
              </div>
            </div>
            <div>
              <label className={label} htmlFor="whatsappAdmin">
                WhatsApp para avisos de erro
              </label>
              <input
                id="whatsappAdmin"
                name="whatsappAdmin"
                defaultValue={tenant.whatsappAdmin}
                placeholder="5544999999999"
                className={`${field} tnum`}
              />
              <p className={hint}>
                Recebe um aviso quando alguma cobrança falha. Formato: país + DDD +
                número, só dígitos.
              </p>
            </div>
          </div>
        </Section>

        {/* ClickSign */}
        <Section
          title="ClickSign"
          desc="Assinatura eletrônica do contrato. Token e segredo do webhook são cifrados; deixe em branco para manter os atuais."
        >
          <div className="space-y-5">
            <div>
              <label className={label} htmlFor="clicksignToken">Access token</label>
              <input
                id="clicksignToken"
                name="clicksignToken"
                type="password"
                autoComplete="off"
                placeholder="•••••••• — mantém o atual"
                className={field}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="clicksignAmbiente">Ambiente</label>
                <select
                  id="clicksignAmbiente"
                  name="clicksignAmbiente"
                  defaultValue={tenant.clicksignAmbiente || "sandbox"}
                  className={field}
                >
                  <option value="sandbox">Sandbox (teste)</option>
                  <option value="producao">Produção</option>
                </select>
              </div>
              <div>
                <label className={label} htmlFor="clicksignWebhookSecret">
                  Segredo do webhook (HMAC)
                </label>
                <input
                  id="clicksignWebhookSecret"
                  name="clicksignWebhookSecret"
                  type="password"
                  autoComplete="off"
                  placeholder="•••••••• — mantém o atual"
                  className={field}
                />
              </div>
            </div>
            <p className={hint}>
              O webhook deve apontar para{" "}
              <span className="tnum">https://portal.garbai.com.br/api/clicksign/webhook</span>.
              O segredo é o valor devolvido pela ClickSign ao cadastrar o webhook.
              Sandbox e produção têm tokens diferentes: ao trocar o ambiente,
              informe o token do novo ambiente e registre o webhook de novo.
            </p>
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button
                type="submit"
                formAction={registrarWebhookClicksign}
                className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:bg-canvas"
              >
                Registrar webhook na ClickSign
              </button>
              <span className="text-[12px] text-muted">
                Cadastra o webhook na conta e preenche o segredo automaticamente.
                Salve o token antes.
              </span>
            </div>
          </div>
        </Section>

        {/* Contrato de Serviço (Omie) */}
        <Section
          title="Contrato de Serviço (Omie)"
          desc="O molde usado para criar o contrato recorrente na Omie após a assinatura. Valores fornecidos pelo escritório."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="omieContratoCodServico">
                Código do serviço (nCodServico)
              </label>
              <input
                id="omieContratoCodServico"
                name="omieContratoCodServico"
                defaultValue={tenant.omieContratoCodServico}
                className={`${field} tnum`}
              />
            </div>
            <div>
              <label className={label} htmlFor="omieContratoContaCorrente">
                Conta corrente
              </label>
              <input
                id="omieContratoContaCorrente"
                name="omieContratoContaCorrente"
                defaultValue={tenant.omieContratoContaCorrente}
                className={`${field} tnum`}
              />
            </div>
            <div>
              <label className={label} htmlFor="omieContratoCategoria">
                Categoria
              </label>
              <input
                id="omieContratoCategoria"
                name="omieContratoCategoria"
                defaultValue={tenant.omieContratoCategoria}
                className={field}
              />
            </div>
            <div>
              <label className={label} htmlFor="omieContratoTipoVencimento">
                Tipo de vencimento
              </label>
              <input
                id="omieContratoTipoVencimento"
                name="omieContratoTipoVencimento"
                defaultValue={tenant.omieContratoTipoVencimento}
                className={field}
              />
            </div>
          </div>
        </Section>

        {/* Marca */}
        <Section
          title="Marca"
          desc="A cor de destaque aplicada aos botões e links do portal."
        >
          <label className={label} htmlFor="corHex">Cor primária</label>
          <div className="flex items-center gap-3">
            <label
              className="relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-line shadow-sm"
              style={{ background: cor }}
              aria-label="Escolher cor"
            >
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(cor) ? cor : "#4B3BEB"}
                onChange={(e) => setCor(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
            <input
              id="corHex"
              name="corPrimaria"
              value={cor}
              onChange={(e) => setCor(e.target.value)}
              className={`${field} max-w-[160px] font-display tnum uppercase`}
              spellCheck={false}
            />
          </div>
        </Section>

        {/* Mensagem */}
        <Section
          title="Mensagem"
          desc="O texto enviado ao cliente junto do boleto ou PIX. Toque numa variável para inseri-la."
        >
          <CampoMensagem
            name="mensagemTemplate"
            rotulo="Mensagem enviada ao cliente"
            variaveis={["{contato}", "{valor}", "{vencimento}"]}
            defaultValue={tenant.mensagemTemplate}
            rows={9}
            dica="As variáveis são trocadas pelos dados reais de cada cliente no envio."
            onInserir={() => setDirty(true)}
          />
        </Section>

        {/* Mensagem da migração contábil */}
        {tenant.migracaoMensagem !== null && (
          <Section
            title="Mensagem da migração contábil"
            desc="O texto padrão enviado ao cliente com o Termo de Transferência e a Notificação de Encerramento. Pode ser ajustado em cada contrato."
          >
            <CampoMensagem
              name="migracaoMensagem"
              rotulo="Mensagem enviada com os documentos"
              variaveis={VARIAVEIS_MIGRACAO}
              defaultValue={tenant.migracaoMensagem}
              rows={7}
              dica="{contato} e {telefone} são do contato na Orien."
              onInserir={() => setDirty(true)}
              validar={(v) => {
                const r = mensagemSchema.safeParse(v);
                return r.success ? "" : r.error.issues[0].message;
              }}
            />
          </Section>
        )}
      </div>

      {/* Barra de salvar */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-5 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-[14px] border border-line bg-ink px-5 py-3.5 text-white shadow-bar">
          <span className="text-[13.5px] text-white/70">
            {dirty ? (
              <>
                <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-soon align-middle" />
                Alterações não salvas
              </>
            ) : (
              "Tudo salvo neste escritório."
            )}
          </span>
          <SaveButton />
        </div>
      </div>
    </form>
  );
}
