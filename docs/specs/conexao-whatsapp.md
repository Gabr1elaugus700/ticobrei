# Spec: Conectar o WhatsApp pelo portal

> Vocabulário: ver [CONTEXT.md](../../CONTEXT.md). Termo-chave: **conexão do WhatsApp**.

## Problema

Para conectar o WhatsApp do escritório, alguém precisa entrar na Evolution. Quem usa
o portal não consegue conectar sozinho nem sabe se o WhatsApp está conectado.

## Solução

1. Um **indicador** no canto superior direito, ao lado do nome e da sigla do
   escritório, mostra o status da instância da Evolution daquele escritório.
2. Um **modal**, aberto pelo indicador, conecta o WhatsApp por **QR Code** ou por
   **código de pareamento**.

A instância continua sendo criada e configurada pelo administrador (URL, instância e
API Key), como hoje. Quem conecta não vê esses dados. Não há campo novo no banco nem
variável de ambiente nova.

## Regras

- **R1.** Qualquer usuário logado do escritório pode conectar.
- **R2.** Cada usuário só vê e conecta a instância do próprio escritório.
- **R3.** A API Key da Evolution nunca vai para o navegador. O QR Code e o código
  de pareamento não são gravados nem registrados em log.
- **R4.** O nome da instância é sempre o nome do escritório, no formato do `slug`
  (ex.: `orien`). Não há dois escritórios nem duas instâncias com o mesmo nome.
- **R5.** Cada instância tem a própria API Key, gerada quando ela é criada. O portal a
  guarda cifrada, no cadastro do escritório.
- **R6.** Uma conexão ativa nunca é derrubada por abrir o modal ou trocar de opção.

## Telas

### Indicador no topo

Aparece em todas as telas com o cabeçalho, inclusive no celular (só o ícone e a cor).

| Status | Texto | Cor | Ao clicar |
|---|---|---|---|
| `open` | WhatsApp conectado | Verde | Modal com a confirmação |
| `connecting` | Conectando | Laranja | Modal de conexão |
| `close` | WhatsApp desconectado | Vermelho | Modal de conexão |
| Evolution não respondeu ou recusou | WhatsApp indisponível | Cinza | Modal com o motivo |
| Escritório sem instância configurada | Não aparece | — | — |

- Consulta ao abrir a página e a cada 30 segundos, só com a aba visível.
- É carregado depois da página: a Evolution lenta ou fora do ar não atrasa a tela.

### Modal "Conectar WhatsApp"

Duas opções, com QR Code como padrão:

- **QR Code:** mostra a imagem e o passo a passo: *WhatsApp → Aparelhos conectados →
  Conectar um aparelho*.
- **Código de pareamento:** pede o número com DDD, já com +55, e mostra o código de
  8 caracteres no formato `ABCD-1234`, com botão de copiar. Passo a passo: *Aparelhos
  conectados → Conectar um aparelho → Conectar com número de telefone*.

Comportamento comum:

- Consulta o portal a cada 3 segundos e troca o QR Code ou o código quando a Evolution
  gera outro.
- Ao conectar, mostra "WhatsApp conectado" e atualiza o indicador.
- Após 3 minutos sem conexão, para de consultar e oferece **Gerar novo código**.
- Se a Evolution falhar, mostra o motivo e **Tentar de novo**: API Key recusada,
  instância inexistente ou Evolution sem resposta. O detalhe vai para o log.
- Fechar o modal interrompe as consultas.

## Nome e API Key da instância

- **Por que o `slug`:** é o nome do escritório sem espaços nem acentos, próprio para a
  URL da Evolution, e o banco já impede repetição. O campo `nome` pode se repetir e
  mudar.
- **Novo escritório:** o campo Instância deixa de ser digitado e é preenchido com o
  `slug`. A API Key da instância continua obrigatória e é salva em `evolutionApiKey`.
- **Config:** a Instância passa a ser só leitura. Se for diferente do `slug`, aparece a
  opção de mudar para ele. Mudar o nome do escritório não muda a instância.
- **Orien:** a instância se chama `orien` e é a **já ativa**, com a API Key dela, sem
  reconectar. O seed e o `.env.example` trazem `omie` como nome da instância, o que
  está errado (Omie é o sistema de cobrança): passam a usar `orien`. Antes de
  implantar, conferir na Evolution se a instância ativa tem mesmo esse nome, porque a
  versão 2.3.7 não tem chamada para renomear.
- **Se for preciso recriar a da Orien:** criar `orien` na Evolution, salvar o nome e a
  nova API Key e conectar pelo modal. Só depois apagar a antiga.

## Implementação

### Evolution 2.3.7

As chamadas foram conferidas no código dessa versão. Todas usam a URL, a instância e a
API Key já salvas no escritório.

| Ação | Chamada |
|---|---|
| Status | `GET /instance/connectionState/{instância}` → `instance.state` |
| QR Code | `GET /instance/connect/{instância}` → `base64` |
| Código de pareamento | `GET /instance/connect/{instância}?number=55DDDNUMERO` → `pairingCode` |
| Encerrar a tentativa atual | `DELETE /instance/logout/{instância}` |

Cuidados:

- **O indicador só usa `connectionState`.** Chamar `connect` numa instância
  desconectada inicia uma nova tentativa.
- **Do QR Code para o código de pareamento:** com uma tentativa em andamento, a
  Evolution ignora o número e devolve só o QR Code. É preciso conferir que o status
  **não** é `open` e que não é uma sessão já pareada reconectando (o
  `connectionStatus` do `fetchInstances` continua `open`), encerrar a tentativa, esperar `close` e chamar `connect` com o
  número. O mesmo vale para trocar o número.
- O código de pareamento pode não vir na primeira resposta. As consultas seguintes o
  trazem.
- `connect` pode devolver `{ error: true }` com HTTP 200, e devolve o status em vez do
  QR Code quando já está conectado. `logout` devolve 400 se já estiver desconectado, o
  que conta como sucesso.
- Limite de 10 segundos por chamada.

### Código

- `lib/whatsapp.ts`: status, conexão e encerramento da tentativa.
- `app/api/whatsapp/route.ts`: status (`GET`), consultado pelo indicador.
- `app/actions/whatsapp.ts`: iniciar por QR Code, iniciar por número e acompanhar.
  Acompanhar nunca inicia uma tentativa.
- `components/WhatsappStatus.tsx`: indicador e modal, usado no `AppHeader`.
- O escritório vem sempre da sessão, nunca de um parâmetro.

## Critérios de aceite

- [ ] O indicador mostra o status certo e muda sozinho após conectar ou desconectar.
- [ ] Conecta por QR Code.
- [ ] Conecta por código de pareamento, inclusive depois de abrir o QR Code.
- [ ] QR Code e código de pareamento se renovam sem fechar o modal.
- [ ] Com a Evolution fora do ar, o portal abre normalmente.
- [ ] Nenhuma resposta ao navegador contém a API Key.
- [ ] Um escritório novo é salvo com a instância igual ao `slug` e a API Key cifrada.
- [ ] A Orien aparece como conectada sem ler QR Code nem recriar a instância.
- [ ] Um usuário não consulta nem conecta a instância de outro escritório.

Testes automatizados (vitest) para a leitura das respostas da Evolution, a validação do
número e a decisão de encerrar ou não a tentativa atual.

## Fora do escopo

1. Criar a instância pelo portal.
2. Botão de desconectar. Dá para remover o aparelho pelo próprio celular.
3. Bloquear o disparo ou pausar o lote quando o WhatsApp está desconectado.
4. Avisar a queda por WhatsApp ou e-mail.
