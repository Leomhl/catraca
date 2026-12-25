# F05: Cancelamento (spec)

## Decisões

- **Uma transação**: `cancelEvent` trava o evento com `lockEvent`, muda o estado para `cancelled`, estorna os confirmados e cancela os pendentes. Não há intervalo em que o evento esteja cancelado e os ingressos não; o prazo de 10 segundos é cumprido por construção.
- **Corrida com a compra**: a compra espera a mesma trava. Se entrar antes, o ingresso é apanhado pelo cancelamento; se entrar depois, encontra o evento cancelado e é recusada.
- **Corrida com o gateway**: a entrega também espera a trava e só muda ingresso `pending` (F03). A resposta que chega depois é marcada como entregue e ignorada. O trigger de transições recusa qualquer caminho a partir de `refunded` e `cancelled`.
- **Irreversível no banco**: a migração `004_cancellation.sql` cria um trigger em `events`. Um evento cancelado não aceita mudança em nenhuma coluna, exceto `occupied`, que os próprios ingressos atualizam ao serem estornados. O mesmo trigger recusa cancelar rascunho e despublicar.
- **Quem pode**: a rota fica sob o filtro de dono da F02; evento alheio responde 404. Só `published` é cancelado: rascunho responde 422 com mensagem, e cancelar de novo volta à página sem efeito.
- **Página de gestão**: no evento cancelado, o formulário de edição e os botões de publicar e cancelar saem, e aparece o aviso `Evento cancelado`. O botão de cancelar fica atrás de uma caixa de confirmação (`required`) no próprio formulário, porque a ação não tem volta; o servidor não exige a caixa.
- **"Meus ingressos"** mostra `estornado` e `cancelado` sem mudança de código, pelos rótulos da F03.

## Rota

`POST /organizador/eventos/:id/cancelar`: dono; 303 para a gestão, ou 422 com mensagem em rascunho.

## Arquivos

`migrations/004_cancellation.sql` (novo), `src/events/cancellation.ts` (novo), `src/events/routes.ts` (rota), `src/events/views.ts` (gestão) e `test/cancellation.test.ts` (novo).
