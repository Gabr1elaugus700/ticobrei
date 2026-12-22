# Spec: Lote do dia a partir do webhook da Omie

> Vocabulário: ver [CONTEXT.md](../../CONTEXT.md). Termos-chave: **título**,
> **faturamento**, **lote do dia**, **lote manual**, **revisão**, **disparo**.

## Problema

O operador fatura na Omie, depois entra no portal, consulta os títulos, seleciona
e monta o lote. A montagem poderia ser automática, porque a Omie avisa por webhook
quando um título é faturado.

Uma tentativa anterior com o n8n derrubava o servidor em faturamentos de 150 a 200
títulos. A causa não foi confirmada. A hipótese atual é que o n8n respondia rápido
e acumulava execuções pesadas.

## Solução

A Omie avisa o portal a cada título faturado. O portal grava o aviso, responde na
hora e o worker monta o **lote do dia**, que fica em rascunho até o operador
revisar e confirmar. O fluxo manual continua existindo.

```
Omie → endpoint (grava, responde 200) → worker (monta o lote do dia)
     → operador revisa e confirma → worker (confere e envia)
```

## Histórias de usuário

1. Como operador, quero encontrar pronto o lote dos títulos que faturei, para não
   precisar consultar e selecionar um por um.
2. Como operador, quero ver na home que há lote aguardando revisão.
3. Como operador, quero remover um título na revisão sem que ele volte sozinho.
4. Como operador, quero corrigir um telefone na Omie e atualizar o lote sem
   precisar recriá-lo.
5. Como operador, quero que títulos pagos, cancelados ou vencidos não sejam
   cobrados, e saber quais saíram e por quê.
6. Como operador, quero que o mesmo título não seja cobrado duas vezes por engano.
7. Como administrador, quero ligar o recurso e obter a URL do webhook do meu
   escritório.

## Regras de negócio

### Entrada no lote

| Aviso da Omie | O que o portal faz |
|---|---|
| `Financas.ContaReceber.BoletoGerado` | Inclui o título |
| `Financas.ContaReceber.Incluido` | Inclui se for PIX; senão, ignora e espera o `BoletoGerado` |
| `BoletoCancelado`, `Excluido`, `BaixaRealizada` | Retira o título, se ainda não foi enviado |
| Qualquer outro | Ignora |

- **R1.** Há um lote por **data de faturamento** (data de registro na Omie), com
  um ou 200 títulos, avulsos incluídos. A hora de chegada do aviso não conta.
- **R2.** Não entra título vencido, já enviado (por qualquer lote) ou removido em
  uma revisão. O que vence hoje ainda não está vencido.
- **R3.** O mesmo título aparece no máximo uma vez nos lotes do dia, mesmo que o
  aviso se repita.
- **R4.** Lote disparado não recebe mais títulos. Os que chegarem formam outro
  lote do mesmo dia.
- **R5.** Lote não revisado continua em rascunho nos dias seguintes.
- **R6.** Título retirado por `BoletoCancelado` pode voltar se um novo boleto for
  gerado. Título removido pelo operador, não.

### Revisão e disparo

- **R7.** Nada é enviado sem confirmação do operador.
- **R8.** Imediatamente antes de cada envio, o worker consulta o título na Omie.
  Se estiver pago, cancelado ou vencido, retira do envio e registra o motivo.
- **R9.** O lote do dia pula título já enviado ou em envio por outro lote. O lote
  manual avisa o operador, que pode confirmar a repetição.
- **R10.** Link de boleto ou PIX ausente no envio vira erro, com o reenvio manual
  que já existe. Se a consulta da R8 falhar, também vira erro: na dúvida, não envia.

## Decisões de implementação

### Endpoint: `POST /api/omie/webhook/[token]`

Não chama a Omie nem a Evolution. O limite da Omie é de 7 segundos, e uma falha
nossa bloqueia os avisos seguintes.

| Situação | Resposta |
|---|---|
| Token desconhecido | `404`, sem gravar |
| Recurso desligado no escritório | `200`, sem gravar |
| Aviso repetido | `200`, sem gravar de novo |
| `appKey` de outra conta, JSON inválido ou tópico sem interesse | `200`, gravado como `ignorado` com o motivo |
| Aviso válido | `200`, gravado como `pendente` e enfileirado |
| Falha ao gravar no banco | `500`, para a Omie tentar de novo |

- Se a gravação funcionar e o enfileiramento falhar, responde `200`. A varredura
  descrita abaixo recupera o aviso.
- O token é aleatório, com pelo menos 32 bytes. O banco guarda só o hash, e a URL
  aparece uma única vez, ao ser gerada. Gerar outra invalida a anterior.
- O token não pode ir para os logs da aplicação. O log do proxy deve omiti-lo.

### Dados

O projeto usa `prisma db push`, sem migrations. As mudanças só adicionam campos e
tabelas ou tornam um campo opcional.

- **`Tenant`**: `loteDoDia` (booleano, padrão `false`) e `omieWebhookTokenHash`
  (opcional, com índice).
- **`SendBatch`**: `origem` (`manual` | `dia`, padrão `manual`) e
  `dataFaturamento` (preenchida só em `dia`). `criadoPorId` passa a ser opcional,
  porque o lote do dia não tem autor.
- **`BatchItem`**: novo status `retirado`, com o motivo em `erroMsg`.
- **`OmieEvento`** (nova): escritório, chave de idempotência, tópico, corpo
  recebido, status (`pendente` | `processado` | `ignorado` | `erro`), motivo,
  tentativas, próxima tentativa e data de recebimento. É única por escritório e
  chave, que é o id da mensagem ou, se não houver, o hash do corpo.
- **`TituloControle`** (nova): uma linha por escritório e `codLancamento`, com
  `enviadoEm` e `removidoEm`.

`TituloControle` é necessária porque `removerItem` e `excluirLote` apagam os
registros. Sem ela, descartar um lote faria o portal esquecer o que já foi enviado
ou removido. Os dois fluxos gravam nela, e a implantação a preenche com os itens já
enviados que existem no banco.

### Processamento dos avisos

- Nova fila `processar-evento-omie`, consumida pelo worker atual.
- Os avisos de um escritório são processados **um por vez, na ordem de chegada**.
  Assim, um cancelamento não passa à frente da inclusão, e dois avisos não criam
  dois lotes para o mesmo dia.
- Para incluir um título, o worker consulta o título e o cliente na Omie, aplica
  R1 a R3 e adiciona ao lote em rascunho daquela data, criando-o se preciso.
- Incluir no lote e confirmar o disparo disputam o mesmo registro. As duas
  operações travam o lote na transação e conferem se ele ainda está em `rascunho`.
- Falha da Omie gera nova tentativa em 1, 5, 15 e 60 minutos. Depois disso o aviso
  fica em `erro` e aparece para o operador. Um aviso em espera não segura os de
  outros títulos, só os seguintes do **mesmo** título.
- Uma varredura por minuto, e também na subida do worker, reenfileira os avisos
  pendentes cuja hora chegou.

### Mudanças no envio

- `lib/omie.ts` ganha a consulta de um título (`ConsultarContaReceber`) e
  `OmieTitulo` ganha a data de registro.
- `processarLote` aplica R8 e R9 antes de cada item. O item retirado não consome o
  intervalo anti-bloqueio.
- O link continua sendo buscado na hora, porque o do boleto expira em 24 horas.
- "Hoje" é sempre calculado em `America/Sao_Paulo`.

### Telas

- **Home:** destaque "Lote de 21/12: 87 títulos aguardando revisão", com link, um
  por lote do dia em rascunho. Avisos em `erro` aparecem ali, com a opção de tentar
  de novo. Os indicadores do mês não contam lotes em rascunho nem itens
  `retirado`; hoje os rascunhos entram em "aguardando" e baixam o percentual
  entregue.
- **Lote:** mostra a origem e a data de faturamento. Em rascunho, ganha o botão
  "Atualizar telefones", que consulta cada cliente uma vez. Após o disparo, lista
  os retirados com o motivo.
- **Lote manual:** avisa quais títulos já foram enviados antes de confirmar.
- **Configurações:** liga o recurso e gera a URL do webhook.

## Etapas de entrega

### 1. Receber e gravar

Endpoint, token, configuração e `OmieEvento`, sem processar nada. O enfileiramento
entra na etapa 3, junto com o worker que consome a fila: até lá, os avisos ficam
só gravados como `pendente`. A limpeza do corpo após 30 dias também entra nela.

- [ ] Cada linha da tabela de respostas se comporta como descrito.
- [ ] 200 avisos simultâneos são gravados sem perda nem repetição, cada um
      respondido em menos de 1 segundo.

### 2. Validar com faturamento real (bloqueia a etapa 3)

Com o webhook ativo na Orien, faturar 1 boleto e 1 PIX, e depois cancelar um
título de teste. Nada é enviado nesta etapa.

- [ ] Os cinco tópicos existem na conta, com esses nomes.
- [ ] O corpo traz o código do título.
- [ ] O corpo traz `appKey` e um id de mensagem. Sem `appKey`, a autenticação fica
      só no token. Sem id, vale o hash do corpo.
- [ ] A consulta do título devolve a data de registro, e o tipo PIX vem como `PIX`.
- [ ] Um faturamento em lote real mostra o ritmo de chegada dos avisos.

Os exemplos recebidos, sem dados pessoais, viram casos de teste. Se algo divergir,
esta spec é corrigida antes de seguir.

### 3. Montar o lote do dia

Processamento, `TituloControle`, destaque na home e revisão.

- [ ] R1 a R6 atendidas, incluindo aviso repetido e título que chega após o disparo.
- [ ] Worker desligado durante o faturamento: ao voltar, o lote fica completo.

### 4. Proteger o envio

Conferência antes do envio, repetição, "Atualizar telefones" e retirados.

- [ ] R7 a R10 atendidas.
- [ ] Título pago entre a revisão e o envio não é cobrado.

O recurso só deve ser usado para disparar **depois da etapa 4**. Até lá, os lotes
do dia da Orien servem para comparação com o fluxo manual.

## Testes

- **Automatizados (vitest):** decisão por aviso (tópico + título → incluir, retirar
  ou ignorar), regra de entrada (R2), conferência antes do envio (R8 e R9), leitura
  do payload, chave de idempotência e "hoje" perto da meia-noite. Todas como funções
  puras, no padrão de `lib/omie.test.ts`.
- **Com banco:** aviso repetido, disputa entre inclusão e disparo, e a rajada de 200.
- **Manual:** telas e um disparo real para um número de teste.

## Fora do escopo

1. Envio sem revisão.
2. Aviso ao operador por WhatsApp.
3. Título que vira PIX depois de criado, que segue no fluxo manual. O portal também
   não gera PIX na Omie.
4. Mensagem diferente para boleto e PIX.

## Decisões tomadas ao escrever, a confirmar

Estes pontos não foram discutidos no planejamento:

1. **Descartar um lote do dia** equivale a remover todos os títulos dele: nenhum
   volta sozinho.
2. **Valor ou vencimento alterado na Omie** depois da montagem: a mensagem usa os
   dados atuais, obtidos na consulta da R8.
3. **O corpo dos avisos é apagado após 30 dias**, por conter dados de clientes. O
   registro do aviso permanece, sem o corpo.

## Referências

- [Características e recomendações dos webhooks da Omie](https://ajuda.omie.com.br/pt-BR/articles/9565655-caracteristicas-e-recomendacoes-dos-webhooks):
  entrega em sequência por aplicativo e endpoint, limite de 7 segundos, 3
  tentativas e, depois, uma a cada 10 minutos por até 5 dias.
- Os nomes dos tópicos vieram do guia de um integrador, não da documentação
  oficial. Por isso a etapa 2 existe.
