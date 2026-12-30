# Spec: Migração contábil

> Vocabulário: ver [CONTEXT.md](../../CONTEXT.md). Termos-chave:
>
> - **Migração contábil:** saída do cliente do escritório anterior para a Orien.
>   É o nome da seção do formulário, no lugar de "Troca de escritório".
> - **Documentos da migração:** o Termo de Transferência e a Notificação de
>   Encerramento.
>
> **Disparo** continua significando só o envio de cobrança.

## Problema

Quando um cliente vem de outro escritório, a Orien precisa mandar a ele dois
documentos para formalizar a saída. O formulário de novo contrato já pede os dados
da troca, mas só os guarda: alguém monta os dois PDFs e os envia à mão.

Os campos da troca também são opcionais e de texto livre. Se virassem documento
como estão, os PDFs sairiam com lacunas.

## Solução

Ao marcar **"Incluir dados da migração contábil"**, o operador preenche os dados do
escritório anterior. Ao criar o contrato, o portal gera os dois PDFs e os envia, com
uma mensagem, pelo WhatsApp conectado do escritório para o telefone do cliente.

```
Criar → contrato gerado → enviado à ClickSign → aguarda assinatura → …
                                  │
                                  └→ gera os 2 PDFs → mensagem → Termo → Notificação
```

O envio corre à parte: se falhar, o contrato segue normalmente.

## Histórias de usuário

1. Como operador, quero que os documentos da migração sejam gerados com os dados do
   formulário, para não montá-los à mão.
2. Como operador, quero que o cliente os receba pelo WhatsApp do escritório ao criar
   o contrato, para não enviá-los separadamente.
3. Como operador, quero que nada seja enviado se eu não marcar a opção.
4. Como operador, quero que datas e competências sejam sugeridas, para digitar menos.
5. Como operador, quero alterar qualquer sugestão, para atender casos especiais.
6. Como operador, quero que o prazo de entrega já venha calculado em 10 dias úteis.
7. Como operador, quero ser avisado se o prazo cair antes do fim do contrato
   anterior.
8. Como operador, quero ver o erro no próprio campo, para corrigir antes de criar.
9. Como operador, quero o mesmo comportamento em todos os campos do formulário.
10. Como operador, quero alterar a mensagem para um cliente específico.
11. Como administrador, quero definir a mensagem padrão do escritório.
12. Como operador, quero ver se os documentos foram enviados e, se não, por quê.
13. Como operador, quero reenviar só o que faltou, para o cliente não receber
    documento repetido.
14. Como operador, quero baixar os dois PDFs, para conferir ou enviar de outra forma.
15. Como operador, quero que o contrato siga mesmo com o WhatsApp desconectado.
16. Como cliente, quero saber o que fazer com os documentos e com quem falar.
17. Como usuário de outro escritório, não quero ver uma opção que gera documentos da
    Orien.

## Regras de negócio

### Envio

- **R1.** O envio começa depois que o contrato segue para a ClickSign. Se essa etapa
  falhar, ele espera até ela ser retomada com sucesso.
- **R2.** Vai para o telefone do cliente informado no formulário, pela instância
  conectada do escritório, nesta ordem: mensagem, Termo, Notificação.
- **R3.** São PDFs simples, para o cliente assinar e encaminhar ao escritório
  anterior. Não passam pela ClickSign.
- **R4.** Falha no envio não altera o status do contrato.
- **R5.** O reenvio manda só o que não foi enviado, inclusive a mensagem.
- **R6.** Reenviar a assinatura após uma recusa não repete os documentos.
- **R7.** Se o worker cair durante um envio, o item fica como **não confirmado** e
  não é repetido sozinho: o operador decide, como já ocorre nos lotes.
- **R8.** Contratos criados antes desta entrega nunca disparam o envio, mesmo com
  dados de troca salvos.

### Disponibilidade

- **R9.** A seção só aparece para a Orien. O servidor também recusa dados de migração
  vindos de outro escritório.

### Campos da migração

Com a opção marcada, todos são obrigatórios. Sugestões são editáveis e não
sobrescrevem o que o operador já alterou.

| Campo | Sugestão | Validação |
|---|---|---|
| Escritório anterior | — | Preenchido |
| CNPJ do anterior | — | Dígitos verificadores |
| Fim do anterior | — | Data existente |
| Início na Orien | Dia seguinte ao fim | Data existente, posterior ao fim |
| Última competência | Mês do fim | `mm/aaaa` |
| Exercício | Ano do fim | `aaaa` |
| Período do balancete | `01/aaaa a mm/aaaa`, até o mês do fim | Dois meses válidos, em ordem |
| Prazo de entrega | 10 dias úteis | Data existente |
| Contato na Orien | Adilson Oliveira - Contador | Preenchido |
| Telefone do contato | (44) 3227-4555 | 10 ou 11 dígitos |
| E-mail do contato | adilson@oriencontabil.com.br | E-mail válido |

"Início" deixa de ser três campos (dia, mês e ano) e passa a ser uma data.

### Prazo de entrega

- **R10.** São 10 dias úteis, contados do dia seguinte ao **preenchimento do
  formulário**, no fuso de São Paulo. A "Data" do contrato não conta.
- **R11.** Não são úteis: sábados, domingos, feriados nacionais, segunda e terça de
  Carnaval, Sexta-feira Santa e Corpus Christi. Feriados estaduais e municipais
  contam como úteis.
- **R12.** A mesma data vale para os dois documentos.
- **R13.** Se o prazo for anterior ao fim do contrato antigo, o formulário avisa, sem
  bloquear. Nesse caso, o balanço e o balancete pedidos podem ainda não estar
  fechados.

Exemplos: preenchido em 29/12/2026, o prazo é 13/01/2027. Em 10/12/2026, é 24/12/2026.

### Mensagem

- **R14.** O administrador define o texto padrão em Configurações. O formulário já
  vem com ele, e a alteração feita ali vale só para aquele cliente.
- **R15.** Variáveis: `{representante}`, `{razao}`, `{anterior}`, `{contato}` e
  `{telefone}` (o do contato na Orien). São preenchidas no envio.
- **R16.** Não pode ficar vazia nem ter variável desconhecida.

Texto inicial:

> Olá, {representante}! Seguem os dois documentos da migração contábil da {razao}: o
> Termo de Transferência e a Notificação de Encerramento. Por favor, assine os dois e
> encaminhe ao escritório {anterior}. Qualquer dúvida, fale com {contato} pelo
> {telefone}.

## Documentos

O texto é o mesmo dos dois PDFs de referência, para todos os clientes. Só mudam:

| Dado no documento | Origem | Termo | Notificação |
|---|---|:-:|:-:|
| Nome e CNPJ do escritório anterior | Migração | ✓ | ✓ |
| Razão social e CNPJ do cliente | Cliente | ✓ | ✓ |
| Local e data do documento | "Local da assinatura" e "Data" | ✓ | ✓ |
| Última competência | Migração | ✓ | ✓ |
| Data de início na Orien | Migração | ✓ | ✓ |
| Primeira competência | Mês do início | ✓ | — |
| Data de encerramento | Fim do anterior | — | ✓ |
| Prazo de entrega | Migração | ✓ | ✓ |
| Exercício (balanço, DRE e fechamento) | Migração | ✓ | ✓ |
| Período do balancete | Migração | ✓ | — |
| E-mail do contato | Migração | ✓ | ✓ |
| Nome e telefone do contato | Migração | — | ✓ |

- Datas no corpo por extenso ("31 de dezembro de 2026"); competências em `mm/aaaa`.
- São fixos: razão social, CNPJ, endereços, telefone, site e logo da Orien.
- O Termo leva cabeçalho com logo e rodapé com as unidades em todas as páginas. A
  Notificação não tem timbre. Os dois têm numeração "1 / 2".
- No Termo de referência, o título encosta na linha do cabeçalho. O novo corrige isso.
- Arquivos: `Termo_Transferencia.pdf` e `Notificacao_Encerramento.pdf`.

## Telas

### Novo contrato

- A seção passa a se chamar **Migração contábil** e sai o texto "nenhuma ação é
  disparada". Marcada a opção, aparecem os campos e a mensagem, com prévia.
- A barra inferior informa que os documentos da migração também serão enviados.
- **Campo padrão em todo o formulário:** máscara ao digitar, erro abaixo do campo ao
  sair dele e foco no primeiro erro ao criar. Vale para CNPJ, CPF, telefone, e-mail,
  CEP, datas, honorário, dia do vencimento e UF, além dos obrigatórios.

### Detalhe do contrato

Um bloco **Migração contábil**, só quando houver, com:

- o estado: aguardando, enviando, enviado, erro ou não confirmado, com o motivo;
- os dois PDFs para abrir;
- **Reenviar documentos**, em caso de erro ou envio não confirmado. No segundo caso,
  avisa que o cliente pode receber de novo.

Os marcos do envio entram no Histórico que já existe.

### Configurações

Seção **Mensagem da migração contábil**, só para a Orien, no padrão da mensagem de
cobrança, com as variáveis clicáveis.

## Decisões de implementação

- **Estado próprio.** O envio não entra na máquina de estados do contrato. O
  `Onboarding` ganha campos opcionais para o estado, o erro, a mensagem usada, as
  chaves dos dois PDFs e o horário de envio de cada item. O `Tenant` ganha a mensagem
  padrão. O projeto usa `prisma db push`, e as mudanças só adicionam campos opcionais.
- **Dados da migração** continuam no campo JSON existente, agora com formato validado.
- **Fila própria no worker,** para a espera pelo WhatsApp não segurar o contrato. O
  envio usa a mesma trava por instância dos lotes, então pode aguardar um lote em
  andamento. Na subida do worker, envios pendentes são retomados.
- **Módulo da migração,** com funções puras: validar, sugerir valores, calcular o
  prazo, montar a mensagem e montar o HTML dos documentos.
- **PDF:** reaproveita o renderizador do contrato, que passa a aceitar cabeçalho,
  rodapé e numeração. O contrato atual não muda. Textos do formulário são escapados.
- **PDFs guardados** no storage atual e gerados uma única vez. O acesso continua
  restrito ao escritório dono.
- **WhatsApp:** os PDFs vão à Evolution em base64, sem URL pública. O número recebe o
  prefixo 55. O envio ganha limite de tempo, e o erro mostrado não traz credenciais.
- **Validação única.** Navegador e servidor usam as mesmas regras, já existentes para
  CPF, CNPJ e telefone. A data passa a recusar dias inexistentes, como 31/02.
- **Erros do servidor por campo.** A criação passa a devolver os erros em vez de
  lançar exceção, porque em produção o Next.js oculta a mensagem das exceções.
- **Logo:** não está no repositório. Será extraído do PDF de referência.
- A spec do onboarding é atualizada: o RF-10 e o "fora do escopo" dizem hoje que o
  bloco de troca só salva dados.

## Testes

Um bom teste verifica o resultado visível, não a implementação interna.

- **Automatizados (vitest),** nas funções puras do módulo, como nos testes atuais do
  contrato e do formulário:
  - prazo: os dois exemplos, virada de ano, Carnaval e Corpus Christi;
  - sugestões a partir do fim do anterior, inclusive no meio do ano;
  - validação de cada campo e recusa de outro escritório;
  - mensagem: variáveis preenchidas e variável desconhecida;
  - documentos: com os mesmos dados, o texto bate com os PDFs de referência;
  - próximo item a enviar, dado o que já foi enviado.
- **Visual:** comparar os PDFs gerados com os de referência, incluindo razão social
  longa.
- **Manual:** um envio real para um **número de teste**, e outro com o WhatsApp
  desconectado, seguido de reenvio.

## Critérios de aceite

- [ ] Sem marcar a opção, nada muda no fluxo atual.
- [ ] Com a opção marcada, o cliente recebe a mensagem e os dois PDFs, nessa ordem.
- [ ] Os PDFs não têm lacunas e batem com os de referência.
- [ ] O prazo segue R10 a R13 e pode ser alterado.
- [ ] Com o WhatsApp desconectado, o contrato chega à assinatura e o detalhe mostra o
      erro.
- [ ] O reenvio manda só o que faltou.
- [ ] A mensagem padrão e a alterada no formulário funcionam.
- [ ] Os erros aparecem no campo certo em todo o formulário.
- [ ] Outro escritório não vê a seção nem consegue enviar os documentos.

## Fora do escopo

1. Assinatura dos documentos da migração pela ClickSign.
2. Envio direto ao escritório anterior.
3. Acompanhar se o cliente assinou, encaminhou ou recebeu resposta.
4. Texto dos documentos editável ou adaptado por cliente.
5. Documentos da migração para outros escritórios.
6. Corrigir os dados depois de criar o contrato. O portal ainda não edita contratos.
7. Feriados estaduais e municipais.

## Pontos de atenção

1. **O cliente recebe os documentos antes de assinar o contrato.** Se ele recusar, já
   terá em mãos o aviso de encerramento ao escritório anterior.
2. **O texto cita folha, funcionários e IRPF dos sócios** para todos os clientes,
   inclusive os que não têm esses serviços.

## Decisões tomadas ao escrever

Não foram discutidas no planejamento e foram aprovadas com a spec:

1. Envio interrompido fica como "não confirmado" e não se repete sozinho (R7).
2. "Início" vira uma data única, obrigatoriamente posterior ao fim do anterior.
3. O telefone do contato sai como "(44) 3227-4555", e não "44 - 3227-4555" como no
   PDF de referência.
