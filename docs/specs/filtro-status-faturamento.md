# Spec — Filtro de títulos por situação e data de faturamento

> Vocabulário: ver [CONTEXT.md](../../CONTEXT.md). Termos-chave: **título** (=
> lançamento), **situação** (A Vencer / Atrasado / Em aberto), **faturamento**
> (= data de **registro** do título na Omie), **disparo**, **lote**.

## Problem Statement

O operador da Orien fatura os títulos do dia na Omie e, logo em seguida, quer
revisar no portal **exatamente os títulos daquele faturamento** para disparar a
cobrança no WhatsApp. Hoje isso não é possível de forma direta:

- O portal só enxerga títulos **A Vencer** (`AVENCER`). Títulos **Atrasados** e
  os que vencem hoje nunca aparecem, então metade da cobrança (inadimplência)
  fica invisível.
- Não há como recortar a lista pela **data em que os títulos foram faturados**.
  O operador faturou hoje, mas a tela mostra todo o backlog a vencer misturado,
  e ele precisa garimpar o que acabou de emitir.

## Solution

A lista de recebíveis passa a ser **recortada no servidor da Omie** por duas
dimensões que o operador controla na tela:

1. **Situação** — um seletor com **A Vencer** (padrão), **Atrasado** e
   **Em aberto** (os dois juntos). Permite enxergar e cobrar inadimplente.
2. **Data de faturamento** — um intervalo *de / até* sobre a **data de registro**
   do título, com **ambos os campos preenchidos como hoje por padrão**. Cobre o
   caso "faturei hoje, quero ver" sem nenhum clique, e abre uma janela quando o
   operador precisar olhar outro período.

Os dois filtros vão direto na consulta `ListarContasReceber` da Omie, de modo que
o portal recebe apenas os títulos relevantes — não mais "puxar tudo e filtrar no
navegador". O resto do fluxo (seleção por checkbox, preparar e disparar o lote)
permanece idêntico.

## User Stories

1. Como operador, quero que a lista já venha com os títulos **A Vencer** por
   padrão, para continuar com o comportamento que já conheço sem configurar nada.
2. Como operador, quero **trocar a situação** para **Atrasado**, para cobrar
   títulos inadimplentes que antes o portal não mostrava.
3. Como operador, quero uma opção **Em aberto**, para ver num só recorte tudo que
   ainda não foi liquidado (a vencer + atrasado).
4. Como operador, quero que a **data de faturamento (registro)** já venha filtrada
   para **hoje** nos dois campos, para revisar o faturamento do dia assim que
   entro no portal, sem clicar em nada.
5. Como operador, quero **abrir a janela de datas** (mudar o "de" e/ou o "até"),
   para revisar títulos faturados em outro dia ou num intervalo.
6. Como operador, quero que **situação e data de faturamento sejam combinadas**
   (ex.: "a vencer, faturados hoje"), para chegar direto no recorte que vou cobrar.
7. Como operador, quero **selecionar os títulos** do recorte e **preparar o
   disparo** exatamente como hoje, para que a mudança no filtro não altere meu
   hábito de montar o lote.
8. Como operador, quero que o botão **Sincronizar** refaça a consulta com os
   filtros atuais, para atualizar a lista sem perder o recorte escolhido.
9. Como operador, quero que o **estado vazio** diga algo coerente com o recorte
   ("nenhum título atrasado faturado neste período", por exemplo), para eu
   entender que é o filtro, não um erro.
10. Como operador, quero que os **totais do resumo (recebíveis)** reflitam o
    recorte que estou vendo, para que o número bata com a lista logo abaixo.
11. Como operador, quero **compartilhar/retomar um recorte pela URL**, para
    reabrir a mesma visão (situação + datas) depois de recarregar a página.
12. Como administrador do escritório, quero que o filtro use a credencial Omie do
    **meu tenant** (como hoje), para que cada escritório veja só os seus títulos.
13. Como operador, quero que um **erro da Omie** na consulta filtrada apareça com
    a mesma mensagem amigável de hoje, para saber que preciso checar credenciais.
14. Como operador, quero que **limpar os filtros** volte ao padrão (A Vencer,
    datas = hoje), para reiniciar o recorte rapidamente.

## Implementation Decisions

### Modelo de filtro

- Um tipo de filtro único representa a intenção do operador:

  ```ts
  type SituacaoFiltro = "AVENCER" | "ATRASADO" | "EMABERTO";
  type FiltrosTitulos = {
    situacao: SituacaoFiltro;   // default "AVENCER"
    registroDe: string | null;  // yyyy-mm-dd (da UI); default = hoje
    registroAte: string | null; // yyyy-mm-dd (da UI); default = hoje
  };
  ```

  *(Essa forma de tipo codifica a decisão: a situação é um enum de 3 valores que
  já são a grafia aceita pela Omie em `filtrar_por_status`, e as datas trafegam no
  formato do `<input type="date">`.)*

### Tradução para a Omie (o seam de teste)

- Nasce uma função **pura** no módulo do cliente Omie,
  `buildListarContasReceberParam(filtros)`, que recebe `FiltrosTitulos` e devolve
  o objeto `param` do `ListarContasReceber`. É o único ponto que conhece as regras
  da Omie:
  - **Situação → `filtrar_por_status`**: `AVENCER` → `"AVENCER"`, `ATRASADO` →
    `"ATRASADO"`, `EMABERTO` → `"EMABERTO"`.
  - **Faturamento → `filtrar_por_registro_de` / `filtrar_por_registro_ate`**,
    convertendo `yyyy-mm-dd` → `dd/mm/aaaa`. **Decisão explícita: faturamento é a
    data de REGISTRO, não de emissão** — não trocar para `filtrar_por_emissao_*`.
  - Um limite de data vazio (`null`) é **omitido** do param (a Omie então aplica o
    default dela para aquele lado). Ambos preenchidos no caso comum.
  - Mantém `registros_por_pagina: 100` e `apenas_importado_api: "N"` como hoje.
- A função de busca HTTP evolui de `listarAVencer(creds)` para
  `listarTitulos(creds, filtros)`: compõe o param via `buildListarContasReceberParam`
  e **reaproveita a paginação e o tratamento de `faultstring` já existentes**.
  O nome antigo some (não há status fixo embutido).

### Conversão de data

- Um helper de data (`yyyy-mm-dd` ⇄ `dd/mm/aaaa`) vive no módulo de formatação,
  ao lado do `parseDataOmie` existente, e é reutilizado pela tradução de filtros.

### Como os filtros chegam ao servidor

- Os filtros trafegam pela **URL (`searchParams`)**: `?situacao=…&de=…&ate=…`.
- A página inicial (Server Component, já `force-dynamic`) **lê os `searchParams`**,
  monta `FiltrosTitulos` (aplicando os defaults: `AVENCER`, hoje/hoje) e chama
  `listarTitulos`. Uma função pura de parse (`searchParams → FiltrosTitulos`)
  concentra a aplicação de defaults e é coberta pelo mesmo seam de teste.
- A tabela (client component) deixa de filtrar situação/vencimento/tipo no
  navegador e passa a **empurrar os filtros para a URL** (navegação do Next), o
  que dispara o refetch no servidor. A **busca por cliente** continua client-side
  (é conveniência de texto, não um filtro de domínio). O botão **Sincronizar**
  continua fazendo `router.refresh()`, agora preservando os `searchParams`.

### UI

- Sai o **chip boleto/PIX** e o **intervalo de vencimento** da toolbar; entra o
  **seletor de situação** (A Vencer / Atrasado / Em aberto) e o **intervalo de
  data de faturamento** (de / até, default hoje).
- O **estado vazio** e o rótulo da seção ("Recebíveis a vencer") passam a refletir
  a situação selecionada.
- Os **agregados do resumo** (`ReceberHero`) são calculados a partir das linhas já
  recortadas, então refletem o recorte atual.

## Testing Decisions

- **O que é um bom teste aqui:** verificar **comportamento externo** da tradução
  de filtros — dado `FiltrosTitulos`, qual objeto `param` é produzido — sem mockar
  `fetch`, banco ou React, e sem checar detalhe interno de implementação.
- **Módulo testado (seam único e mais alto):** `buildListarContasReceberParam` e a
  função de parse `searchParams → FiltrosTitulos`, ambas puras. Casos:
  - cada situação mapeia para o `filtrar_por_status` correto;
  - datas `yyyy-mm-dd` viram `dd/mm/aaaa` nos campos de **registro** (nunca em
    emissão);
  - limite vazio é omitido do param;
  - defaults aplicados quando a URL não traz parâmetros (`AVENCER`, hoje/hoje);
  - valores inválidos na URL caem no default (não vazam para a Omie).
- **Helper de data** coberto junto (ida e volta do formato).
- **Prior art:** não há — o projeto ainda não tem testes. Introduz-se **vitest**
  (TS nativo, sem jsdom, adequado a função pura) e um script `test`. Este é o
  primeiro teste do repositório e serve de modelo para os próximos.
- **Fora de teste automatizado:** a paginação/HTTP de `listarTitulos` (lógica
  preexistente e inalterada) e a renderização da tabela — cobertas por verificação
  manual no preview.

## Out of Scope

1. **Indicador/contagem de inadimplência** na tela (badge, KPI de atrasados) —
   "outro patamar", vira item próprio.
2. **Filtro por tipo (boleto/PIX), cliente, projeto, vendedor ou valor** — não
   pedido; a Omie nem sequer filtra tipo/valor no servidor.
3. **Mensagem diferente para boleto × PIX** no disparo — tema separado (template
   por tipo), não entra aqui. Boleto e PIX continuam sendo disparados da mesma
   forma.
4. **Configuração persistente de filtro por tenant** — decidiu-se que a escolha é
   do operador na tela (via URL), não uma regra gravada no tenant.

## Further Notes

- A combinação situação + registro é feita na **mesma** chamada à Omie (os dois
  são parâmetros independentes de `ListarContasReceber`). A situação compara a
  `data_previsao` com hoje no lado da Omie; o recorte por registro limita o volume,
  o que remove o risco de estourar a paginação ao incluir atrasados.
- Confirmado contra a doc oficial (`api.omie.com.br/docs/apis`): `ListarContasReceber`
  **não** filtra por vencimento, tipo de documento, valor nem nº do documento — por
  isso vencimento e tipo saíram como filtros. `registros_por_pagina` tem teto de 100.
- Deixar um comentário no cliente Omie registrando "faturamento = data de registro"
  para ninguém "corrigir" para emissão depois.
