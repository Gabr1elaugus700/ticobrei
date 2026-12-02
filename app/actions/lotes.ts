"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual, credenciaisOmie } from "@/lib/tenant";
import { consultarCliente, montarNumero } from "@/lib/omie";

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
  const telefones = new Map<string, string | null>();
  for (const cod of codigosUnicos) {
    try {
      const cliente = await consultarCliente(cod, creds);
      telefones.set(cod, montarNumero(cliente));
    } catch {
      telefones.set(cod, null);
    }
  }

  const batch = await prisma.sendBatch.create({
    data: {
      tenantId: tenant.id,
      criadoPorId: userId,
      status: "rascunho",
      itens: {
        create: itens.map((i) => ({
          codLancamento: i.codLancamento,
          codCliente: i.codCliente,
          tipoDoc: i.tipoDoc,
          valor: i.valor,
          vencimento: i.vencimento,
          numeroWhatsapp: telefones.get(i.codCliente) ?? null,
          status: "fila",
        })),
      },
    },
  });

  redirect(`/lotes/${batch.id}`);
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
