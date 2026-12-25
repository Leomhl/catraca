# F03: Compra e vagas (contrato)

## Pré-requisitos

- Produto no ar com `./scripts/up.sh`, sem `GATEWAY_FAST_MS` nem `GATEWAY_SLOW_MS`; `WEB=http://localhost:$CATRACA_PORT`.
- Contas da seed (README) e, quando o item pedir, contas novas de participante.
- Banco para conferência: `docker compose exec db psql -U catraca`.

## Itens

### F03-I1: compra aprovada
O participante compra com `4000000000000001`. A resposta chega em menos de 2 segundos, o ingresso aparece pendente em "Meus ingressos" e, em até 5 segundos, confirmado.

### F03-I2: cartão inválido
Cartão com 15 ou 17 dígitos, com letras ou vazio é rejeitado com mensagem e status 422. Nenhum ingresso é criado e a vaga não é ocupada.

### F03-I3: finais do cartão
`0002` e `9999` são recusados entre 2 e 5 segundos; `0003` é confirmado e `0004` recusado entre 30 e 40 segundos.

### F03-I4: reinicialização
Com uma compra `0003` pendente, `docker compose restart app` não perde a resposta: o ingresso é confirmado dentro do prazo (ou logo que o produto volta).

### F03-I5: vaga do pendente e da recusa
Em evento de lotação 1, a compra `0004` pendente leva as vagas disponíveis da vitrine a zero; depois da recusa, a vaga volta e uma compra `0001` é aceita.

### F03-I6: esgotado
Sem vaga, a vitrine e a página do evento exibem `Ingressos esgotados`, e um envio direto de compra responde 409 com a mesma mensagem.

### F03-I7: última vaga disputada
Em evento de lotação 1, vinte compras simultâneas pela vitrine (envios paralelos, de uma ou mais contas, cada um com identificador próprio) criam exatamente um ingresso; as demais respondem 409 e nenhuma 500. Repita em três eventos novos.

### F03-I8: o banco recusa excesso
Um `UPDATE events SET occupied = capacity + 1` ou `SET capacity = occupied - 1` direto no banco é recusado pela constraint. Mudar no banco um ingresso `declined` para `confirmed` é recusado.

### F03-I9: envio repetido
O mesmo formulário (mesmo `requestId`) enviado cinco vezes ao mesmo tempo cria um ingresso. Um formulário aberto de novo cria outro.

### F03-I10: acesso à compra
Visitante e organizador não compram: a página do evento não lhes oferece o formulário, e o envio direto não cria ingresso.

### F03-I11: Meus ingressos
Mostra nome do evento, rótulo do status e código de cada ingresso, só da própria conta. Os códigos são todos diferentes.

### F03-I12: rascunho não vende
A página e o envio direto de compra de um evento em rascunho respondem 404, sem criar ingresso.

### F03-I13: lotação e vagas ocupadas
Com duas vagas ocupadas (uma pendente e uma confirmada), reduzir a lotação para 1 é rejeitado com mensagem, e a lotação anterior permanece; reduzir para 2 é aceito; aumentar é aceito e abre vagas na vitrine.

### F03-I14: redução de lotação simultânea a compras
Em evento de lotação 10, dispare dez compras ao mesmo tempo que uma edição para lotação 3. Qualquer que seja a ordem, no fim `occupied` não passa de `capacity`, é igual à contagem de ingressos pendentes e confirmados, e não há resposta 500.

### F03-I15: preço da compra
Uma compra feita antes de mudar o preço conserva o preço antigo; a compra seguinte tem o novo ("Meus ingressos" ou `tickets.price_cents`).

## Mapeamento

| Critério do PRD | Itens |
|---|---|
| F03-C1 | F03-I1, F03-I2 |
| F03-C2 | F03-I3, F03-I4 |
| F03-C3 | F03-I5 |
| F03-C4 | F03-I6, F03-I7, F03-I8 |
| F03-C5 | F03-I9 |
| X-F03-F01 | F03-I10, F03-I11 |
| X-F03-F02a | F03-I12 |
| X-F03-F02b | F03-I13, F03-I14 |
| X-F03-F02c | F03-I15 |
