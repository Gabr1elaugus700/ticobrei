# TicoBrei — Portal de Boletos

Portal multi-tenant para escritórios contábeis **revisarem, filtrarem e dispararem**
boletos e PIX no WhatsApp (via Evolution API), com os dados vindos da **Omie**.
Reconstrói, em um app Next.js único, a lógica que hoje roda num fluxo n8n — mas com
**controle humano**: o cliente escolhe o que enviar.

## Stack

- **Next.js (App Router)** + TypeScript + Tailwind (paleta verde "Tico")
- **Postgres** (dados) + **pg-boss** (fila de envio, sem Redis)
- **Worker Node** separado (processa a fila com delay anti-bloqueio) via **PM2**
- **Auth.js** (credentials) com login por tenant
- Credenciais Omie/Evolution **criptografadas** (AES-256-GCM) no banco

## Rodando localmente

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie o `.env.example` para `.env` e preencha:
   ```bash
   cp .env.example .env
   ```
   - `DATABASE_URL` — seu Postgres
   - `AUTH_SECRET` — `openssl rand -base64 32`
   - `ENCRYPTION_KEY` — `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
   - `SEED_ORIEN_*` — **use chaves NOVAS da Omie/Evolution** (as antigas vazaram em texto puro)
3. Crie o schema e popule o tenant Orien:
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. Suba o portal e o worker (dois terminais):
   ```bash
   npm run dev
   npm run worker:dev
   ```
5. Acesse http://localhost:3000 e entre com o e-mail/senha do seed.

## Em produção (VPS)

```bash
npm install && npm run build
pm2 start ecosystem.config.js
```

## Estrutura

```
app/            telas (login, dashboard) + rota do Auth.js
lib/            prisma, crypto (AES), queue (pg-boss)
worker/         processo de envio (consome a fila)
prisma/         schema + seed
auth.ts         configuração do Auth.js
ecosystem.config.js   PM2 (web + worker)
```

## Roteiro

- **Fase 0 — casca** ✅ Next.js, banco, auth, fila/worker esqueleto, seed Orien
- **Fase 1** — listar títulos a vencer da Omie (proxy server-side) + filtros
- **Fase 2** — seleção + tela de confirmação do lote
- **Fase 3** — motor de envio real (worker: Omie → Evolution) + status ao vivo
- **Fase 4** — histórico + config do tenant + branding
- **Fase 5** — super-admin multi-tenant + retry de erros

## Segurança

- As credenciais dos tenants ficam **criptografadas** no banco e só são usadas no
  servidor — nunca chegam ao browser.
- ⚠️ As chaves Omie/Evolution do fluxo n8n original circularam em texto puro:
  **rotacione-as** antes do go-live.
