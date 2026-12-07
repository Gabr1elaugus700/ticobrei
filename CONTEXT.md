# Contexto do domínio — TicoBrei

Glossário da linguagem ubíqua do portal. Só termos de domínio — nada de
detalhe de implementação.

## Termos

### Título (= Lançamento)
Uma conta a receber na Omie. "Título" e "lançamento" são **sinônimos** neste
domínio: `codigo_lancamento_omie` é a chave do título. Um título pertence a um
cliente, tem um valor, uma data de vencimento e uma situação.

### Situação (do título)
Estado do título quanto ao pagamento, comparando a data de previsão com hoje:
- **A Vencer** — ainda não venceu e não foi liquidado.
- **Atrasado** — venceu e não foi liquidado (inadimplente).
- **Em aberto** — qualquer título não liquidado (engloba *A Vencer* + *Atrasado*).
- **Liquidado / Pago / Cancelado** — fora do interesse de cobrança.

O operador **escolhe** a situação ao montar a lista; o padrão é *A Vencer*.

### Faturamento
O momento em que o escritório lança os títulos do dia na Omie. O operador quer
listar os títulos por **data de faturamento** (não por vencimento): fatura no
dia e já revisa o que ficou a vencer daquele lançamento.

Na Omie, a data de faturamento é a **data de registro** do título
(`filtrar_por_registro_de/ate`) — **não** a data de emissão.

### Disparo
O envio da cobrança (boleto ou PIX) ao cliente pelo WhatsApp. Boleto e PIX são
disparados da mesma forma; **só a mensagem difere** entre os dois tipos.

### Lote
Conjunto de títulos que o operador seleciona e confirma para disparo em bloco
(`SendBatch`). Passa por rascunho → enviando → concluído/interrompido.
