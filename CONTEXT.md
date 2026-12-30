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
Conjunto de títulos para disparo em bloco (`SendBatch`). Passa por
rascunho → enviando → concluído/interrompido. Quanto à origem, é **manual**
(o operador seleciona os títulos) ou **do dia**.

### Lote do dia
Lote montado pelo portal com os títulos faturados em um mesmo dia, sejam um ou
duzentos, à medida que a Omie avisa. Só recebe título **nunca enviado** e **não
vencido**; os demais ficam no lote manual.

O dia é o da **data de faturamento**, não o da chegada do aviso. Depois de
disparado, o lote não recebe mais títulos: os que chegarem formam outro lote do
mesmo dia. Título removido na revisão não volta a um lote do dia.

### Revisão
Conferência do lote em rascunho pelo operador antes de confirmar o disparo. Na
Orien, o lote do dia **sempre** passa por revisão. Lote não revisado continua em
rascunho, sem se misturar com o do dia seguinte.

### Conexão do WhatsApp
Vínculo entre o número de WhatsApp do escritório e o portal, feito por um usuário do
escritório com QR Code ou código de pareamento. Cada escritório tem uma.

### Migração contábil
Saída de um cliente do escritório de contabilidade anterior para a Orien. Não é
"troca de escritório" nem "transferência", que é só um dos documentos.

### Documentos da migração
O **Termo de Transferência** e a **Notificação de Encerramento**, que o cliente assina
e encaminha ao escritório anterior. São enviados a ele pelo WhatsApp; esse envio não é
um **disparo**, que é só de cobrança.
