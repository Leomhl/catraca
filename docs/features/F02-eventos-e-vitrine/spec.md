# F02: Eventos e vitrine (spec)

## Decisões

- **Estado do evento**: coluna `status` com `draft`, `published` e `cancelled`. O estado `cancelled` já existe aqui porque "à venda" depende dele (R02); quem leva o evento a ele é a F05.
- **Vagas ocupadas no próprio evento**: a coluna `occupied` acompanha a lotação, com `CHECK (occupied BETWEEN 0 AND capacity)`. A mesma constraint garante R07 (a compra não passa da lotação) e R03 (a lotação não desce abaixo das vagas ocupadas), sob qualquer concorrência. A F03 mantém o contador por trigger; até lá ele fica em zero.
- **Data no futuro**: comparada com o relógio do banco no momento da gravação, e não com o do processo.
- **Data e hora** entram por `datetime-local` e são lidas no horário de Brasília (UTC-3 fixo). Datas que não existem no calendário são rejeitadas.
- **Preço** digitado em reais (`100`, `100,00`, `1.000,50` ou `100.50`) e convertido para centavos sem ponto flutuante. Teto de R$ 999.999,99. Lotação até 1.000.000.
- **Posse na consulta**: `findOwnedEvent(id, organizador)` filtra pelo dono. Evento de outro organizador e evento inexistente dão a mesma resposta 404, sem revelar que existe.
- **Edição serializada**: editar e publicar travam o evento com `lockEvent`, a mesma trava que a compra vai usar.

## Rotas

| Rota | Acesso | Resposta |
|---|---|---|
| `GET /` | todos | eventos publicados e não cancelados |
| `GET /organizador` | organizador | os próprios eventos |
| `GET /organizador/eventos/novo`, `POST /organizador/eventos` | organizador | cria rascunho; 422 com mensagem se inválido |
| `GET /organizador/eventos/:id` | dono | página de gestão |
| `POST /organizador/eventos/:id/editar` | dono | 303 ou 422 com mensagem, mantendo o que foi digitado |
| `POST /organizador/eventos/:id/publicar` | dono | 303; publicar de novo não muda nada |

## Provê

`listOnSale()`, `findOnSale(id)`, `findOwnedEvent(id, organizador)`, `lockEvent(tx, id)`, `availableSeats(evento)`, `formatPrice(centavos)`, `formatDateTime(data)`, `toBrasiliaIso(data)`.
