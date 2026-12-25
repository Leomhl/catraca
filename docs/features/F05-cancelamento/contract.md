# F05: Cancelamento (contrato)

## Pré-requisitos

- Produto no ar com `./scripts/up.sh`, sem `GATEWAY_FAST_MS` nem `GATEWAY_SLOW_MS`; `WEB=http://localhost:$CATRACA_PORT`.
- Contas da seed e, quando preciso, participantes novos. Compras pela vitrine ou pela API.
- Banco para conferência: `docker compose exec db psql -U catraca`.

## Itens

### F05-I1: quem cancela
O dono cancela um evento publicado na página de gestão. `POST /organizador/eventos/{id}/cancelar` por outro organizador responde 404, por participante 403 e por visitante leva a `/entrar`; em nenhum desses casos o evento muda.

### F05-I2: rascunho e repetição
Rascunho não oferece cancelamento, e o envio direto é recusado com mensagem. Cancelar de novo, inclusive com cinco envios simultâneos, não causa erro 500 nem muda ingressos.

### F05-I3: sai de venda
Cancelado, o evento some da vitrine na carga seguinte, e a página dele e a compra direta pela vitrine respondem 404, sem criar ingresso.

### F05-I4: não edita nem republica
A página de gestão não oferece edição nem publicação e mostra `Evento cancelado`. Os envios diretos a `/editar` e `/publicar`, com dados válidos, são recusados e nada muda. No banco, `UPDATE events SET status = 'published'` ou `SET name = 'x'` nesse evento é recusado.

### F05-I5: estorno e cancelamento
Com um ingresso confirmado (`0001`) e um pendente (`0003`), em até 10 segundos do cancelamento o primeiro está estornado e o segundo cancelado, em "Meus ingressos" e no banco. Ingresso recusado continua recusado. `occupied` fica zero.

### F05-I6: resposta tardia do gateway
Passados 45 segundos da compra `0003`, o ingresso continua cancelado, e o estornado continua estornado.

### F05-I7: corrida
Dispare o cancelamento junto com vinte compras simultâneas `0001`, e em outra rodada no instante em que as respostas do gateway estão chegando (de 2 a 5 segundos depois das compras). Repita em pelo menos cinco eventos. Passados 10 segundos, nenhum ingresso do evento está pendente ou confirmado, `occupied` é zero e não houve resposta 500.

### F05-I8: encontro com a API (na main, com a F04 integrada)
O evento cancelado sai da listagem da API, a compra responde 404 `event_not_available`, e a consulta mostra `refunded` e `cancelled`, também depois que o gateway responde.

## Mapeamento

| Critério do PRD | Itens |
|---|---|
| F05-C1 | F05-I1, F05-I2 |
| X-F05-F02 | F05-I3, F05-I4 |
| X-F05-F03a | F05-I5 |
| X-F05-F03b | F05-I6 |
| X-F05-F03c | F05-I7 |
| X-W4 | F05-I8 |
