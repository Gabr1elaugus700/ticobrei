"use client";

import { useRef, useState, useTransition } from "react";
import { criarOnboarding } from "@/app/actions/onboarding";
import { digits } from "@/lib/format";

const field =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/12";
const label = "mb-1.5 block text-[13px] font-semibold text-ink";
const hint = "mt-1.5 text-[12px] text-muted";

function Secao({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-5 border-t border-line pt-8 md:grid-cols-[260px_1fr] md:gap-10">
      <div className="md:pt-1">
        <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h2>
        {desc && <p className="mt-1 text-[13px] leading-relaxed text-muted">{desc}</p>}
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        {children}
      </div>
    </section>
  );
}

function Campo({
  name,
  rotulo,
  dica,
  ...rest
}: {
  name: string;
  rotulo: string;
  dica?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className={label} htmlFor={name}>
        {rotulo}
      </label>
      <input id={name} name={name} className={field} {...rest} />
      {dica && <p className={hint}>{dica}</p>}
    </div>
  );
}

function ehRedirect(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "digest" in e &&
    String((e as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

const TROCA_CAMPOS: { name: string; rotulo: string }[] = [
  { name: "ANTERIOR", rotulo: "Escritório anterior" },
  { name: "CNPJ_ANTERIOR", rotulo: "CNPJ do anterior" },
  { name: "ULTIMA_COMP", rotulo: "Última competência" },
  { name: "INICIO_DIA", rotulo: "Início — dia" },
  { name: "INICIO_MES", rotulo: "Início — mês" },
  { name: "INICIO_ANO", rotulo: "Início — ano" },
  { name: "FIM_ANTERIOR", rotulo: "Fim do anterior" },
  { name: "PRAZO", rotulo: "Prazo" },
  { name: "EMAIL_ORIEN", rotulo: "E-mail Orien" },
  { name: "CONTATO_NOVO", rotulo: "Contato novo" },
  { name: "TELEFONE_NOVO", rotulo: "Telefone novo" },
  { name: "EXERCICIO", rotulo: "Exercício" },
  { name: "PERIODO_BALANCETE", rotulo: "Período do balancete" },
];

export function OnboardingForm({ numeroSugerido }: { numeroSugerido: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [trocaAberto, setTrocaAberto] = useState(false);

  // Endereço — controlado para permitir o autopreenchimento via CEP.
  const [logradouro, setLogradouro] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");

  async function buscarCep(cepRaw: string) {
    const cep = digits(cepRaw);
    if (cep.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = (await res.json()) as {
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
        erro?: boolean;
      };
      if (!data.erro) {
        setLogradouro(data.logradouro ?? "");
        setBairro(data.bairro ?? "");
        setCidade(data.localidade ?? "");
        setUf(data.uf ?? "");
      }
    } catch {
      // Silencioso: o operador pode preencher à mão.
    } finally {
      setCepLoading(false);
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    const fd = new FormData(formRef.current!);
    const valorDe = (k: string) => (fd.get(k)?.toString() ?? "").trim();

    const troca: Record<string, string> = {};
    if (trocaAberto) {
      for (const c of TROCA_CAMPOS) {
        const v = valorDe(c.name);
        if (v) troca[c.name] = v;
      }
    }

    const payload = {
      razao: valorDe("razao"),
      cnpj: valorDe("cnpj"),
      rep: valorDe("rep"),
      cpf: valorDe("cpf"),
      nacionalidade: valorDe("nacionalidade"),
      profissao: valorDe("profissao"),
      enderecoRep: valorDe("enderecoRep"),
      email: valorDe("email"),
      telefone: valorDe("telefone"),
      cep: valorDe("cep"),
      logradouro: valorDe("logradouro"),
      numeroEnd: valorDe("numeroEnd"),
      complemento: valorDe("complemento"),
      bairro: valorDe("bairro"),
      cidade: valorDe("cidade"),
      uf: valorDe("uf"),
      numero: valorDe("numero"),
      numeroSugerido: valorDe("numeroSugerido"),
      honorarios: valorDe("honorarios"),
      diaVencimento: valorDe("diaVencimento"),
      local: valorDe("local"),
      dataAssinatura: valorDe("dataAssinatura"),
      trocaEscritorio: Object.keys(troca).length ? troca : undefined,
    };

    startTransition(async () => {
      try {
        await criarOnboarding(payload);
      } catch (err) {
        if (ehRedirect(err)) throw err; // redirect normal pós-criação
        setErro(err instanceof Error ? err.message : "Falha ao criar o onboarding.");
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="pb-28">
      {erro && (
        <div className="mb-6 rounded-xl border border-overdue/20 bg-overdue/10 px-4 py-3 text-sm font-medium text-overdue">
          {erro}
        </div>
      )}

      <div className="space-y-8">
        {/* Cliente */}
        <Secao title="Cliente" desc="A empresa contratante do serviço contábil.">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Campo name="razao" rotulo="Razão social" required />
            </div>
            <Campo name="cnpj" rotulo="CNPJ" placeholder="00.000.000/0000-00" required />
            <Campo name="rep" rotulo="Representante (sócio administrador)" required />
            <Campo name="cpf" rotulo="CPF do representante" placeholder="000.000.000-00" required />
            <Campo name="nacionalidade" rotulo="Nacionalidade" />
            <Campo name="profissao" rotulo="Profissão" />
            <div className="sm:col-span-2">
              <Campo name="enderecoRep" rotulo="Endereço do representante (opcional)" />
            </div>
          </div>
        </Secao>

        {/* Contato */}
        <Secao
          title="Contato"
          desc="Usado para notificar a assinatura (WhatsApp + e-mail) e para o cadastro na Omie."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo name="email" rotulo="E-mail" type="email" required />
            <Campo
              name="telefone"
              rotulo="Telefone (WhatsApp)"
              placeholder="(44) 99999-0000"
              dica="DDD + número."
              required
            />
          </div>
        </Secao>

        {/* Endereço */}
        <Secao
          title="Endereço da empresa"
          desc="Informe o CEP para preencher automaticamente; complete número e complemento."
        >
          <div className="grid gap-5 sm:grid-cols-6">
            <div className="sm:col-span-2">
              <label className={label} htmlFor="cep">
                CEP {cepLoading && <span className="text-muted">· buscando…</span>}
              </label>
              <input
                id="cep"
                name="cep"
                className={`${field} tnum`}
                placeholder="00000-000"
                onBlur={(e) => buscarCep(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-4">
              <label className={label} htmlFor="logradouro">Logradouro</label>
              <input
                id="logradouro"
                name="logradouro"
                className={field}
                value={logradouro}
                onChange={(e) => setLogradouro(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <Campo name="numeroEnd" rotulo="Número" required />
            </div>
            <div className="sm:col-span-4">
              <Campo name="complemento" rotulo="Complemento" />
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="bairro">Bairro</label>
              <input
                id="bairro"
                name="bairro"
                className={field}
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-3">
              <label className={label} htmlFor="cidade">Cidade</label>
              <input
                id="cidade"
                name="cidade"
                className={field}
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-1">
              <label className={label} htmlFor="uf">UF</label>
              <input
                id="uf"
                name="uf"
                maxLength={2}
                className={`${field} uppercase`}
                value={uf}
                onChange={(e) => setUf(e.target.value.toUpperCase())}
                required
              />
            </div>
          </div>
        </Secao>

        {/* Contrato */}
        <Secao title="Contrato" desc="Número automático (editável), honorário e vencimento.">
          <input type="hidden" name="numeroSugerido" defaultValue={numeroSugerido} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo
              name="numero"
              rotulo="Número do contrato"
              defaultValue={numeroSugerido}
              dica="Gerado automaticamente; pode ajustar."
              required
            />
            <Campo
              name="honorarios"
              rotulo="Honorário mensal (R$)"
              placeholder="280,00"
              required
            />
            <Campo
              name="diaVencimento"
              rotulo="Dia do vencimento"
              type="number"
              min={1}
              max={31}
              placeholder="20"
              required
            />
            <Campo name="local" rotulo="Local da assinatura" placeholder="Maringá/PR" required />
            <Campo
              name="dataAssinatura"
              rotulo="Data"
              placeholder="07/12/2026"
              dica="dd/mm/aaaa"
              required
            />
          </div>
        </Secao>

        {/* Troca de escritório (opcional) */}
        <Secao
          title="Troca de escritório"
          desc="Opcional. Apenas registrado para referência — nenhuma ação é disparada."
        >
          <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={trocaAberto}
              onChange={(e) => setTrocaAberto(e.target.checked)}
              className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
            />
            Incluir dados de troca de escritório
          </label>
          {trocaAberto && (
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              {TROCA_CAMPOS.map((c) => (
                <Campo key={c.name} name={c.name} rotulo={c.rotulo} />
              ))}
            </div>
          )}
        </Secao>
      </div>

      {/* Barra de ação */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-5 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 rounded-[14px] border border-line bg-ink px-5 py-3.5 text-white shadow-bar">
          <span className="text-[13.5px] text-white/70">
            Ao criar, o contrato é gerado e enviado para a assinatura do cliente.
          </span>
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending && (
              <svg className="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
            )}
            {pending ? "Criando…" : "Criar e enviar para assinatura"}
          </button>
        </div>
      </div>
    </form>
  );
}
