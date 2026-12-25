# F04: API de parceiros (contrato)

## Pré-requisitos

- Produto no ar com `./scripts/up.sh`, sem `GATEWAY_FAST_MS` nem `GATEWAY_SLOW_MS`; `API=http://localhost:$CATRACA_PORT`; `KEY` do README.
- Corpo da compra: `{ "buyerEmail": "ana@example.com", "cardNumber": "4000000000000001" }`, com `Content-Type: application/json`.
- Eventos criados e publicados pela interface, com as contas da seed.

## Itens

### F04-I1: chave obrigatória
Nas três rotas, sem `X-Api-Key`, com chave vazia e com chave errada: 401 e corpo exato `{"error":"unauthorized"}`. O mesmo com corpo inválido, JSON quebrado ou evento inexistente: a chave é verificada primeiro. Um cookie de sessão válido não substitui a chave.

### F04-I2: corpo inválido
Com chave válida, respondem 422 `{"error":"invalid_request"}`, sem criar ingresso: campo faltando, e-mail mal formado (`ana`, `ana@`, número), cartão `123`, com 17 dígitos, com letras ou como número JSON, corpo vazio, JSON quebrado, `null`, lista e `Content-Type` ausente.

### F04-I3: ordem dos erros
Corpo inválido em evento inexistente responde 422. Corpo válido em evento inexistente ou em rascunho responde 404 `{"error":"event_not_available"}`. Corpo válido em evento sem vaga responde 409 `{"error":"sold_out"}`; corpo inválido no mesmo evento, 422.

### F04-I4: formato do contrato
Listagem: 200 com lista de objetos só com `id`, `name`, `startsAt` (ISO 8601 com fuso), `priceCents` (inteiro) e `availableSeats` (inteiro). Compra: 202 só com `ticketId`, `code` e `status` igual a `pending`. Consulta: 200 só com `ticketId`, `code`, `eventId`, `status` e `checkedIn` (booleano, `false` antes do check-in). IDs são strings e o tipo de conteúdo é JSON.

### F04-I5: ingresso inexistente
Consulta de `ticketId` inexistente responde 404 `{"error":"ticket_not_found"}`.

### F04-I6: listagem acompanha o organizador
Rascunho não aparece; publicado aparece com `availableSeats` igual à lotação e o preço em centavos. Mudar preço, nome e lotação na gestão muda a listagem na chamada seguinte.

### F04-I7: compra assíncrona e ocupação
A compra com `0001` responde 202 em menos de 2 segundos, reduz `availableSeats` na hora e fica `confirmed` em até 5 segundos. Com `0004`, ocupa a vaga, fica `declined` entre 30 e 40 segundos e devolve a vaga.

### F04-I8: consulta dos dois canais
Um ingresso comprado na vitrine é encontrado por `GET /api/partner/tickets/{id}`, com o mesmo código mostrado em "Meus ingressos" (o id está na tabela `tickets`).

### F04-I9: rajada
Em evento novo com lotação 5, trinta compras simultâneas (o comando do passo 15 do enunciado, com `xargs -P 30`) dão exatamente cinco 202 e vinte e cinco 409. Repita em pelo menos cinco eventos novos.

### F04-I10: API e vitrine disputam a mesma vaga
Em evento de lotação 1, dez compras pela API e dez pela vitrine, ao mesmo tempo, criam um único ingresso; nenhuma resposta 500.

### F04-I11: encontro com o cancelamento (na main, com a F05 integrada)
Depois de cancelar um evento com um ingresso confirmado e um pendente, ele sai da listagem, a compra responde 404 `event_not_available`, e a consulta mostra `refunded` e `cancelled`.

## Mapeamento

| Critério do PRD | Itens |
|---|---|
| F04-C1 | F04-I1 |
| F04-C2 | F04-I2, F04-I3 |
| F04-C3 | F04-I4, F04-I5 |
| X-F04-F02 | F04-I6 |
| X-F04-F03a | F04-I7, F04-I8 |
| X-F04-F03b | F04-I9, F04-I10 |
| X-W4 | F04-I11 |
