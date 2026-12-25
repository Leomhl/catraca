# F04: API de parceiros (spec)

## Decisões

- **Contrato fixo**: rotas, campos, status e códigos de erro são os do brief, sem campo a mais. Todo erro é JSON `{"error": "..."}`.
- **Chave primeiro**: o roteador de `/api/partner` confere `X-Api-Key` antes de ler o corpo. Assim, chamada sem chave responde 401 mesmo com JSON quebrado ou rota inexistente. A comparação usa `timingSafeEqual` sobre o hash das duas chaves. A chave vem de `PARTNER_API_KEY`; o valor de teste está no `compose.yaml` e no README.
- **Fora da sessão**: a API é montada antes de `loadUser`. Cookie não conta como autenticação aqui, nem chave conta nas páginas.
- **Corpo inválido**: JSON quebrado, tipo de conteúdo errado, corpo grande demais, campo faltando ou de outro tipo, e-mail mal formado e cartão sem 16 dígitos respondem 422 `invalid_request`. O tratador de erros do roteador garante que nem o erro do leitor de corpo escapa como HTML.
- **Mesma compra da vitrine**: a rota só valida e chama `purchaseTicket`; a ordem 404 e depois 409 já é a dessa função. O ingresso fica sem `user_id`.
- **Vagas disponíveis** vêm de `availableSeats`, a mesma função da vitrine. `startsAt` sai com o deslocamento de Brasília.

## Rotas

| Rota | Sucesso | Erros, na ordem |
|---|---|---|
| `GET /api/partner/events` | 200, lista | 401 |
| `POST /api/partner/events/:id/purchases` | 202 `{ticketId, code, status}` | 401, 422, 404 `event_not_available`, 409 `sold_out` |
| `GET /api/partner/tickets/:id` | 200 `{ticketId, code, eventId, status, checkedIn}` | 401, 404 `ticket_not_found` |

Corpo da compra: `{ "buyerEmail": "ana@example.com", "cardNumber": "4000000000000001" }`, dois textos obrigatórios. Campo a mais é ignorado.

Rota desconhecida sob `/api/partner`, com chave válida: 404 `not_found`. Falha interna: 500 `internal_error`.

## Arquivos

`src/partner/routes.ts` (novo), `src/app.ts` (montagem), `src/config.ts` (chave), `test/partner.test.ts` (novo) e `test/helpers.ts` (cliente da API).
