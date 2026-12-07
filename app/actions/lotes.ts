"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual, credenciaisOmie } from "@/lib/tenant";
import { consultarCliente, montarNumero, nomeContato } from "@/lib/omie";
import { enfileirarLote } from "@/lib/queue";
import { prepararRetomada } from "@/lib/recuperacao";

const itemSchema = z.object({
  codLancamento: z.string().min(1),
  codCliente: z.string().min(1),
  tipoDoc: z.string(),
  valor: z.number(),
  vencimento: z.string(),
});

/**
 * Cria um lote (rascunho) a partir dos títulos selecionados.
 * Resolve o telefone de cada cliente na Omie (uma vez por cliente) e
 * guarda em cada item — assim o worker da Fase 3 já tem o destino.
 */
export async function criarLote(itensRaw: unknown): Promise<void> {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const tenant = await getTenantAtual();
  if (!userId || !tenant) throw new Error("Sessão inválida.");

  const itens = z.array(itemSchema).min(1).parse(itensRaw);

  const creds = credenciaisOmie(tenant);
  const codigosUnicos = [...new Set(itens.map((i) => i.codCliente))];
  const dadosCliente = new Map<
    string,
    { numero: string | null; contato: string }
  >();
  for (const cod of codigosUnicos) {
    try {
      const cliente = await consultarCliente(cod, creds);
      dadosCliente.set(cod, {
        numero: montarNumero(cliente),
        contato: nomeContato(cliente),
      });
    } catch {
      dadosCliente.set(cod, { numero: null, contato: "" });
    }
  }

  const batch = await prisma.sendBatch.create({
    data: {
      tenantId: tenant.id,
      criadoPorId: userId,
      status: "rascunho",
      itens: {
        create: itens.map((i) => {
          const d = dadosCliente.get(i.codCliente);
          return {
            codLancamento: i.codLancamento,
            codCliente: i.codCliente,
            tipoDoc: i.tipoDoc,
            valor: i.valor,
            vencimento: i.vencimento,
            contato: d?.contato || null,
            numeroWhatsapp: d?.numero ?? null,
            status: "fila",
          };
        }),
      },
    },
  });

  redirect(`/lotes/${batch.id}`);
}

/** Dispara o lote: marca como "enviando" e enfileira para o worker. */
export async function dispararLote(batchId: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const batch = await prisma.sendBatch.findUnique({
    where: { id: batchId },
    include: { _count: { select: { itens: true } } },
  });
  if (!batch || batch.tenantId !== tenant.id) {
    throw new Error("Lote não encontrado.");
  }
  if (batch.status !== "rascunho") {
    throw new Error("Este lote já foi disparado.");
  }
  if (batch._count.itens === 0) {
    throw new Error("Lote vazio.");
  }

  await prisma.sendBatch.update({
    where: { id: batchId },
    data: { status: "enviando" },
  });
  await enfileirarLote(batchId);

  revalidatePath(`/lotes/${batchId}`);
}

/** Remove um item do lote (só do próprio tenant). */
export async function removerItem(itemId: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const item = await prisma.batchItem.findUnique({
    where: { id: itemId },
    include: { batch: true },
  });
  if (!item || item.batch.tenantId !== tenant.id) {
    throw new Error("Item não encontrado.");
  }

  await prisma.batchItem.delete({ where: { id: itemId } });
  revalidatePath(`/lotes/${item.batchId}`);
}

/**
 * Reenvia as pendências: reseta para a fila os itens com erro e os marcados
 * como incertos (interrompidos no meio do envio) e reenfileira o lote.
 */
export async function reenviarErros(batchId: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const batch = await prisma.sendBatch.findUnique({ where: { id: batchId } });
  if (!batch || batch.tenantId !== tenant.id) {
    throw new Error("Lote não encontrado.");
  }

  const pendentes = await prisma.batchItem.count({
    where: { batchId, status: { in: ["erro", "incerto"] } },
  });
  if (pendentes === 0) {
    throw new Error("Não há itens com erro ou incertos para reenviar.");
  }

  await prisma.batchItem.updateMany({
    where: { batchId, status: { in: ["erro", "incerto"] } },
    data: { status: "fila", erroMsg: null },
  });
  await prisma.sendBatch.update({
    where: { id: batchId },
    data: { status: "enviando" },
  });
  await enfileirarLote(batchId);

  revalidatePath(`/lotes/${batchId}`);
}

/**
 * Retoma um lote que ficou preso em "enviando" (worker caiu no meio). Marca
 * os itens presos como "incerto" (revisão), mantém os já enviados e
 * reenfileira para continuar os pendentes do ponto onde parou.
 */
export async function retomarLote(batchId: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const batch = await prisma.sendBatch.findUnique({ where: { id: batchId } });
  if (!batch || batch.tenantId !== tenant.id) {
    throw new Error("Lote não encontrado.");
  }
  if (batch.status !== "enviando" && batch.status !== "interrompido") {
    throw new Error("Só é possível retomar um lote em andamento ou interrompido.");
  }

  await prepararRetomada(batchId);
  await enfileirarLote(batchId);

  revalidatePath(`/lotes/${batchId}`);
}

/** Descarta o lote inteiro (só do próprio tenant). */
export async function excluirLote(batchId: string): Promise<void> {
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");

  const batch = await prisma.sendBatch.findUnique({ where: { id: batchId } });
  if (!batch || batch.tenantId !== tenant.id) {
    throw new Error("Lote não encontrado.");
  }

  await prisma.sendBatch.delete({ where: { id: batchId } });
  redirect("/");
}
