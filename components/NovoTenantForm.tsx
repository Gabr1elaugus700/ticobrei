"use client";

import { useActionState } from "react";
import { criarTenant } from "@/app/actions/admin";

const campoCls =
  "w-full rounded-lg border border-brand-soft px-3 py-2 text-sm outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20";
const labelCls = "mb-1 block text-sm font-medium text-brand-ink";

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

export function NovoTenantForm() {
  const [erro, action, pending] = useActionState(criarTenant, null);

  return (
    <form action={action} className="space-y-6">
      {erro && (
        <div className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {erro}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Nome do escritório</label>
          <input name="nome" required className={campoCls} />
        </div>
        <div>
          <label className={labelCls}>Slug (identificador)</label>
          <input
            name="slug"
            required
            placeholder="ex: orien"
            className={campoCls}
          />
        </div>
      </div>

      <fieldset className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-soft">
        <legend className="px-1 text-sm font-semibold text-brand-ink">
          Omie
        </legend>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>App Key</label>
            <input name="omieAppKey" required className={campoCls} />
          </div>
          <div>
            <label className={labelCls}>App Secret</label>
            <input name="omieAppSecret" required className={campoCls} />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-soft">
        <legend className="px-1 text-sm font-semibold text-brand-ink">
          Evolution (WhatsApp)
        </legend>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Base URL</label>
            <input
              name="evolutionBaseUrl"
              required
              defaultValue="https://api.garbai.com.br"
              className={campoCls}
            />
          </div>
          <div>
            <label className={labelCls}>Instância</label>
            <input name="evolutionInstance" required className={campoCls} />
          </div>
        </div>
        <div>
          <label className={labelCls}>API Key</label>
          <input name="evolutionApiKey" required className={campoCls} />
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>WhatsApp p/ avisos de erro</label>
          <input
            name="whatsappAdmin"
            placeholder="5544999999999"
            className={campoCls}
          />
        </div>
        <div>
          <label className={labelCls}>Cor primária (hex)</label>
          <input name="corPrimaria" defaultValue="#16A34A" className={campoCls} />
        </div>
      </div>

      <div>
        <label className={labelCls}>Mensagem enviada ao cliente</label>
        <textarea
          name="mensagemTemplate"
          defaultValue={DEFAULT_TEMPLATE}
          rows={9}
          className={`${campoCls} font-mono text-xs`}
        />
        <p className="mt-1 text-xs text-brand-ink/50">
          Variáveis: <code>{"{contato}"}</code>, <code>{"{valor}"}</code>,{" "}
          <code>{"{vencimento}"}</code>.
        </p>
      </div>

      <fieldset className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-soft">
        <legend className="px-1 text-sm font-semibold text-brand-ink">
          Usuário admin inicial
        </legend>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>E-mail</label>
            <input
              name="adminEmail"
              type="email"
              required
              className={campoCls}
            />
          </div>
          <div>
            <label className={labelCls}>Senha</label>
            <input
              name="adminSenha"
              type="password"
              required
              className={campoCls}
            />
          </div>
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
      >
        {pending ? "Criando..." : "Criar escritório"}
      </button>
    </form>
  );
}
