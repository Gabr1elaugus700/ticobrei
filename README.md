# TicoBrei — Portal de Boletos

Portal **multi-tenant** para escritórios contábeis **revisarem, filtrarem e dispararem**
boletos e PIX no WhatsApp (via **Evolution API**), com os dados vindos da **Omie**.
Reconstrói, em um app Next.js único, a lógica que antes rodava num fluxo n8n — mas com
**controle humano**: o operador escolhe o que enviar, acompanha o disparo ao vivo e
retoma de onde parou se algo cair.

## Stack

- **Next.js 15 (App Router)** + React 19 + TypeScript + Tailwind
- **Postgres** (dados) + **pg-boss** (fila de envio, sem Redis)
- **Worker Node** separado, que consome a fila com delay anti-bloqueio
- **Auth.js (next-auth v5)** com login por tenant (credentials + bcrypt)
- Credenciais Omie/Evolution de cada tenant **criptografadas** (AES-256-GCM) no banco

## Como funciona

1. O portal consulta na Omie os títulos a vencer do tenant (proxy server-side) e os lista
   com filtros (boleto / PIX / tipo).
2. O operador **seleciona** os títulos e confirma o lote.
3. O lote vai para a fila (pg-boss); o **worker** processa item a item:
   busca o documento na Omie (boleto/PIX) → envia pela Evolution (documento + mensagem
   personalizada via template `{contato}` / `{valor}` / `{vencimento}`) → atualiza o status.
4. Entre os envios há um **delay aleatório** (anti-bloqueio do WhatsApp). Envios na mesma
   instância Evolution são **serializados**; instâncias diferentes rodam em paralelo.

### Lote retomável (tenants com `controleLote`)

Para tenants com o controle de lote ligado, cada disparo mantém uma **trilha de eventos**
(`BatchEvent`) e marcas de início/heartbeat/fim, alimentando a timeline na tela. Se o
processo cair no meio:

- no boot, o worker encontra os lotes deixados em `enviando` e os **reenfileira** para
  continuar do ponto onde pararam (os itens já `enviado` são pulados);
- os itens presos em `enviando` — ambíguos, pode ser que a mensagem tenha saído — viram
  **`incerto`** para o operador decidir reenviar, em vez de arriscar duplicar o documento.

Itens com `erro` podem ser **reenviados** individualmente pela UI.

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
   - `SEED_ORIEN_*` / `SEED_SUPERADMIN_*` — dados do seed (**use chaves NOVAS** da Omie/Evolution)
3. Crie o schema e popule o tenant inicial:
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

O `docker-compose.prod.yml` sobe o portal, o worker e um Postgres próprio atrás de um
Traefik já existente, usando a imagem publicada no Docker Hub. A VPS só precisa desse
arquivo e do `.env`. Nenhuma porta é aberta no servidor. (O `docker-compose.yml` é só o
banco de desenvolvimento: não use na VPS.)

**Publicar uma versão** (na máquina de desenvolvimento, com o repositório do Docker Hub
**privado**, porque a imagem contém o código-fonte). Nunca reutilize um número:

```bash
docker build -t gabgarb/ticobrei:0.2.0 .
docker push gabgarb/ticobrei:0.2.0
```

**Instalar na VPS:**

1. Faça `docker login`, aponte o domínio para a VPS e crie o `.env` com, no mínimo:
   ```bash
   VERSAO=0.2.0
   DOMINIO=portal.exemplo.com.br
   POSTGRES_PASSWORD=         # openssl rand -hex 24
   AUTH_SECRET=               # openssl rand -base64 32
   ENCRYPTION_KEY=            # openssl rand -hex 32 (guarde cópia: sem ela, as credenciais se perdem)
   ```
   Inclua também as variáveis `SEED_*` do `.env.example` para o primeiro acesso, com
   senhas fortes: sem elas, o seed usa uma senha padrão conhecida.
   `DATABASE_URL` e `AUTH_URL` são montadas pelo compose. Se o Traefik usar outros nomes,
   defina `TRAEFIK_CERTRESOLVER` (padrão `letsencrypt`), `TRAEFIK_ENTRYPOINT` (HTTPS, padrão
   `websecure`) e `TRAEFIK_ENTRYPOINT_HTTP` (HTTP, padrão `web`, só redireciona para HTTPS).
2. Primeira subida:
   ```bash
   docker compose -f docker-compose.prod.yml pull
   docker compose -f docker-compose.prod.yml run --rm migrar
   docker compose -f docker-compose.prod.yml run --rm migrar npm run db:seed
   docker compose -f docker-compose.prod.yml up -d
   ```
3. **O worker não sobe por padrão**, porque envia WhatsApp de verdade. Para ligá-lo, ponha
   `COMPOSE_PROFILES=worker` no `.env` e rode o `up -d` de novo.

Para atualizar: faça backup do banco, mude `VERSAO` no `.env` e rode `pull`, `migrar` e
`up -d`. Para voltar, ponha a `VERSAO` anterior e rode `up -d`; isso volta o código, não o
banco.

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U ticobrei -Fc ticobrei > backup.dump
```

### Logs

Portal e worker escrevem uma linha JSON por evento (`lib/log.ts`), com ids em vez de dados
de clientes. `LOG_LEVEL` muda o nível (padrão `info`).

```bash
docker compose -f docker-compose.prod.yml logs -f --since 1h web
```

O Docker guarda até 50 MB por container e descarta os logs quando o container é recriado.
O histórico do negócio fica no banco. Os avisos da Omie aparecem em *Config → Lote do dia →
Ver avisos recebidos*.

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | Portal Next.js em desenvolvimento |
| `npm run build` / `npm start` | Build e start de produção |
| `npm run worker` / `npm run worker:dev` | Worker de envio (fila) — prod / watch |
| `npm run db:push` | Aplica o schema Prisma no banco |
| `npm run db:seed` | Popula o tenant Orien (admin + gerencial) + super-admin |
| `npm run db:generate` | Gera o Prisma Client |

## Estrutura

```
app/            telas (login, dashboard, lotes, config, admin) + rota do Auth.js
app/actions/    server actions (auth, lotes, tenant, admin)
components/      UI (tabelas, formulários, botões de disparo/reenvio/retomada)
lib/            prisma, crypto (AES), queue (pg-boss), omie, evolution,
                envio (motor), recuperacao (lotes órfãos), mutex, creds, tenant
worker/         processo de envio (consome a fila)
prisma/         schema + seed
auth.ts         configuração do Auth.js
Dockerfile, docker-compose.prod.yml   produção (web + worker + banco)
ecosystem.config.js   alternativa com PM2 (web + worker)
```

## Modelo de dados (resumo)

- **Tenant** — escritório; guarda credenciais Omie/Evolution (cifradas), branding e a flag `controleLote`.
- **User** — vinculado a um tenant, com um nível de acesso:
  - `super_admin` — dono da plataforma; cria escritórios.
  - `admin_escritorio` — configura chaves de acesso e webhooks, além de disparos e contratos.
  - `gerencial` — só disparos e contratos; não acessa as configurações.
- **SendBatch** — um lote de disparo (`rascunho` → `enviando` → `concluido` / `interrompido`).
- **BatchItem** — cada título do lote (`fila` → `enviando` → `enviado` / `erro` / `incerto`).
- **BatchEvent** — trilha de auditoria por marco do lote / resultado de item.

## Segurança

- As credenciais dos tenants ficam **criptografadas** (AES-256-GCM) no banco e só são
  usadas no servidor — nunca chegam ao browser.
- ⚠️ As chaves Omie/Evolution do fluxo n8n original circularam em texto puro:
  **rotacione-as** antes do go-live.
- O `.env` real **não** é versionado (só o `.env.example`, com placeholders).
