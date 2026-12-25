# PRD: Catraca

A Catraca vende ingressos para eventos pequenos. Este documento transforma o [brief da fundadora](brief.md) (regras R01 a R13) em features que se conectam. A tentativa anterior falhou no encontro entre features, não dentro delas; por isso cada dependência do grafo tem critério próprio, verificado com as duas pontas funcionando.

## Usuários

- **Visitante**: sem login, vê a vitrine.
- **Participante**: cria conta, compra e vê os próprios ingressos.
- **Organizador**: conta vinda da seed; cria e opera os próprios eventos.
- **Parceiro**: sistema externo que vende pela API, autenticado por chave.

## Status do ingresso

| Rótulo | Valor na API | Quando |
|---|---|---|
| pendente | `pending` | compra criada, aguardando o gateway |
| confirmado | `confirmed` | gateway aprovou |
| recusado | `declined` | gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

As únicas transições válidas são `pending → confirmed | declined | cancelled` e `confirmed → refunded`. Ter passado pelo check-in é informação à parte (`checkedIn`).

## Grafo de dependências e waves

```mermaid
graph LR
  F01[F01 Contas e acesso] --> F02[F02 Eventos e vitrine]
  F01 --> F03[F03 Compra e vagas]
  F02 --> F03
  F02 --> F04[F04 API de parceiros]
  F03 --> F04
  F02 --> F05[F05 Cancelamento]
  F03 --> F05
  F02 --> F06[F06 Portaria e painel]
  F03 --> F06
  F04 --> F06
  F05 --> F06
```

| Wave | Features | Modo |
|---|---|---|
| 1 | F01 | sequencial |
| 2 | F02 | sequencial |
| 3 | F03 | sequencial |
| 4 | F04 e F05 | em paralelo, uma branch e uma worktree por feature |
| 5 | F06 | sequencial |

F04 e F05 não dependem uma da outra para serem construídas: as duas se apoiam no estado do evento (F02) e na compra (F03). O encontro das duas é verificado depois da integração, pelo critério X-W4.

## Features

Os critérios próprios têm ID `Fnn-Cn`; os que atravessam features, `X-Fconsumidora-Fprovedora`.

### F01: Contas e acesso

Base do produto: ambiente, banco, contas, sessão e papéis.

- **Provê**: comandos de subir, derrubar e gates; migrações; seed; `currentUser` e `requireRole(papel)`; layout das páginas.
- **Consome**: nada.

| ID | Critério | Regras |
|---|---|---|
| F01-C1 | O comando de subida deixa o produto acessível com a seed carregada; derrubar e subir de novo funciona, e a seed pode rodar outra vez sem erro | |
| F01-C2 | O visitante cria conta de participante com nome, e-mail e senha, entra e sai; dados inválidos e e-mail repetido são rejeitados, também com cadastros simultâneos do mesmo e-mail | |
| F01-C3 | Os dois organizadores e o participante da seed entram com as credenciais do README; o produto não oferece cadastro de organizador | |
| F01-C4 | Participante e visitante não acessam a área de organizador | R13 |
| F01-C5 | O comando de gates roda lint, tipos, artefatos e testes automatizados e passa; se a porta do produto estiver ocupada, a subida avisa com clareza | |

### F02: Eventos e vitrine

- **Provê**: evento com estado (`draft`, `published`, `cancelled`), lotação, vagas ocupadas e preço; `listOnSale`, `findOnSale`, `findOwnedEvent` e `lockEvent`; vitrine; página de gestão com URL própria.
- **Consome**: F01 (`requireRole`, `currentUser`, layout).

| ID | Critério | Regras |
|---|---|---|
| F02-C1 | O organizador cria evento com nome, data e hora, local, lotação (inteiro, mínimo 1) e preço (maior que zero); valor inválido é rejeitado com mensagem | R01 |
| F02-C2 | Data de início no passado é rejeitada ao criar e ao editar | R01 |
| F02-C3 | O evento nasce rascunho e fora da vitrine; publicado, aparece nela | R02 |
| F02-C4 | Cada evento tem página de gestão com URL própria, onde é editado e publicado | R04 |
| X-F02-F01 | Com os dois organizadores da seed, um não vê nem opera evento do outro, pela lista, pelo endereço direto ou por envio direto de formulário; participante e visitante também não | R13 |

### F03: Compra e vagas

- **Provê**: ingresso com status, código único, preço pago e `checked_in_at`; `purchaseTicket` (usada por todos os canais); gateway simulado e entrega assíncrona da resposta; "Meus ingressos".
- **Consome**: F01 (participante logado); F02 (evento à venda, `lockEvent`, lotação e preço).

| ID | Critério | Regras |
|---|---|---|
| F03-C1 | A compra é respondida sem esperar o gateway e nasce pendente; com cartão final 0001 fica confirmada em até 5 segundos; cartão sem 16 dígitos é rejeitado sem criar ingresso | R06, R08 |
| F03-C2 | O gateway simulado segue a lista de finais de cartão e de tempos do brief, e a resposta pendente sobrevive a uma reinicialização do produto | R08 |
| F03-C3 | O ingresso pendente ocupa vaga; a recusa libera a vaga | R05, R06, R08 |
| F03-C4 | As vagas ocupadas nunca passam da lotação, inclusive na última vaga disputada por compras simultâneas; sem vaga, a vitrine exibe Ingressos esgotados | R05, R07 |
| F03-C5 | O mesmo envio do formulário de compra repetido (duplo clique, reenvio) cria um único ingresso | R06 |
| X-F03-F01 | Só participante logado compra, e "Meus ingressos" mostra evento, status e código apenas dos ingressos da própria conta | R09 |
| X-F03-F02a | Evento em rascunho não aceita compra, nem por envio direto | R02 |
| X-F03-F02b | Reduzir a lotação abaixo das vagas ocupadas é rejeitado, inclusive com compras simultâneas à edição; aumentar é aceito e abre vagas | R03, R05 |
| X-F03-F02c | Mudança de preço vale só para as compras posteriores: cada ingresso guarda o preço vigente na sua compra | R03 |

### F04: API de parceiros

- **Provê**: as três rotas do contrato fixo, com autenticação por chave.
- **Consome**: F02 (`listOnSale`, vagas disponíveis); F03 (`purchaseTicket`, consulta de ingresso).

| ID | Critério | Regras |
|---|---|---|
| F04-C1 | Sem chave ou com chave inválida, as três rotas respondem 401 `unauthorized`, antes de qualquer outra verificação | |
| F04-C2 | A compra verifica, nesta ordem, corpo (422 `invalid_request`), evento (404 `event_not_available`) e vaga (409 `sold_out`) | R07 |
| F04-C3 | A consulta de ingresso inexistente responde 404 `ticket_not_found`; campos e status HTTP seguem o contrato fixo | |
| X-F04-F02 | A listagem mostra só eventos publicados e não cancelados, com `availableSeats` e `priceCents` atuais, e muda quando o organizador publica ou edita | R02, R05 |
| X-F04-F03a | A compra pela API nasce pendente, ocupa vaga e recebe a resposta do gateway; a consulta mostra ingressos dos dois canais | R06, R08 |
| X-F04-F03b | Em duas rodadas, cada uma em evento novo com lotação 5, 30 compras simultâneas pela API dão 5 respostas 202 e 25 respostas 409; API e vitrine disputam as mesmas vagas | R07 |

### F05: Cancelamento

- **Provê**: cancelamento irreversível de evento publicado, com estorno dos confirmados e cancelamento dos pendentes na mesma transação.
- **Consome**: F02 (estado do evento, `lockEvent`, página de gestão); F03 (ingressos e entrega da resposta do gateway).

| ID | Critério | Regras |
|---|---|---|
| F05-C1 | Só o dono cancela, e só evento publicado; cancelar de novo não tem efeito | R11, R13 |
| X-F05-F02 | O evento cancelado sai da vitrine e não pode ser editado nem republicado, nem por envio direto | R02, R11 |
| X-F05-F03a | Em até 10 segundos, confirmados viram estornados e pendentes viram cancelados; vagas disponíveis passam a zero | R05, R11 |
| X-F05-F03b | A resposta do gateway que chega depois do cancelamento não muda o status de nenhum ingresso | R11 |
| X-F05-F03c | Com cancelamento, compras e respostas do gateway simultâneos, não sobra ingresso pendente nem confirmado no evento cancelado | R11 |
| X-W4 | Encontro da wave 4 (verificado depois da integração): o evento cancelado sai da listagem da API, a compra pela API responde 404 `event_not_available`, e a consulta mostra `refunded` e `cancelled` | R02, R11 |

### F06: Portaria e painel

- **Provê**: check-in por código e painel do evento na página de gestão.
- **Consome**: F02 (página de gestão, lotação e estado); F03 (ingressos, código e preço pago); F04 (vendas do canal parceiro e campo `checkedIn`); F05 (evento cancelado, estornos).

| ID | Critério | Regras |
|---|---|---|
| F06-C1 | O check-in exibe a mensagem exata da primeira situação verdadeira da lista de R10, na ordem | R10 |
| F06-C2 | O mesmo código usado em chamadas simultâneas libera a entrada uma única vez | R10 |
| X-F06-F02 | Painel e check-in ficam na página de gestão e só o dono do evento os vê e usa; vagas disponíveis acompanham a mudança de lotação | R04, R12, R13 |
| X-F06-F03 | Confirmados, pendentes e receita batem com os ingressos, com o preço vigente em cada compra; ingresso pendente ou recusado não entra | R03, R10, R12 |
| X-F06-F04 | A venda pela API conta no painel, o código dela funciona no check-in, e a consulta passa a mostrar `checkedIn: true` | R10, R12 |
| X-F06-F05a | No evento cancelado, código confirmado antes resulta em Evento cancelado; check-in simultâneo ao cancelamento nunca libera entrada depois dele | R10, R11 |
| X-F06-F05b | O painel do evento cancelado mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e os estornados | R05, R11, R12 |

## Cobertura das regras

| Regra | Critérios |
|---|---|
| R01 | F02-C1, F02-C2 |
| R02 | F02-C3, X-F03-F02a, X-F04-F02, X-F05-F02, X-W4 |
| R03 | X-F03-F02b, X-F03-F02c, X-F06-F03 |
| R04 | F02-C4, X-F06-F02 |
| R05 | F03-C3, F03-C4, X-F03-F02b, X-F04-F02, X-F05-F03a, X-F06-F05b |
| R06 | F03-C1, F03-C3, F03-C5, X-F04-F03a |
| R07 | F03-C4, F04-C2, X-F04-F03b |
| R08 | F03-C1, F03-C2, F03-C3, X-F04-F03a |
| R09 | X-F03-F01 |
| R10 | F06-C1, F06-C2, X-F06-F03, X-F06-F04, X-F06-F05a |
| R11 | F05-C1, X-F05-F02, X-F05-F03a, X-F05-F03b, X-F05-F03c, X-W4, X-F06-F05a, X-F06-F05b |
| R12 | X-F06-F02, X-F06-F03, X-F06-F04, X-F06-F05b |
| R13 | F01-C4, X-F02-F01, F05-C1, X-F06-F02 |

## Interpretações do brief

- **Data e hora** são lidas e exibidas no horário de Brasília (UTC-3 fixo).
- **R01 vale ao criar e ao editar**, como está escrito. Publicar um rascunho cuja data já passou não é bloqueado, e um evento publicado continua à venda depois do início: o brief não define encerramento de vendas.
- **Organizador não compra** com a conta de organizador: a compra na vitrine é do participante (R06).
- **Rascunho não é cancelado**: R11 fala só de evento publicado.

## Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, e cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real: recarregar a página basta.
- Escolha de fuso horário.
