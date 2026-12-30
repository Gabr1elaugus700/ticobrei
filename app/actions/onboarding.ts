"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import {
  onboardingSchema,
  normalizarOnboarding,
  errosDoFormulario,
} from "@/lib/onboarding/schema";
import { proximoNumeroContrato } from "@/lib/contrato/numero";
import { enfileirarMigracao, enfileirarOnboarding } from "@/lib/queue";
import { temMigracao } from "@/lib/migracao/dados";
import { ENVIO, podeReenviar } from "@/lib/migracao/status";
import { logEventoOnboarding } from "@/lib/onboarding/evento";
import { EST, ehErro } from "@/lib/onboarding/status";

/** Mensagem geral e/ou uma por campo, pelo nome do campo no formulário. */
export type FalhaCriacao = { erro?: string; campos?: Record<string, string> };

/**
 * Cria um onboarding a partir do formulário do portal e dispara o fluxo
 * (gera PDF → ClickSign) no worker. O número do contrato é reservado da
 * sequência do tenant quando o operador manteve a sugestão; se editou, usa o
 * valor informado (unicidade garantida pelo índice do banco).
 *
 * Erros do operador voltam no retorno: em produção o Next oculta a mensagem
 * das exceções lançadas numa server action.
 */
export async function criarOnboarding(raw: unknown): Promise<FalhaCriacao> {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const tenant = await getTenantAtual();
  if (!userId || !tenant) return { erro: "Sessão inválida. Entre novamente." };

  const lido = onboardingSchema.safeParse(raw);
  if (!lido.success) return { campos: errosDoFormulario(raw) };
  const d = lido.data;
  if (d.migracao && !temMigracao(tenant)) {
    return { erro: "A migração contábil não está disponível neste escritório." };
  }
  const n = normalizarOnboarding(d);

  // Número: reserva da sequência se o operador manteve a sugestão.
  const ano = new Date().getFullYear();
  let numero = d.numero.trim();
  if (d.numeroSugerido && numero === d.numeroSugerido.trim()) {
    numero = await proximoNumeroContrato(tenant.id, ano);
  }

  let onboardingId: string;
  try {
    const onb = await prisma.onboarding.create({
      data: {
        tenantId: tenant.id,
        criadoPorId: userId,
        status: EST.rascunho,
        razao: n.razao,
        cnpj: n.cnpj,
        rep: n.rep,
        cpf: n.cpf,
        nacionalidade: n.nacionalidade,
        profissao: n.profissao,
        enderecoRep: n.enderecoRep,
        email: n.email,
        telefoneDdd: n.telefoneDdd,
        telefoneNumero: n.telefoneNumero,
        cep: n.cep,
        logradouro: n.logradouro,
        numeroEnd: n.numeroEnd,
        complemento: n.complemento,
        bairro: n.bairro,
        cidade: n.cidade,
        uf: n.uf,
        numero,
        honorarios: n.honorarios,
        diaVencimento: n.diaVencimento,
        local: n.local,
        dataAssinatura: n.dataAssinatura,
        trocaEscritorio:
          n.migracao === null ? Prisma.DbNull : (n.migracao as Prisma.InputJsonValue),
        migracaoMensagem: n.migracaoMensagem,
        migracaoStatus: n.migracao ? ENVIO.pendente : null,
      },
    });
    onboardingId = onb.id;
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return {
        campos: { numero: `Já existe um contrato com o número ${numero} neste escritório.` },
      };
    }
    throw e;
  }

  await enfileirarOnboarding(onboardingId, EST.rascunho);
  redirect(`/onboarding/${onboardingId}`);
}

/** Reenvia o que faltou dos documentos da migração, após erro ou envio não confirmado. */
export async function reenviarMigracao(id: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const onb = await prisma.onboarding.findUnique({ where: { id } });
  if (!onb || onb.tenantId !== tenant.id || !temMigracao(tenant)) {
    throw new Error("Onboarding não encontrado.");
  }
  // Condicionado ao estado lido: dois cliques não geram dois envios.
  if (podeReenviar(onb.migracaoStatus)) {
    const { count } = await prisma.onboarding.updateMany({
      where: { id, migracaoStatus: onb.migracaoStatus },
      data: { migracaoStatus: ENVIO.pendente, migracaoErro: null },
    });
    if (count > 0) {
      await logEventoOnboarding(
        id,
        "migracao_reenvio",
        "Migração contábil: reenvio solicitado pelo operador."
      );
      try {
        await enfileirarMigracao(id);
      } catch (e) {
        await prisma.onboarding.update({
          where: { id },
          data: { migracaoStatus: onb.migracaoStatus, migracaoErro: onb.migracaoErro },
        });
        throw e;
      }
    }
  }
  revalidatePath(`/onboarding/${id}`);
}

/** Retoma um onboarding que ficou em `erro_<passo>` — reexecuta o passo. */
export async function retomarOnboarding(id: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const onb = await prisma.onboarding.findUnique({ where: { id } });
  if (!onb || onb.tenantId !== tenant.id) {
    throw new Error("Onboarding não encontrado.");
  }
  if (!ehErro(onb.status)) {
    throw new Error("Só é possível retomar um onboarding com erro.");
  }

  await enfileirarOnboarding(id, onb.status);
  revalidatePath(`/onboarding/${id}`);
}

/**
 * Reenvia a assinatura após recusa (`erro_assinatura`): descarta o envelope
 * recusado e volta para `contrato_gerado`, para o worker criar um novo
 * envelope e notificar de novo.
 */
export async function reenviarAssinatura(id: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const onb = await prisma.onboarding.findUnique({ where: { id } });
  if (!onb || onb.tenantId !== tenant.id) {
    throw new Error("Onboarding não encontrado.");
  }

  // Condicionado à recusa: dois cliques não geram dois envelopes.
  const { count } = await prisma.onboarding.updateMany({
    where: { id, status: EST.erroAssinatura },
    data: {
      status: EST.contratoGerado,
      clicksignEnvelopeId: null,
      clicksignDocumentId: null,
      clicksignSignerId: null,
      erroMsg: null,
    },
  });
  if (count > 0) {
    await logEventoOnboarding(
      id,
      "reenvio_assinatura",
      "Reenvio solicitado pelo operador — novo envelope será criado."
    );
    await enfileirarOnboarding(id, EST.contratoGerado);
  }
  revalidatePath(`/onboarding/${id}`);
}
