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

  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: {},
    create: {
      nome: "Orien Contábil",
      slug,
      omieAppKey: encrypt(process.env.SEED_ORIEN_OMIE_APP_KEY ?? "PREENCHER"),
      omieAppSecret: encrypt(process.env.SEED_ORIEN_OMIE_APP_SECRET ?? "PREENCHER"),
      evolutionBaseUrl:
        process.env.SEED_ORIEN_EVOLUTION_BASE_URL ?? "https://api.garbai.com.br",
      evolutionInstance: process.env.SEED_ORIEN_EVOLUTION_INSTANCE ?? "omie",
      evolutionApiKey: encrypt(
        process.env.SEED_ORIEN_EVOLUTION_APIKEY ?? "PREENCHER"
      ),
      mensagemTemplate: TEMPLATE_PADRAO,
      corPrimaria: "#16A34A",
      whatsappAdmin: process.env.SEED_ORIEN_WHATSAPP_ADMIN ?? null,
    },
  });

  const email = process.env.SEED_ORIEN_ADMIN_EMAIL ?? "financeiro@orien.com.br";
  const senha = process.env.SEED_ORIEN_ADMIN_SENHA ?? "mudar123";
  const senhaHash = await bcrypt.hash(senha, 10);

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      tenantId: tenant.id,
      email,
      nome: "Financeiro Orien",
      senhaHash,
      role: "admin_escritorio",
    },
  });

  console.log(`✔ Seed concluído: tenant "${tenant.nome}" (${slug}) + usuário ${email}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
