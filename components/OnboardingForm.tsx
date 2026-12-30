"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { criarOnboarding } from "@/app/actions/onboarding";
import { Campo, ErrosDoFormulario } from "@/components/Campo";
import { CampoMensagem } from "@/components/CampoMensagem";
import { digits } from "@/lib/format";
import { formatarDinheiro } from "@/lib/mascaras";
import { errosDoFormulario, parseHonorarios } from "@/lib/onboarding/schema";
import { CONTATO_ORIEN, prazoAntesDoFim, sugerirPorFim } from "@/lib/migracao/dados";
import { montarMensagem, VARIAVEIS_MIGRACAO } from "@/lib/migracao/mensagem";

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

function ehRedirect(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "digest" in e &&
    String((e as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

type Dados = Record<string, unknown> & { migracao?: Record<string, string> };

/** Lê o formulário; campos `migracao.x` vão para o objeto `migracao`. */
function lerFormulario(form: HTMLFormElement): Dados {
  const dados: Dados = {};
  for (const [nome, valor] of new FormData(form)) {
    const texto = valor.toString().trim();
    if (nome.startsWith("migracao.")) {
      (dados.migracao ??= {})[nome.slice("migracao.".length)] = texto;
    } else {
      dados[nome] = texto;
    }
  }
  return dados;
}

const SUGERIDOS_VAZIOS = { inicio: "", ultimaComp: "", exercicio: "", periodoBalancete: "" };
type Sugerido = keyof typeof SUGERIDOS_VAZIOS;

export function OnboardingForm({
  numeroSugerido,
  migracao,
}: {
  numeroSugerido: string;
  /** Ausente quando o escritório não tem migração contábil. */
  migracao?: { prazo: string; mensagem: string };
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [migracaoAberta, setMigracaoAberta] = useState(false);

  // Erros por campo: só aparecem nos campos já visitados (ou em todos, ao criar).
  const [erros, setErros] = useState<Record<string, string>>({});
  const visitados = useRef(new Set<string>());

  // Sugestões da migração: param de mudar no campo que o operador alterar.
  const [sugeridos, setSugeridos] = useState(SUGERIDOS_VAZIOS);
  const alterados = useRef(new Set<Sugerido>());
  const [avisoPrazo, setAvisoPrazo] = useState(false);
  const [previa, setPrevia] = useState("");

  // Endereço — controlado para permitir o autopreenchimento via CEP.
  const [logradouro, setLogradouro] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");

  function mostrarErros(todos: Record<string, string>) {
    setErros(
      Object.fromEntries(Object.entries(todos).filter(([nome]) => visitados.current.has(nome)))
    );
  }

  function revalidar() {
    if (formRef.current) mostrarErros(errosDoFormulario(lerFormulario(formRef.current)));
  }

  function aoSair(e: React.FocusEvent<HTMLFormElement>) {
    const nome = (e.target as unknown as HTMLInputElement).name;
    if (!nome) return;
    visitados.current.add(nome);
    revalidar();
  }

  /** Atualiza o que depende do que foi digitado: erros já visíveis, aviso e prévia. */
  function sincronizar() {
    if (!formRef.current) return;
    if (Object.keys(erros).length > 0) revalidar();
    const d = lerFormulario(formRef.current);
    const m = d.migracao;
    if (!m) return;
    setAvisoPrazo(prazoAntesDoFim(m.prazo, m.fimAnterior));
    setPrevia(
      montarMensagem(m.mensagem, {
        representante: String(d.rep ?? ""),
        razao: String(d.razao ?? ""),
        anterior: m.anterior,
        contato: m.contato,
        telefone: m.telefone,
      })
    );
  }

  // Valores preenchidos por código (CEP, sugestões) não disparam onChange.
  useEffect(sincronizar, [logradouro, bairro, cidade, uf, sugeridos, migracaoAberta]); // eslint-disable-line

  function aoMudarFim(fim: string) {
    const novos = sugerirPorFim(fim);
    setSugeridos((atuais) => {
      const out = { ...atuais };
      for (const k of Object.keys(novos) as Sugerido[]) {
        if (!alterados.current.has(k)) out[k] = novos[k] ?? "";
      }
      return out;
    });
  }

  const sugerido = (k: Sugerido) => ({
    name: `migracao.${k}`,
    value: sugeridos[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      alterados.current.add(k);
      setSugeridos((a) => ({ ...a, [k]: v }));
    },
  });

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

  function focarPrimeiro(invalidos: Record<string, string>) {
    const el = Array.from(formRef.current?.elements ?? []).find(
      (e) => (e as HTMLInputElement).name in invalidos
    ) as HTMLElement | undefined;
    el?.focus();
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    const form = formRef.current!;
    const payload = lerFormulario(form);
    for (const el of Array.from(form.elements)) {
      const nome = (el as HTMLInputElement).name;
      if (nome) visitados.current.add(nome);
    }
    const invalidos = errosDoFormulario(payload);
    mostrarErros(invalidos);
    if (Object.keys(invalidos).length > 0) {
      focarPrimeiro(invalidos);
      return;
    }

    startTransition(async () => {
      try {
        const falha = await criarOnboarding(payload);
        if (falha?.erro) {
          setErro(falha.erro);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        if (falha?.campos) {
          mostrarErros(falha.campos);
          focarPrimeiro(falha.campos);
        }
      } catch (err) {
        if (ehRedirect(err)) throw err; // redirect normal pós-criação
        setErro("Não foi possível criar o contrato. Tente de novo.");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  return (
    <ErrosDoFormulario.Provider value={erros}>
    <form
      ref={formRef}
      onSubmit={onSubmit}
      onBlur={aoSair}
      onChange={sincronizar}
      noValidate
      className="pb-28"
    >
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
            <Campo name="cnpj" mascara="cnpj" rotulo="CNPJ" placeholder="00.000.000/0000-00" required />
            <Campo name="rep" rotulo="Representante (sócio administrador)" placeholder="Nome e sobrenome" required />
            <Campo name="cpf" mascara="cpf" rotulo="CPF do representante" placeholder="000.000.000-00" required />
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
              mascara="telefone"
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
              <Campo
                name="cep"
                mascara="cep"
                rotulo={cepLoading ? "CEP · buscando…" : "CEP"}
                placeholder="00000-000"
                onBlur={(e) => buscarCep(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-4">
              <Campo
                name="logradouro"
                rotulo="Logradouro"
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
              <Campo
                name="bairro"
                rotulo="Bairro"
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-3">
              <Campo
                name="cidade"
                rotulo="Cidade"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-1">
              <Campo
                name="uf"
                mascara="uf"
                rotulo="UF"
                value={uf}
                onChange={(e) => setUf(e.target.value)}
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
              mascara="dinheiro"
              inputMode="decimal"
              placeholder="280,00"
              onBlur={(e) => {
                const v = formatarDinheiro(parseHonorarios(e.target.value));
                if (v) e.target.value = v;
              }}
              required
            />
            <Campo
              name="diaVencimento"
              rotulo="Dia do vencimento"
              mascara="dia"
              placeholder="20"
              required
            />
            <Campo name="local" rotulo="Local da assinatura" placeholder="Maringá/PR" required />
            <Campo
              name="dataAssinatura"
              rotulo="Data"
              mascara="data"
              placeholder="07/12/2026"
              dica="dd/mm/aaaa"
              required
            />
          </div>
        </Secao>

        {/* Migração contábil (opcional) */}
        {migracao && (
          <Secao
            title="Migração contábil"
            desc="Opcional, para quem vem de outro escritório. Ao criar o contrato, o cliente recebe pelo WhatsApp o Termo de Transferência e a Notificação de Encerramento."
          >
            <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={migracaoAberta}
                onChange={(e) => setMigracaoAberta(e.target.checked)}
                className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
              />
              Incluir dados da migração contábil
            </label>
            {migracaoAberta && (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Campo name="migracao.anterior" rotulo="Escritório anterior" required />
                <Campo
                  name="migracao.cnpjAnterior"
                  mascara="cnpj"
                  rotulo="CNPJ do anterior"
                  placeholder="00.000.000/0000-00"
                  required
                />
                <Campo
                  name="migracao.fimAnterior"
                  mascara="data"
                  rotulo="Fim do anterior"
                  placeholder="31/12/2026"
                  dica="Preenche início, competência, exercício e balancete."
                  onChange={(e) => aoMudarFim(e.target.value)}
                  required
                />
                <Campo
                  {...sugerido("inicio")}
                  mascara="data"
                  rotulo="Início na Orien"
                  placeholder="01/01/2027"
                  required
                />
                <Campo
                  {...sugerido("ultimaComp")}
                  mascara="competencia"
                  rotulo="Última competência do anterior"
                  placeholder="12/2026"
                  required
                />
                <Campo
                  {...sugerido("exercicio")}
                  mascara="ano"
                  rotulo="Exercício"
                  placeholder="2026"
                  required
                />
                <Campo
                  {...sugerido("periodoBalancete")}
                  mascara="periodo"
                  rotulo="Período do balancete"
                  placeholder="01/2026 a 12/2026"
                  required
                />
                <div>
                  <Campo
                    name="migracao.prazo"
                    mascara="data"
                    rotulo="Prazo de entrega"
                    defaultValue={migracao.prazo}
                    dica="10 dias úteis a partir de hoje; pode ajustar."
                    required
                  />
                  {avisoPrazo && (
                    <p role="status" className="mt-1.5 text-[12px] font-medium text-soon">
                      O prazo é anterior ao fim do contrato antigo: o balanço e o balancete
                      podem ainda não estar fechados.
                    </p>
                  )}
                </div>
                <Campo
                  name="migracao.contato"
                  rotulo="Contato na Orien"
                  defaultValue={CONTATO_ORIEN.contato}
                  required
                />
                <Campo
                  name="migracao.telefone"
                  mascara="telefone"
                  rotulo="Telefone do contato"
                  defaultValue={CONTATO_ORIEN.telefone}
                  required
                />
                <div className="sm:col-span-2">
                  <Campo
                    name="migracao.email"
                    type="email"
                    rotulo="E-mail do contato"
                    defaultValue={CONTATO_ORIEN.email}
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <CampoMensagem
                    name="migracao.mensagem"
                    rotulo="Mensagem enviada com os documentos"
                    variaveis={VARIAVEIS_MIGRACAO}
                    defaultValue={migracao.mensagem}
                    rows={6}
                    dica="Alterar aqui vale só para este cliente."
                    onInserir={sincronizar}
                  />
                  <p className="mb-1.5 mt-4 text-[13px] font-semibold text-ink">Prévia</p>
                  <p className="whitespace-pre-wrap break-words rounded-lg bg-canvas px-3 py-2.5 text-[13px] leading-relaxed text-ink">
                    {previa}
                  </p>
                </div>
              </div>
            )}
          </Secao>
        )}
      </div>

      {/* Barra de ação */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-5 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 rounded-[14px] border border-line bg-ink px-5 py-3.5 text-white shadow-bar">
          <span className="text-[13.5px] text-white/70">
            {migracaoAberta
              ? "Ao criar, o contrato vai para assinatura e os documentos da migração, para o WhatsApp do cliente."
              : "Ao criar, o contrato é gerado e enviado para a assinatura do cliente."}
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
    </ErrosDoFormulario.Provider>
  );
}
