# Catraca

Venda de ingressos para eventos pequenos. O brief virou [PRD](docs/PRD.md), e cada feature foi construída por agentes e avaliada por um agente separado.

## Como rodar

Pré-requisitos: Linux ou macOS, Git e Docker com Compose v2.

| Comando | O que faz |
|---|---|
| `./scripts/up.sh` | constrói, sobe, migra e carrega a seed; termina com o produto respondendo |
| `./scripts/down.sh` | derruba tudo; os dados ficam no volume (`--volumes` apaga) |
| `./scripts/gates.sh` | lint, tipos, conferência dos artefatos e testes automatizados |

Se a porta 4310 estiver ocupada, a subida avisa. Para usar outra: `CATRACA_PORT=4311 ./scripts/up.sh`.

## Endereços

- Produto (`$WEB`): `http://localhost:4310`
- API de parceiros (`$API`): `http://localhost:4310`

## Credenciais

Valores de teste, criados para este projeto.

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `catraca123` |
| Organizador B | `organizador.b@catraca.test` | `catraca123` |
| Participante | `participante@catraca.test` | `catraca123` |

Chave de parceiro (`$KEY`): `catraca-parceiro-teste`
