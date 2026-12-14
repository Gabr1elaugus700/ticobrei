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
} from "@/lib/onboarding/schema";
import { proximoNumeroContrato } from "@/lib/contrato/numero";
import { enfileirarOnboarding } from "@/lib/queue";
import { EST, ehErro } from "@/lib/onboarding/status";

/**
 * Cria um onboarding a partir do formulário do portal e dispara o fluxo
 * (gera PDF → ClickSign) no worker. O número do contrato é reservado da
 * sequência do tenant quando o operador manteve a sugestão; se editou, usa o
 * valor informado (unicidade garantida pelo índice do banco).
 */
export async function criarOnboarding(raw: unknown): Promise<void> {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const tenant = await getTenantAtual();
  if (!userId || !tenant) throw new Error("Sessão inválida.");

  const d = onboardingSchema.parse(raw);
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
          n.trocaEscritorio === null
            ? Prisma.DbNull
            : (n.trocaEscritorio as Prisma.InputJsonValue),
      },
    });
    onboardingId = onb.id;
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      throw new Error(
        `Já existe um contrato com o número ${numero} neste escritório.`
      );
    }
    throw e;
  }

  await enfileirarOnboarding(onboardingId);
  redirect(`/onboarding/${onboardingId}`);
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

  await enfileirarOnboarding(id);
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

  await prisma.onboarding.update({
    where: { id },
    data: {
      status: EST.contratoGerado,
      clicksignEnvelopeId: null,
      clicksignDocumentId: null,
      clicksignSignerId: null,
      erroMsg: null,
    },
  });
  await prisma.onboardingEvent.create({
    data: {
      onboardingId: id,
      tipo: "reenvio_assinatura",
      mensagem: "Reenvio solicitado pelo operador — novo envelope será criado.",
    },
  });

  await enfileirarOnboarding(id);
  revalidatePath(`/onboarding/${id}`);
}
