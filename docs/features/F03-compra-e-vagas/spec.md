# F03: Compra e vagas (spec)

## Decisões

### Lotação sob concorrência (R07)

- `purchaseTicket` abre uma transação e chama `lockEvent` (`SELECT ... FOR UPDATE` na linha do evento). Compras do mesmo evento entram em fila; eventos diferentes não se atrapalham.
- Um trigger por comando soma e subtrai `events.occupied` conforme os ingressos entram e saem de `pending` e `confirmed`. A constraint `events_occupied_within_capacity` (F02) recusa o que passar da lotação. Se algum código futuro esquecer a trava, o banco ainda recusa a venda excedente.
- A mesma constraint barra a redução de lotação abaixo das vagas ocupadas (R03), mesmo que uma compra entre no meio da edição.
- **Ordem de trava**: evento, depois ingresso, em todas as operações. Sem isso, a entrega da resposta do gateway e o cancelamento poderiam travar um ao outro.

### Resposta assíncrona do gateway (R06, R08)

- Na mesma transação da compra, uma linha em `charges` guarda o resultado que o gateway simulado vai dar e a hora em que ele responde (`respond_at`). A compra é respondida em seguida, sem esperar.
- Um laço no processo da aplicação busca, a cada 200 ms, as cobranças vencidas e aplica o resultado, uma transação por evento. Só ingresso `pending` muda; a cobrança é marcada como entregue de qualquer forma.
- A espera fica no banco, não em `setTimeout`: reiniciar o produto não perde resposta.
- **Tempos padrão**: rápido de 2,1 a 3,5 s e lento de 30,5 a 38,5 s, dentro das faixas do brief, com folga para o intervalo de busca. `GATEWAY_FAST_MS` e `GATEWAY_SLOW_MS` mudam as faixas em teste.

### Ingresso

- Transições válidas são garantidas por trigger: `pending → confirmed | declined | cancelled` e `confirmed → refunded`. Evento, código e preço pago não mudam depois da compra.
- `price_cents` é copiado do evento com a linha travada: o preço pago é o vigente naquele instante.
- Código de 8 caracteres, único no banco, de um alfabeto sem `0`, `1`, `I`, `L`, `O` e `Z`. Colisão refaz a compra com outro código.
- `checked_in_at` nasce aqui, vazio, para a F06 preencher.
- O número do cartão decide a resposta simulada e é descartado: não vai para o banco nem para o log.

### Envio repetido

- O formulário leva um identificador único por página aberta. O mesmo identificador, do mesmo participante no mesmo evento, devolve o ingresso já criado e avisa que o envio era repetido. As páginas usam `Cache-Control: no-store`, para que voltar no navegador traga um formulário novo.

## Rotas

| Rota | Acesso | Resposta |
|---|---|---|
| `GET /eventos/:id` | todos | página do evento, com a compra para o participante |
| `POST /eventos/:id/comprar` | participante | 303 para `/meus-ingressos`; 422 cartão inválido; 404 evento indisponível; 409 `Ingressos esgotados` |
| `GET /meus-ingressos` | participante | os próprios ingressos |

## Provê

- `purchaseTicket({ eventId, buyerEmail, cardNumber, userId?, requestId? })`, que devolve `{ ticket }` ou `{ error: "event_not_available" | "sold_out" }`.
- `isCardNumber(texto)`, `findTicket(id)`, `STATUS_LABEL` e as tabelas `tickets` e `charges`.
