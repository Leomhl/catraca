# F06: Portaria e painel (contrato)

## Pré-requisitos

- Produto no ar com `./scripts/up.sh`, sem `GATEWAY_FAST_MS` nem `GATEWAY_SLOW_MS`; `WEB` e `API` em `http://localhost:$CATRACA_PORT`; `KEY` do README.
- Contas da seed; compras pela vitrine e pela API.
- Banco para conferência: `docker compose exec db psql -U catraca`.

## Itens

### F06-I1: as cinco situações
Na página de gestão, as mensagens são exatamente: `Ingresso inválido para este evento` (código `ZZZZZZZZ`, vazio, e código confirmado de outro evento), `Ingresso não confirmado` (pendente e recusado), `Entrada liberada` (confirmado) e `Ingresso já utilizado` (o mesmo de novo).

### F06-I2: ordem da lista
Em evento cancelado, código inexistente ou de outro evento resulta em `Ingresso inválido para este evento`, e qualquer código do próprio evento em `Evento cancelado`, inclusive o que já tinha entrado.

### F06-I3: uso simultâneo
Vinte envios simultâneos do mesmo código confirmado dão exatamente uma `Entrada liberada` e dezenove `Ingresso já utilizado`. Repita com três ingressos.

### F06-I4: só o dono
Organizador B que envia check-in ao evento de A recebe 404, sem mensagem de check-in, e o ingresso continua sem uso. Participante recebe 403 e visitante vai para `/entrar`. Nenhum deles vê número do painel.

### F06-I5: painel dos dois canais
Em evento de lotação 5, com ingressos `0001` da vitrine e da API a preços diferentes (mudança de preço entre as compras), um pendente `0003` e um recusado `0002`, o painel mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados iguais ao que os ingressos dizem. A receita soma os preços pagos, não o preço atual.

### F06-I6: vagas e lotação
Aumentar a lotação na gestão aumenta Vagas disponíveis no painel na mesma quantidade, igual ao `availableSeats` da API.

### F06-I7: venda da API na portaria
O código de uma compra pela API é aceito no check-in; o painel passa a contar o check-in, e a consulta do ingresso mostra `"checkedIn":true` com status `confirmed`.

### F06-I8: painel do evento cancelado
Com dois confirmados (um já com check-in) e um pendente no momento do cancelamento, o painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e Estornados 2. Passados 45 segundos da compra, continua igual.

### F06-I9: check-in junto com cancelamento
Dispare ao mesmo tempo o cancelamento e dez check-ins de códigos confirmados diferentes, em pelo menos três eventos. Cada resposta é `Entrada liberada` ou `Evento cancelado`, sem 500; depois do cancelamento, todo check-in responde `Evento cancelado`; o número de ingressos com `checked_in_at` é igual ao de `Entrada liberada`.

## Mapeamento

| Critério do PRD | Itens |
|---|---|
| F06-C1 | F06-I1 |
| F06-C2 | F06-I3 |
| X-F06-F02 | F06-I4, F06-I6 |
| X-F06-F03 | F06-I1, F06-I5 |
| X-F06-F04 | F06-I5, F06-I7 |
| X-F06-F05a | F06-I2, F06-I9 |
| X-F06-F05b | F06-I8 |
