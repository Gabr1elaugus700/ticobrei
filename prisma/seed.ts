import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { encrypt } from "../lib/crypto";

const prisma = new PrismaClient();

const TEMPLATE_PADRAO = [
  "Olá, {contato}! Tudo bem? 😊",
  "",
  "Segue o boleto referente aos honorários contábeis:",
  "",
  "🔹 Valor: *R${valor}*",
  "🔹 Vencimento: *{vencimento}*",
  "",
  "Qualquer dúvida, estou à disposição!",
  "",
  "Orien Contábil",
  "Departamento Financeiro",
].join("\n");

async function main() {
  const slug = "orien";

  const email = process.env.SEED_ORIEN_ADMIN_EMAIL ?? "financeiro@orien.com.br";
  const gerencialEmail = process.env.SEED_ORIEN_GERENCIAL_EMAIL;
  const gerencialSenha = process.env.SEED_ORIEN_GERENCIAL_SENHA;
  const saEmail = process.env.SEED_SUPERADMIN_EMAIL;

  // Valida antes de gravar, para não deixar o seed pela metade.
  if (gerencialEmail) {
    if (!gerencialSenha) {
      throw new Error("Defina SEED_ORIEN_GERENCIAL_SENHA.");
    }
    if (gerencialEmail === email || gerencialEmail === saEmail) {
      throw new Error(
        "SEED_ORIEN_GERENCIAL_EMAIL precisa ser diferente dos e-mails de admin."
      );
    }
  }

  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: { controleLote: true },
    create: {
      nome: "Orien Contábil",
      slug,
      controleLote: true,
      omieAppKey: encrypt(process.env.SEED_ORIEN_OMIE_APP_KEY ?? "PREENCHER"),
      omieAppSecret: encrypt(process.env.SEED_ORIEN_OMIE_APP_SECRET ?? "PREENCHER"),
      evolutionBaseUrl:
        process.env.SEED_ORIEN_EVOLUTION_BASE_URL ?? "https://api.garbai.com.br",
      evolutionInstance: process.env.SEED_ORIEN_EVOLUTION_INSTANCE ?? slug,
      evolutionApiKey: encrypt(
        process.env.SEED_ORIEN_EVOLUTION_APIKEY ?? "PREENCHER"
      ),
      mensagemTemplate: TEMPLATE_PADRAO,
      corPrimaria: "#16A34A",
      whatsappAdmin: process.env.SEED_ORIEN_WHATSAPP_ADMIN ?? null,
    },
  });

  // Admin: configura chaves de acesso e webhooks (e também dispara).
  const senha = process.env.SEED_ORIEN_ADMIN_SENHA ?? "mudar123";
  const senhaHash = await bcrypt.hash(senha, 10);

  const orienAdmin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      tenantId: tenant.id,
      email,
      nome: "Admin Orien",
      senhaHash,
      role: "admin_escritorio",
    },
  });

  // Gerencial: só disparos e contratos, sem acesso às configurações.
  if (gerencialEmail && gerencialSenha) {
    await prisma.user.upsert({
      where: { email: gerencialEmail },
      // Rebaixa quem já existia como admin; a senha atual é mantida.
      update: { role: "gerencial" },
      create: {
        tenantId: tenant.id,
        email: gerencialEmail,
        nome: "Gerencial Orien",
        senhaHash: await bcrypt.hash(gerencialSenha, 10),
        role: "gerencial",
      },
    });
    console.log(`✔ Gerencial: ${gerencialEmail}`);
  } else {
    console.warn(
      "⚠ Usuário gerencial não criado: defina SEED_ORIEN_GERENCIAL_EMAIL e SEED_ORIEN_GERENCIAL_SENHA."
    );
  }

  // Lote de demonstração (opcional via SEED_DEMO=1) para visualizar dados
  // reais no Histórico e na tela de acompanhamento, sem precisar da Omie.
  if (process.env.SEED_DEMO === "1") {
    const jaTem = await prisma.sendBatch.count({
      where: { tenantId: tenant.id },
    });
    if (jaTem === 0) {
      await prisma.sendBatch.create({
        data: {
          tenantId: tenant.id,
          criadoPorId: orienAdmin.id,
          status: "concluido",
          itens: {
            create: [
              { codLancamento: "9001", codCliente: "501", contato: "Padaria Pão Quente Ltda", tipoDoc: "BOL", valor: 450, vencimento: "05/12/2026", numeroWhatsapp: "5544991230001", status: "enviado", enviadoEm: new Date() },
              { codLancamento: "9002", codCliente: "503", contato: "Oficina do Carlão", tipoDoc: "BOL", valor: 1200, vencimento: "10/12/2026", numeroWhatsapp: "5544991230003", status: "enviado", enviadoEm: new Date() },
              { codLancamento: "9003", codCliente: "505", contato: "Farmácia Vida & Saúde", tipoDoc: "PIX", valor: 540.9, vencimento: "15/12/2026", numeroWhatsapp: "5544991230005", status: "erro", erroMsg: "Documento ainda não disponível na Omie (boleto/PIX não gerado)." },
            ],
          },
        },
      });
      console.log("✔ Lote de demonstração criado para Orien");
    }
  }

  // Super-admin (dono da plataforma), opcional via env.
  if (saEmail) {
    const owner = await prisma.tenant.upsert({
      where: { slug: "ticobrei" },
      update: {},
      create: {
        nome: "TicoBrei (plataforma)",
        slug: "ticobrei",
        omieAppKey: encrypt("-"),
        omieAppSecret: encrypt("-"),
        evolutionBaseUrl: "-",
        evolutionInstance: "-",
        evolutionApiKey: encrypt("-"),
        mensagemTemplate: "-",
        corPrimaria: "#16A34A",
      },
    });
    const saSenha = process.env.SEED_SUPERADMIN_SENHA ?? "mudar123";
    await prisma.user.upsert({
      where: { email: saEmail },
      update: {},
      create: {
        tenantId: owner.id,
        email: saEmail,
        nome: "Super Admin",
        senhaHash: await bcrypt.hash(saSenha, 10),
        role: "super_admin",
      },
    });
    console.log(`✔ Super-admin: ${saEmail}`);
  }

  console.log(`✔ Seed concluído: tenant "${tenant.nome}" (${slug}) + admin ${email}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
