# Plano — Onboarding de Cliente → Contrato → OMIE → ClickSign

> Documento vivo da sessão de levantamento de requisitos (`/grill-with-docs`).
> Captura o fluxo proposto, o mapeamento das APIs e as decisões em aberto.
> **Status:** em levantamento — nada implementado. Decisões marcadas 🟡 ainda
> dependem de resposta do usuário; ✅ decididas; 🔎 fato a confirmar.

## 1. Objetivo

Hoje o TicoBrei **cobra** (lista títulos a vencer da Omie e dispara boleto/PIX
no WhatsApp). Falta a ponta de **entrada**: cadastrar um novo cliente e colocá-lo
no ciclo de cobrança recorrente. Este plano cobre o fluxo de onboarding:

1. Operador preenche um **formulário** (campos do cliente + do contrato).
2. Gera-se o **contrato** de prestação de serviços (modelo 2026).
3. Cadastra-se o cliente na **Omie** e cria-se o **faturamento recorrente**.
4. Envia-se o contrato ao **ClickSign** para coletar a assinatura do cliente.

Resultado esperado: um novo cliente ativo na Omie gerando títulos mensais
(que o fluxo de disparo atual já consegue cobrar) **e** com contrato assinado.

## 2. Estado atual (o que já existe)

- Portal multi-tenant Next.js 15 + Postgres + Prisma + pg-boss + worker PM2.
- Credenciais Omie/Evolution por tenant, cifradas (AES-256-GCM), usadas só no servidor.
- Cliente Omie fino em [`lib/omie.ts`](../lib/omie.ts): `ListarContasReceber`,
  `ListarClientesResumido`, `ConsultarCliente`, `ObterBoleto`, `ObterPix`.
  Envelope `{ call, app_key, app_secret, param:[param] }` via `omieCall()`.
- **Não há** hoje: cadastro de cliente, contrato, nem qualquer integração ClickSign.

## 3. Insumos anexados

### 3.1 Formulário HTML (`Contratos Orien Soluções Contábeis 2026.html`)
Campos montados por JS (grupos `cliente`, `contrato`, `carta`):

| Grupo | Campo (id) | Rótulo |
| --- | --- | --- |
| cliente | `RAZAO` | Razão social |
| cliente | `CNPJ` | CNPJ |
| cliente | `ENDERECO` | Endereço completo da empresa (texto livre) |
| cliente | `REP` | Nome do representante |
| cliente | `CPF` | CPF do representante |
| cliente | `NACIONALIDADE` | Nacionalidade |
| cliente | `PROFISSAO` | Profissão |
| cliente | `ENDERECO_REP` | Endereço completo do representante (texto livre) |
| contrato | `NUMERO` | Número do contrato |
| contrato | `HONORARIOS` | Valor mensal do contrato |
| contrato | `DIA` | Dia do vencimento |
| contrato | `LOCAL` | Cidade/UF da assinatura |
| contrato | `DATA` | Data da assinatura |
| carta* | `ANTERIOR`, `CNPJ_ANTERIOR`, `ULTIMA_COMP`, `INICIO_DIA/MES/ANO`, `FIM_ANTERIOR`, `PRAZO`, `EMAIL_ORIEN`, `CONTATO_NOVO`, `TELEFONE_NOVO`, `EXERCICIO`, `PERIODO_BALANCETE` | Bloco opcional "Troca de escritório" |

\* O bloco **carta** gera documentos de *troca de escritório* (carta ao escritório
anterior etc.) — hoje faz parte do formulário, marcado por padrão.

### 3.2 Contrato (`Contrato - Modelo 2026.docx`)
Modelo Word com **campos de mala direta** (`MERGEFIELD`). Campos encontrados:

| MERGEFIELD | Significado |
| --- | --- |
| `N_do_Contrato` | Número do contrato |
| `Cliente_Razão_Social` | Razão social |
| `Endereço`, `Bairro`, `Cidade`, `Estado`, `CEP` | Endereço **estruturado** |
| `Cliente_CPFCNPJ` | CNPJ/CPF |
| `SÓCIO_ADMINISTRADOR` | Nome do sócio/representante |
| `CPF_SÓCIO_ADMINISTRADOR` | CPF do representante |
| `Valor_Total_dos_Serviços` | Honorário mensal (ex.: "R$280,00") |
| `Vencimento` | Dia do vencimento ("todo dia 20…") |

Cláusulas relevantes para o billing:
- **7ª**: honorário mensal, vencimento, reajuste anual, repasse da reforma tributária.
- **8ª**: **13º honorário** — 1 honorário extra no fim do ano, em 2 parcelas (nov/dez);
  proporcional se o contrato começar no meio do exercício.
- Assinam: **o cliente** (CONTRATANTE) e **a Orien** (CONTRATADA — 2 sócios: Adilson, Larissa).

## 4. Fluxo proposto (end-to-end) — **assina primeiro, Omie depois**

```
[Tela de onboarding no portal]  operador preenche: cliente + contrato (+ bloco troca*)
        │ submit (server action, server-side)
        ▼
[1] Validar + normalizar → grava Onboarding (rascunho) no banco
        ▼
[2] Gerar PDF do contrato (merge dos dados no modelo 2026, no servidor)
        ▼
[3] ClickSign: criar envelope → upload do PDF → signatário (SÓ o cliente)
        → requisitos (assinar + autenticar por e-mail) → ativar → notificar (WhatsApp + e-mail)
        │  guarda envelopeId/documentId no Onboarding
        ▼
[4]  … cliente assina no ClickSign …
        ▼
[5] Webhook `document_closed` → baixa o PDF assinado (link 5 min) → guarda no portal
        │  ❗ só AGORA dispara a parte Omie
        ▼
[6] Omie: UpsertCliente (idempotente, codigo_cliente_integracao = id do Onboarding)
        → IncluirContrato (recorrência: valor, nDiaFat, vigência) → Ativar contrato
        ▼
[7] Onboarding "concluído". O faturamento mensal fica com a Orien.
```
\* O bloco "troca de escritório" só **persiste os dados** (sem ação concreta).

Cada passo é um ponto de falha → estado **persistido por passo** e **retomável** pela
plataforma (mesma filosofia do lote retomável). Ver §9 e §10.

## 5. Mapeamento Formulário → Contrato → Omie → ClickSign

| Dado | Formulário | Merge contrato | Omie cliente | Omie contrato | ClickSign |
| --- | --- | --- | --- | --- | --- |
| Razão social | `RAZAO` | `Cliente_Razão_Social` | `razao_social` | — | — |
| CNPJ | `CNPJ` | `Cliente_CPFCNPJ` | `cnpj_cpf` | — | — |
| Endereço (estrut.) | `ENDERECO` (livre) ⚠️ | `Endereço`/`Bairro`/`Cidade`/`Estado`/`CEP` | `endereco`,`endereco_numero`,`bairro`,`cidade`,`estado`,`cep` | — | — |
| Representante | `REP` | `SÓCIO_ADMINISTRADOR` | `contato` | — | signatário (nome) |
| CPF rep. | `CPF` | `CPF_SÓCIO_ADMINISTRADOR` | — | — | signatário (CPF) |
| Nacionalidade/Profissão | `NACIONALIDADE`,`PROFISSAO` | (texto do contrato) | — | — | — |
| **E-mail do cliente** | **ausente** ⚠️ | — | `email` | — | signatário (email) |
| **Telefone do cliente** | **ausente** ⚠️ | — | `telefone1_*` | — | (SMS/WhatsApp auth?) |
| Nº contrato | `NUMERO` | `N_do_Contrato` | — | `cNumCtr` | — |
| Honorário | `HONORARIOS` | `Valor_Total_dos_Serviços` | — | valor do item | — |
| Dia vencimento | `DIA` | `Vencimento` | — | `nDiaFat` / vencimento | — |
| Data/Local assinatura | `DATA`,`LOCAL` | (texto) | — | `dVigInicial`? | — |

**Lacunas já evidentes** (⚠️):
1. **E-mail do cliente** — não é coletado, mas é obrigatório para a Omie e para o
   ClickSign (notificação do signatário). *Precisa entrar no formulário.*
2. **Endereço estruturado** — o formulário tem texto livre; o contrato e a Omie
   querem Bairro/Cidade/Estado/CEP separados. *Precisa estruturar (ou parsear via CEP).*
3. **Telefone do cliente** — o disparo de cobrança atual usa `telefone1_*` da Omie;
   se não for cadastrado agora, o cliente novo não recebe cobrança no WhatsApp.

## 6. Mapeamento da API Omie 🔎

**Convenções:** base `https://app.omie.com.br/api/v1`, só POST, envelope
`{ call, app_key, app_secret, param:[{…}] }`. Limites: 960 req/min por IP; 240/min
por IP+AppKey+método; 4 simultâneas (algumas 1); 100 registros/página. Caracteres
especiais vêm escapados (`&amp;` etc.) — decodificar ao comparar/gravar.

### 6.1 Cadastro do cliente — `geral/clientes`
- **`UpsertCliente`** (preferir ao `IncluirCliente`): idempotente pela chave
  `codigo_cliente_integracao` — é a **chave de idempotência** do onboarding.
  Campos confirmados no exemplo oficial: `codigo_cliente_integracao`, `razao_social`,
  `nome_fantasia`, `cnpj_cpf`, `email`, `telefone1_ddd`, `telefone1_numero`,
  `endereco`, `endereco_numero`, `bairro`, `cidade` ("São Paulo (SP)" ou código via
  `PesquisarCidades`), `estado`, `tags:{tag:"Cliente"}`.
  - 🔎 A confirmar no portal do dev: `cep`, `complemento`, `contato`, `pessoa_fisica`.
  - Retorna `codigo_cliente_omie` (guardar).
  - ⚠️ Nome usado em faturamento não pode começar com "Cliente".

### 6.2 Cobrança recorrente — `servicos/contrato` + `servicos/contratolote`
- Recorrência = **Contrato de Serviço**. `IncluirContrato` / `AlterarContrato`.
  Campos citados: `dVigInicial`, `dVigFinal`, `nDiaFat`. Demais (itens, cliente,
  parcelas, conta corrente, flag "não gera conta a receber", "enviar boleto") estão
  no portal do dev — 🔎 a confirmar o schema exato.
- **Ativação:** o contrato precisa ser **ativado** após criado (método/flag a confirmar).
- **Faturamento NÃO é automático.** A Omie só move o contrato para "Faturar Hoje"
  conforme vigência + `nDiaFat`. Para gerar os títulos, chama-se
  **`FaturarLoteContrato`** (`servicos/contratolote`, body `{cCodIntLote}`), que
  fatura todos os contratos de "Faturar Hoje". Checagem via `ListarLotesContrato`
  (status RUNNING/DONE/ERROR, `cMensagem`).
- ⚠️ **Gate da NFS-e:** em muitas prefeituras, a conta a receber só nasce **depois**
  que a NFS-e é autorizada (verde). Se a prefeitura rejeita, não há título. Existe
  flag de item "não gera conta a receber". → decisão importante (§10 Q).
- ✅ **Decidido (R1):** o **faturamento é da Orien**. O TicoBrei **não** chama
  `FaturarLoteContrato` nem agenda nada, e **não** se preocupa com NFS-e. Resta decidir
  (Q-A, §10) se o TicoBrei cadastra **só o cliente** ou **também cria+ativa o Contrato
  de Serviço** que define a recorrência.

> Fontes Omie: central de ajuda (artigos 6596048, 6596131, 498998, 8645043,
> 1372674, 5412721, 8112984). Schema de campos: portal do dev
> `app.omie.com.br/api/v1/geral/clientes/` e `/servicos/contrato/`.

## 7. Mapeamento da API ClickSign

**API v3 "envelopes"** (v1 "modelos" é legada). Formato **JSON:API**: corpo
`{ data: { type, attributes, relationships } }`.
- **Hosts:** sandbox `https://sandbox.clicksign.com` (sem validade jurídica),
  produção `https://app.clicksign.com`. Base `/api/v3`. Trocar de ambiente = trocar host + token.
- **Auth:** header `Authorization: <access_token>` **cru** (sem "Bearer"); nunca na URL.
  Headers `Content-Type` e `Accept` = `application/vnd.api+json`. Datas RFC 3339, respostas em UTC.
- ⚠️ Recurso de envelopes precisa estar **habilitado na conta** (senão 503 → ajuda@clicksign.com).

**Fluxo end-to-end (7 passos, confirmado no tutorial):**
1. **Criar envelope** — `POST /api/v3/envelopes`, `type:"envelopes"`. Attrs: `name`,
   `locale` (pt-BR), `auto_close` (default true → finaliza sozinho após a última assinatura),
   `deadline_at`, `default_subject` (≤100), `default_message`, `block_after_refusal`,
   `remind_interval` (1/2/3/7/14 ou null), `metadata`. Resp 201 → `data.id`, `status:"draft"`.
2. **Adicionar documento** — `POST /api/v3/envelopes/{id}/documents`, `type:"documents"`:
   - *Upload*: `filename` (pdf/doc/docx/…) + `content_base64` (`data:<mime>;base64,…`).
   - *Por modelo*: `filename` (.docx) + `template.key` (id do modelo) + `template.data`
     (mapa chave/valor que preenche as variáveis).
   - Resp 201 → `data.id`, `status:"draft"`, `links.files.original`.
3. **Adicionar signatário** — `POST /api/v3/envelopes/{id}/signers`, `type:"signers"`:
   `name` (≥2 palavras), `email` (obrigatório se canal e-mail), `phone_number` (10–11 díg.),
   `birthday`, `has_documentation` (default true → exige CPF+nascimento), `documentation`
   (CPF), `refusable`, `communicate_events` (`signature_request`: `email|whatsapp|sms`).
4. **Criar requisito(s)** — `POST /api/v3/envelopes/{id}/requirements`, `type:"requirements"`,
   com `relationships.document` + `.signer`. **2 por signatário:**
   - *Assinar*: `action:"agree"`, `role:"sign"`.
   - *Autenticar*: `action:"provide_evidence"`, `auth` ∈ `email, sms, whatsapp, pix,
     icp_brasil, selfie, official_document, …`.
5. **Ativar** — `PATCH /api/v3/envelopes/{id}` com `attributes.status:"running"` (sem volta a
   draft; exige ≥1 requisito de auth por signatário).
6. **Notificar** — ativar **não** envia sozinho: `POST /api/v3/envelopes/{id}/notifications`
   (`type:"notifications"`) dispara a todos os signatários.
7. **Aguardar webhook** → baixar o PDF assinado.

**Modelos (.docx):** criados por API — `POST /api/v3/templates` com `name` (termina em `.docx`),
`color` (opcional) e `content_base64` do .docx. CRUD: listar/editar/detalhe/excluir (editar
**não** troca o conteúdo — p/ mudar o arquivo, excluir e recriar). 🔎 Sintaxe das variáveis
simples no .docx não está documentada (só a de posição de assinatura `{{~position_sign_ID}}`);
confirmar em `reference/api-modelos` antes de optar por modelo.

**Webhooks:** `POST /api/v3/webhooks` com `endpoint`, `events[]`, `status`. Resp traz `secret`
(HMAC). **1 webhook por endpoint**; recebe eventos v1.9 **e** v3. Eventos são **por documento**:
- `document_closed` — "finalizado e pronto para download" → **melhor sinal de assinado**.
- `auto_close` — fim automático após a última assinatura (default). `sign` = por assinatura.
- Payload traz um objeto `document` com `status`, `finished_at` e `downloads` (relativos; não confiar).
- **Baixar o PDF assinado:** `GET /api/v3/envelopes/{id}/documents/{doc_id}` →
  `data.links.files.signed` (expira em **5 min** — baixar na hora do evento).

✅ **Decidido (R1):** é o **ClickSign** quem **notifica o cliente** (passo 6, canal próprio),
**não** o nosso Evolution. O TicoBrei cria o envelope, ativa e notifica.

> Fontes ClickSign: developers.clicksign.com — reference `api-criar-envelope`,
> `api-editar-envelope`, documents/signers/requirements, `detalhes-do-documento`,
> `api-criar-webhook`; docs `ambientes-autenticacao-e-formato`, `veja-como-funciona-na-prática`,
> `docs-modelos`, `evento-document-closed`/`-sign`/`-auto-close`.

## 8. Formulário no portal (substituir o HTML avulso?)

🟡 O HTML atual é uma página solta que gera o contrato no browser. Proposta:
reconstruí-lo como uma **tela do portal** (server action), reaproveitando auth/tenant,
para que o submit dispare o fluxo §4 no servidor (onde ficam as credenciais). A decidir
se mantemos a geração client-side do texto ou passamos tudo para o servidor.

## 9. Modelo de dados (proposta inicial) 🟡

Novas tabelas (espelhando o padrão SendBatch/BatchEvent retomável):

- **`Onboarding`** — um processo de entrada de cliente. Campos do formulário (cliente +
  contrato + bloco troca) + `clicksignEnvelopeId`, `clicksignDocumentId`, `pdfContratoUrl`,
  `pdfAssinadoUrl`, `codigoClienteOmie`, `nCodContratoOmie`,
  `status` (`rascunho → contrato_gerado → aguardando_assinatura → assinado → omie_ok →
  concluido`, + `erro_<passo>`), `codigoIntegracao` (idempotência Omie = id do Onboarding),
  timestamps. Credenciais ClickSign ficam no **Tenant** (cifradas), não aqui.
- **`OnboardingEvent`** — trilha de auditoria por passo (igual `BatchEvent`).

## 10. Árvore de decisões / perguntas em aberto

### Rodada 1 — decididas ✅
- **Quem preenche:** operador interno da Orien, nova **tela do portal**, submit server-side.
- **Troca de escritório:** entra na v1 **só para salvar os dados** do preenchimento —
  sem ação concreta (não gera documento, não chama API).
- **Campos faltantes:** adicionar **e-mail, telefone e endereço estruturado** do cliente
  (obrigatórios); endereço com autopreenchimento por **CEP (ViaCEP)** + número/complemento.
- **Faturamento recorrente:** **é da Orien.** TicoBrei não fatura nem agenda; sem NFS-e.
- **Disparo da assinatura:** é o **ClickSign** que notifica o cliente (canal próprio).

### Rodada 2 — decididas ✅
- **Escopo Omie (Q-A):** TicoBrei faz **UpsertCliente + IncluirContrato + ativar**; a Orien
  só roda o faturamento mensal.
- **Ordem do fluxo (Q-B):** **assina primeiro, Omie depois.** Só o **cliente** assina na v1
  (sem os sócios da Orien). O webhook de assinatura é o gatilho do cadastro na Omie.
- **Canal/auth (Q-C):** notificação por **WhatsApp** + e-mail (opcional); autenticação por e-mail.
- **Documento (Q-D):** **upload** de PDF gerado no servidor.
- **Número do contrato (Q-E):** **automático** por tenant (`2026/00001`), editável.
- **PDF assinado (Q-F):** guardar no portal na v1; **mover para drive/object storage** depois
  (não deixar no servidor) — requisito próximo (ver Q-N / §11).
- **Retomável (Q-G):** sim, reiniciável pela plataforma (padrão SendBatch/BatchEvent).
- **Credenciais (Q-H):** criar **tela de configuração** onde a Orien cadastra o acesso do
  ClickSign (token + ambiente + webhook secret), cifrado. Não precisamos das chaves — só do lugar.

### Rodada 3 — decididas ✅
- **Geração do PDF (Q-I):** **HTML→PDF** com Chromium headless (ex.: `@sparticuz/chromium`),
  portando o gerador que o formulário já tem.
- **Vigência (Q-K):** `dVigInicial` = **data da assinatura**; `dVigFinal` = +10 anos
  (indeterminado); vencimento = **fixar o dia** do campo `DIA`.
- **13º honorário (Q-L):** **fora** da automação — fica com o faturamento da Orien.
- **Webhook (Q-M):** URL pública **`https://garbai.com.br/api/clicksign/webhook`** (HTTPS/VPS),
  com verificação HMAC; roteamento ao onboarding por `metadata`/doc key. Dev via túnel (ngrok).
- **Destino do PDF (Q-N):** mirar **Google Drive** (v1 fica no servidor atrás de uma interface
  de storage, depois migra).

### Pendência — dado da Orien ⏳
- **Q-J "Molde" do Contrato de Serviço:** levantar com a Orien o **serviço** a usar, a **conta
  corrente**, a **categoria** e o **tipo de vencimento** do `IncluirContrato`. É o único item
  que falta para implementar; **não muda o desenho**, só preenche os valores. (Os nomes exatos
  dos campos de `IncluirContrato` saem do portal do dev / Postman na implementação.)

## 11. Riscos / pontos de atenção

- Credenciais ClickSign por tenant (cifradas, como Omie/Evolution).
- Idempotência em todos os passos (reenvio não pode duplicar cliente/contrato/envelope).
- Sandbox: Omie (app de teste) e ClickSign (sandbox) antes do go-live.
- LGPD: CPF/CNPJ e contrato assinado — armazenamento e acesso controlados.
- **Config por tenant:** nova tela onde a Orien cadastra o acesso ClickSign (token, ambiente
  sandbox/prod, webhook secret) — cifrado, como Omie/Evolution.
- **Webhook público:** `https://garbai.com.br/api/clicksign/webhook` acessível na internet
  (VPS + HTTPS) e verificando o HMAC do `secret`; rotear o evento ao onboarding certo.
- **PDF assinado → Google Drive:** v1 guarda no servidor, destino final é o **Google Drive**
  (API Google Drive; conta de serviço ou OAuth por tenant). Modelar atrás de uma **interface de
  storage** para trocar barato depois.
- **Geração de PDF no servidor:** se for HTML→PDF com Chromium headless, pesa no VPS — avaliar.
- **Add-ons:** confirmar com a Orien o add-on de **Contrato de Serviço** (Omie) e o recurso de
  **envelopes** (ClickSign) antes do go-live.

## 12. Próximos passos (fases de implementação)

1. **Config do tenant (ClickSign):** campos cifrados no `Tenant` (token, ambiente sandbox/prod,
   webhook secret) + tela de cadastro. Levantar o "molde" do contrato Omie (Q-J) com a Orien.
2. **Modelo de dados:** `Onboarding` + `OnboardingEvent` (migration Prisma).
3. **Tela de onboarding:** reconstruir o formulário como tela do portal (cliente + contrato +
   e-mail/telefone/endereço via ViaCEP + bloco troca só-salvar), via server action.
4. **Gerador de PDF:** template HTML do contrato (portar o gerador) + HTML→PDF.
5. **Integração ClickSign:** envelope → upload → signatário (cliente) → requisitos → ativar →
   notificar; guardar ids; `/api/clicksign/webhook` (HMAC) → baixar o PDF assinado.
6. **Integração Omie:** `UpsertCliente` + `IncluirContrato` + ativar, disparados pelo webhook de
   assinatura; idempotência por `codigo_cliente_integracao`.
7. **Retomada:** estado por passo + reprocessar o passo que falhou (padrão lote retomável).
8. **Storage → Google Drive:** interface de storage; começar no servidor, migrar p/ Drive.
9. **Sandboxes:** testar com o app de teste da Omie e o sandbox do ClickSign antes do go-live.
