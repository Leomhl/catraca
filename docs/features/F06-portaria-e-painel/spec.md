# F06: Portaria e painel (spec)

## Decisões

- **Check-in serializado**: `checkIn` trava o evento com `lockEvent` e decide na ordem de R10. A trava do evento, e não só a do ingresso, é o que impede liberar uma entrada durante um cancelamento.
- **Ordem de R10**: código inexistente ou de outro evento vem primeiro, mesmo em evento cancelado. Por isso o campo de check-in continua na página do evento cancelado, e a lista de R10 vale inteira.
- **Garantia no banco**: `checked_in_at` só é aceito em ingresso confirmado ou estornado (F03). A migração `005_checkin.sql` acrescenta que, uma vez preenchido, não muda mais.
- **Código digitado**: espaços nas pontas são ignorados, e minúsculas viram maiúsculas.
- **Resposta na mesma página**: o resultado do check-in aparece na página de gestão, com o painel já atualizado. As situações da lista são resultados normais da portaria, com status 200.
- **Painel calculado dos ingressos**, em uma única consulta, sem contadores próprios que possam divergir. A receita soma `price_cents` dos confirmados, então estorno sai dela sozinho.
- **Vagas disponíveis** vêm da mesma `availableSeats` da vitrine e da API, com o evento lido na mesma consulta dos ingressos: os números do painel são todos do mesmo instante.
- **`checkedIn` depois do estorno**: o ingresso que entrou e foi estornado conserva `checkedIn: true`, porque a entrada aconteceu. O painel conta check-ins só entre os confirmados (R12), então mostra zero.

## Rota

`POST /organizador/eventos/:id/checkin` (`code`): dono; 200 com a página de gestão e a mensagem.

## Arquivos

`migrations/005_checkin.sql`, `src/checkin/service.ts`, `src/events/dashboard.ts`, `src/events/routes.ts`, `src/events/views.ts`, `test/checkin.test.ts` e `test/dashboard.test.ts`.
