# Especificação — Onboarding de Cliente (Contrato → ClickSign → Omie)

> Spec de implementação derivada de [plano-onboarding-contrato.md](plano-onboarding-contrato.md)
> (sessão `/grill-with-docs` + `/to-spec`). Fonte das decisões: Rodadas 1–3.
> **Convenções:** RF = requisito funcional; RNF = não-funcional. 🔎 = detalhe a confirmar
> no portal do dev na implementação. ⏳ = pendência de dado da Orien.

## 0. Escopo

**Dentro (v1):** tela de onboarding no portal → geração do PDF do contrato → coleta da
assinatura **do cliente** no ClickSign → ao assinar, cadastro do cliente e criação+ativação
do contrato de serviço recorrente na Omie. Fluxo retomável, multi-tenant, credenciais cifradas.

**Fora (v1):** o faturamento mensal (gerar títulos/boletos e NFS-e) e o 13º honorário — tudo
da **Orien**; assinatura dos sócios da Orien; anexar o PDF de volta na Omie.

## 1. Atores e pré-requisitos

- **Operador** (role `gerencial`/`admin_escritorio`) preenche e acompanha o onboarding.
- **Cliente** recebe e assina o contrato pelo ClickSign (canal WhatsApp + e-mail).
- **Pré-requisitos de conta** (RNF-1): add-on **Contrato de Serviço** na Omie; recurso
  **Envelopes (v3)** habilitado no ClickSign; domínio público `garbai.com.br` (HTTPS) para webhook.

## 2. Configuração por tenant

- **RF-1** Estender `Tenant` com credenciais ClickSign **cifradas** (AES-256-GCM, padrão atual):
  `clicksignToken`, `clicksignAmbiente` (`sandbox`|`producao`), `clicksignWebhookSecret`.
- **RF-2** Estender `Tenant` com o **molde do contrato de serviço** (⏳ Q-J, valores da Orien):
  serviço, conta corrente e categoria. O vencimento é sempre dia fixo (`DIA`).
- **RF-3** Tela de configuração (reaproveitar `ConfigForm`/`app/config`) onde o admin do tenant
  cadastra RF-1 e RF-2. Valores cifrados nunca chegam ao browser (só o servidor lê).

## 3. Formulário de onboarding

- **RF-4** Reconstruir o HTML avulso como **tela do portal** (atrás do login, server action);
  o submit roda **no servidor**.
- **RF-5** Campos do **cliente**: `RAZAO`, `CNPJ` (14 díg.), `ENDERECO`→estruturado, `REP`,
  `CPF` (11 díg.), `NACIONALIDADE`, `PROFISSAO`, `ENDERECO_REP`.
- **RF-6** Campos **novos obrigatórios**: `EMAIL` (cliente/signatário), `TELEFONE`
  (WhatsApp, DDD+número), e **endereço estruturado**: `CEP`, `LOGRADOURO`, `NUMERO_END`,
  `COMPLEMENTO`, `BAIRRO`, `CIDADE`, `UF`.
- **RF-7** `CEP` com **autopreenchimento via ViaCEP**; usuário completa número/complemento.
- **RF-8** Campos do **contrato**: `NUMERO` (auto, RF-9), `HONORARIOS` (R$), `DIA` (1–31),
  `LOCAL`, `DATA`.
- **RF-9** `NUMERO` **gerado automaticamente** por tenant (sequência anual `AAAA/NNNNN`),
  editável pelo operador; garantir unicidade por tenant.
- **RF-10** Bloco **"migração contábil"** (antes "troca de escritório"): gera e envia dois
  documentos ao cliente pelo WhatsApp. Ver [migracao-contabil.md](specs/migracao-contabil.md).
- **RF-11** Validações: CNPJ/CPF (tamanho + dígitos), e-mail, telefone (10–11 díg.),
  honorário > 0, dia 1–31. Rejeitar submit incompleto.

## 4. Máquina de estados do Onboarding

```
rascunho ──gerar PDF──▶ contrato_gerado ──criar+ativar+notificar envelope──▶ aguardando_assinatura
   │                                                                              │
   │                                                              webhook document_closed
   │                                                                              ▼
   │                                                                          assinado
   │                                                      UpsertCliente+IncluirContrato (ativo)
   │                                                                              ▼
   └──(qualquer passo falha)──▶ erro_<passo> ──retomar──▶ (reexecuta só o passo)   omie_ok ─▶ concluido
```

- **RF-12** Estado persistido **por passo**; `erro_<passo>` guarda a mensagem.
- **RF-13** **Retomável** pela plataforma: reexecutar a partir do passo que falhou, sem refazer
  os concluídos (espelha `SendBatch`/recuperação de lote).
- **RF-14** **Idempotência por passo** (ver RF-21, RF-24): reenvio nunca duplica cliente,
  contrato ou envelope.

## 5. Geração do PDF do contrato

- **RF-15** Gerar o contrato por **HTML→PDF** (Chromium headless, ex. `@sparticuz/chromium` +
  `puppeteer-core`), portando a lógica de montagem de texto do formulário para um **template
  server-side**.
- **RF-16** Mapear dados → texto do contrato (modelo 2026):
  | Campo contrato | Origem |
  | --- | --- |
  | Razão social | `RAZAO` |
  | CNPJ | `CNPJ` |
  | Endereço/Bairro/Cidade/UF/CEP | campos estruturados (RF-6) |
  | Sócio administrador + CPF | `REP` + `CPF` |
  | Nacionalidade/Profissão | `NACIONALIDADE`/`PROFISSAO` |
  | Nº do contrato | `NUMERO` |
  | Honorário mensal (R$ + extenso) | `HONORARIOS` |
  | Dia de vencimento | `DIA` |
  | Local/Data | `LOCAL`/`DATA` |
- **RF-17** Guardar o PDF **não assinado** (`pdfContratoUrl`) via interface de storage (§9).

## 6. Integração ClickSign (API v3 "envelopes")

Base: `https://{sandbox|app}.clicksign.com/api/v3`. Headers: `Authorization: <token>` (cru,
sem "Bearer"), `Content-Type` e `Accept` = `application/vnd.api+json`. Corpo JSON:API.

- **RF-18 Criar envelope** — `POST /envelopes`
  ```json
  {"data":{"type":"envelopes","attributes":{"name":"Contrato <NUMERO> - <RAZAO>",
    "locale":"pt-BR","auto_close":true,"block_after_refusal":true,
    "metadata":{"onboardingId":"<id>","tenantId":"<id>"}}}}
  ```
  Guardar `data.id` em `clicksignEnvelopeId`.
- **RF-19 Adicionar documento (upload)** — `POST /envelopes/{id}/documents`
  ```json
  {"data":{"type":"documents","attributes":{"filename":"contrato-<NUMERO>.pdf",
    "content_base64":"data:application/pdf;base64,<...>",
    "metadata":{"onboardingId":"<id>","tenantId":"<id>"}}}}
  ```
  A `metadata` do documento é a que volta nos avisos do webhook.
  Guardar `data.id` em `clicksignDocumentId`.
- **RF-20 Adicionar signatário (cliente)** — `POST /envelopes/{id}/signers`
  ```json
  {"data":{"type":"signers","attributes":{"name":"<REP>","email":"<EMAIL>",
    "phone_number":"<DDD+numero>","has_documentation":true,"documentation":"<CPF>",
    "communicate_events":{"signature_request":"whatsapp","document_signed":"whatsapp"}}}}
  ```
  (e-mail segue como canal opcional de notificação).
- **RF-21 Requisitos (2)** — `POST /envelopes/{id}/requirements`, cada um com
  `relationships.document.data{type:"documents",id}` + `relationships.signer.data{type:"signers",id}`:
  - assinar: `{"attributes":{"action":"agree","role":"sign"}}`
  - autenticar: `{"attributes":{"action":"provide_evidence","auth":"email"}}`
- **RF-22 Ativar** — `PATCH /envelopes/{id}` `{"data":{"id":"<id>","type":"envelopes",
  "attributes":{"status":"running"}}}` (exige ≥1 requisito de auth por signatário).
- **RF-23 Notificar** — `POST /envelopes/{id}/notifications` `{"data":{"type":"notifications",
  "attributes":{}}}` (ativar não envia sozinho).
- **RF-24 Idempotência:** se `clicksignEnvelopeId` já existe no Onboarding, **não** recriar;
  retomar do subpasso pendente.

### 6.1 Webhook
- **RF-25** Registrar 1 webhook por conta ClickSign — `POST /webhooks`
  ```json
  {"data":{"type":"webhooks","attributes":{"endpoint":"https://garbai.com.br/api/clicksign/webhook",
    "status":"active","events":["document_closed","auto_close","refusal"]}}}
  ```
  Guardar o `secret` (HMAC) em `clicksignWebhookSecret`.
- **RF-26** Endpoint `POST /api/clicksign/webhook` (rota Next.js):
  - verifica o **HMAC** com o `secret` do tenant;
  - identifica o Onboarding por `document.metadata.onboardingId`; sem ele, registra no log e responde 202;
  - em `document_closed` → estado `assinado`, dispara §7;
  - em `auto_close` → sem ação (o PDF assinado pode ainda não estar pronto);
  - em `refusal` → estado `erro_assinatura` (operador decide reenviar).
- **RF-27 Baixar o PDF assinado** — `GET /envelopes/{id}/documents/{docId}` →
  `data.links.files.signed` (expira em **5 min** → baixar na hora) → salvar (`pdfAssinadoUrl`, §9).

## 7. Integração Omie (disparada pelo "assinado")

Base `https://app.omie.com.br/api/v1`, só POST, envelope
`{call, app_key, app_secret, param:[{…}]}`. Reusar `omieCall()` de `lib/omie.ts`.

- **RF-28 UpsertCliente** — `POST geral/clientes/`, `call:"UpsertCliente"`:
  ```json
  {"codigo_cliente_integracao":"<onboardingId>","razao_social":"<RAZAO>",
   "cnpj_cpf":"<CNPJ>","email":"<EMAIL>","telefone1_ddd":"<DDD>","telefone1_numero":"<num>",
   "endereco":"<LOGRADOURO>","endereco_numero":"<NUMERO_END>","complemento":"<COMPLEMENTO>",
   "bairro":"<BAIRRO>","cidade":"<CIDADE (UF)>","estado":"<UF>","cep":"<CEP>",
   "tags":{"tag":"Cliente"}}
  ```
  - `codigo_cliente_integracao` = **id do Onboarding** (chave de idempotência).
  - Guardar `codigo_cliente_omie` da resposta. 🔎 confirmar `cep`/`complemento`/`pessoa_fisica`.
  - ⚠️ nome não pode começar com "Cliente".
- **RF-29 IncluirContrato** — `POST servicos/contrato/`, `call:"IncluirContrato"`:
  - cabeçalho: cliente = `codigo_cliente_omie`; `cNumCtr` = `NUMERO`; `dVigInicial` = data da
    assinatura; `dVigFinal` = +10 anos; `nDiaFat` = **1** (fixo); vencimento = `DIA` (fixar dia do mês); tipo de
    faturamento **mensal**; conta corrente/categoria/serviço = **molde do tenant** (RF-2).
  - item: valor = `HONORARIOS`; descrição/serviço do molde.
  - Campos conforme a [documentação](https://app.omie.com.br/api/v1/servicos/contrato/):
    `cabecalho` (`cTipoFat:"01"`), `infAdic` (`cCodCateg`, `nCodCC`), `vencTextos`
    (`cTpVenc:"002"`, `nDiaFixo`) e `itemCabecalho` (`codServico`, `quant`, `valorUnit`).
  - `cCodIntCtr` = últimos 20 caracteres do id do Onboarding (limite da Omie).
  - Guardar `nCodCtr` em `nCodContratoOmie`.
- **RF-30 Ativar contrato** — o contrato já é incluído ativo (`cCodSit:"10"`), sem segunda chamada.
- **RF-31 Idempotência:** se `codigo_cliente_omie`/`nCodContratoOmie` já preenchidos, não repetir.
- **RF-32** Faturamento mensal (`FaturarLoteContrato`), NFS-e e 13º **não** são chamados pelo
  TicoBrei — responsabilidade da Orien. `omieCall()` só aceita as operações listadas em
  `OPERACOES_PERMITIDAS`; qualquer outra é recusada antes de sair do portal.

## 8. Modelo de dados (Prisma)

- **RF-33** `Onboarding`: `id`, `tenantId`, `criadoPorId`, campos do formulário (cliente +
  contrato + bloco troca, estruturados), `status` (enum §4), `clicksignEnvelopeId`,
  `clicksignDocumentId`, `pdfContratoKey`, `pdfAssinadoKey`, `codigoClienteOmie`,
  `nCodContratoOmie`, `erroMsg`, timestamps. Índices por `tenantId` e `status`.
- **RF-34** `OnboardingEvent`: trilha por passo/resultado (igual `BatchEvent`):
  `onboardingId`, `tipo`, `mensagem`, `criadoEm`.
- **RF-35** Numeração: sequência por tenant/ano para RF-9 (tabela ou coluna contador).

## 9. Storage do PDF

- **RF-36** Abstrair numa **interface de storage** (`put(key,bytes)`, `getUrl(key)`).
- **RF-37** v1: implementação em **servidor/banco**. Futuro: **Google Drive** (API Google
  Drive; conta de serviço ou OAuth por tenant) — trocar só a implementação da interface.

## 10. Requisitos não-funcionais

- **RNF-2 Segurança:** credenciais Omie/ClickSign cifradas, só no servidor; HMAC no webhook;
  nunca logar token/CPF em claro.
- **RNF-3 LGPD:** CPF/CNPJ e contrato assinado com acesso restrito ao tenant; retenção conforme
  lei; eliminação ao encerrar (futuro).
- **RNF-4 Rate limits Omie:** 960/min IP, 240/min IP+AppKey+método, ≤4 simultâneas; decodificar
  entidades HTML (`&amp;` etc.) ao gravar/comparar nomes.
- **RNF-5 Ambientes:** testar em app de teste da Omie + sandbox ClickSign antes do go-live;
  webhook em dev via túnel (ngrok).
- **RNF-6 Multi-tenant:** todo acesso e credencial isolados por `tenantId`.

## 11. Critérios de aceite (v1)

1. Operador preenche o formulário completo (com e-mail, telefone e endereço por CEP) e submete.
2. É gerado o PDF do contrato com os dados corretos e número automático.
3. O cliente recebe o pedido de assinatura por WhatsApp (e e-mail), e assina.
4. O webhook `document_closed` é recebido, validado (HMAC) e o PDF assinado é arquivado.
5. **Só após** a assinatura, o cliente é criado/atualizado na Omie e o Contrato de Serviço é
   criado e **ativado** (recorrência mensal no dia escolhido).
6. Qualquer passo que falhe deixa o onboarding em `erro_<passo>` e é **retomável** sem duplicar
   cliente/contrato/envelope.
7. Nenhuma ação de faturamento/NFS-e é disparada pelo TicoBrei.

## 12. Dependências em aberto

- ⏳ **Q-J (molde do contrato Omie):** serviço, conta corrente, categoria —
  **da Orien**. Bloqueia o RF-29; não bloqueia o resto.
- Testar o `IncluirContrato` em um app de teste da Omie.
- 🔎 Campos `cep`/`complemento`/`pessoa_fisica` do `UpsertCliente` (portal do dev).
- Confirmar add-ons contratados (RNF-1) com a Orien.
