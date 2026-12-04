"use client";

import { useActionState } from "react";
import { criarTenant } from "@/app/actions/admin";

const field =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/12";
const label = "mb-1.5 block text-[13px] font-semibold text-ink";

const DEFAULT_TEMPLATE = [
  "Olá, {contato}! Tudo bem? 😊",
  "",
  "Segue o boleto referente aos honorários contábeis:",
  "",
  "🔹 Valor: *R${valor}*",
  "🔹 Vencimento: *{vencimento}*",
  "",
  "Qualquer dúvida, estou à disposição!",
].join("\n");

function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-5 border-t border-line pt-8 md:grid-cols-[240px_1fr] md:gap-10">
      <div className="md:pt-1">
        <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{desc}</p>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">{children}</div>
    </section>
  );
}

export function NovoTenantForm() {
  const [erro, action, pending] = useActionState(criarTenant, null);

  return (
    <form action={action} className="pb-28">
      {erro && (
        <div className="mb-6 rounded-xl border border-overdue/20 bg-overdue/5 px-4 py-3 text-sm font-medium text-overdue">
          {erro}
        </div>
      )}

      <div className="space-y-8">
        {/* Identidade */}
        <section className="grid gap-5 md:grid-cols-[240px_1fr] md:gap-10">
          <div className="md:pt-1">
            <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em] text-ink">Identidade</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">Nome visível e o slug único do escritório.</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="nome">Nome do escritório</label>
                <input id="nome" name="nome" required className={field} />
              </div>
              <div>
                <label className={label} htmlFor="slug">Slug (identificador)</label>
                <input id="slug" name="slug" required placeholder="ex: orien" className={`${field} font-display`} />
              </div>
            </div>
          </div>
        </section>

        <Section title="Omie" desc="Chaves da API para ler os títulos a receber.">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="omieAppKey">App Key</label>
              <input id="omieAppKey" name="omieAppKey" required className={field} />
            </div>
            <div>
              <label className={label} htmlFor="omieAppSecret">App Secret</label>
              <input id="omieAppSecret" name="omieAppSecret" required className={field} />
            </div>
          </div>
        </Section>

        <Section title="WhatsApp" desc="Conexão com a Evolution API, por onde as cobranças saem.">
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="evolutionBaseUrl">Base URL</label>
                <input id="evolutionBaseUrl" name="evolutionBaseUrl" required defaultValue="https://api.garbai.com.br" className={`${field} tnum`} />
              </div>
              <div>
                <label className={label} htmlFor="evolutionInstance">Instância</label>
                <input id="evolutionInstance" name="evolutionInstance" required className={field} />
              </div>
            </div>
            <div>
              <label className={label} htmlFor="evolutionApiKey">API Key</label>
              <input id="evolutionApiKey" name="evolutionApiKey" required className={field} />
            </div>
          </div>
        </Section>

        <Section title="Marca e avisos" desc="Cor de destaque e o número que recebe avisos de falha.">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="whatsappAdmin">WhatsApp p/ avisos de erro</label>
              <input id="whatsappAdmin" name="whatsappAdmin" placeholder="5544999999999" className={`${field} tnum`} />
            </div>
            <div>
              <label className={label} htmlFor="corPrimaria">Cor primária (hex)</label>
              <input id="corPrimaria" name="corPrimaria" defaultValue="#4B3BEB" className={`${field} font-display uppercase`} />
            </div>
          </div>
        </Section>

        <Section title="Mensagem" desc="Texto enviado ao cliente. Variáveis: {contato}, {valor}, {vencimento}.">
          <label className={label} htmlFor="mensagemTemplate">Mensagem enviada ao cliente</label>
          <textarea
            id="mensagemTemplate"
            name="mensagemTemplate"
            defaultValue={DEFAULT_TEMPLATE}
            rows={9}
            className={`${field} resize-y font-display text-[13px] leading-relaxed`}
          />
        </Section>

        <Section title="Admin inicial" desc="O primeiro usuário administrador deste escritório.">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="adminEmail">E-mail</label>
              <input id="adminEmail" name="adminEmail" type="email" required className={field} />
            </div>
            <div>
              <label className={label} htmlFor="adminSenha">Senha</label>
              <input id="adminSenha" name="adminSenha" type="password" required className={field} />
            </div>
          </div>
        </Section>
      </div>

      {/* Barra de ação */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-5 sm:px-8">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 rounded-[14px] border border-line bg-ink px-5 py-3.5 text-white shadow-bar">
          <span className="text-[13.5px] text-white/70">As credenciais são criptografadas ao salvar.</span>
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Criando…" : "Criar escritório"}
          </button>
        </div>
      </div>
    </form>
  );
}
