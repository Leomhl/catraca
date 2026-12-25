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

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| Porta de entrada dos agentes | [AGENTS.md](AGENTS.md) (o [CLAUDE.md](CLAUDE.md) aponta para ele) |
| Brief da fundadora, com as regras R01 a R13 | [docs/brief.md](docs/brief.md) |
| PRD: features, grafo, waves e critérios | [docs/PRD.md](docs/PRD.md) |
| Estado do projeto | [docs/state.json](docs/state.json) |
| Instruções do implementador e do avaliador | [docs/prompts/](docs/prompts) |
| Fluxo do avaliador automatizado, com navegador | [e2e/](e2e) |

| Feature | Wave | Spec, plano, contrato | Relatórios |
|---|---|---|---|
| F01 Contas e acesso | 1 | [spec](docs/features/F01-contas-e-acesso/spec.md), [plano](docs/features/F01-contas-e-acesso/plan.md), [contrato](docs/features/F01-contas-e-acesso/contract.md) | [evaluations](docs/features/F01-contas-e-acesso/evaluations) |
| F02 Eventos e vitrine | 2 | [spec](docs/features/F02-eventos-e-vitrine/spec.md), [plano](docs/features/F02-eventos-e-vitrine/plan.md), [contrato](docs/features/F02-eventos-e-vitrine/contract.md) | [evaluations](docs/features/F02-eventos-e-vitrine/evaluations) |
| F03 Compra e vagas | 3 | [spec](docs/features/F03-compra-e-vagas/spec.md), [plano](docs/features/F03-compra-e-vagas/plan.md), [contrato](docs/features/F03-compra-e-vagas/contract.md) | [evaluations](docs/features/F03-compra-e-vagas/evaluations) |
| F04 API de parceiros | 4 | [spec](docs/features/F04-api-de-parceiros/spec.md), [plano](docs/features/F04-api-de-parceiros/plan.md), [contrato](docs/features/F04-api-de-parceiros/contract.md) | [evaluations](docs/features/F04-api-de-parceiros/evaluations) |
| F05 Cancelamento | 4 | [spec](docs/features/F05-cancelamento/spec.md), [plano](docs/features/F05-cancelamento/plan.md), [contrato](docs/features/F05-cancelamento/contract.md) | [evaluations](docs/features/F05-cancelamento/evaluations) |
| F06 Portaria e painel | 5 | [spec](docs/features/F06-portaria-e-painel/spec.md), [plano](docs/features/F06-portaria-e-painel/plan.md), [contrato](docs/features/F06-portaria-e-painel/contract.md) | [evaluations](docs/features/F06-portaria-e-painel/evaluations) |

**PRs da wave paralela (wave 4)**

- F04, branch `feat/f04-api-de-parceiros`: https://github.com/Leomhl/catraca/pull/1
- F05, branch `feat/f05-cancelamento`: https://github.com/Leomhl/catraca/pull/2

As duas branches foram desenvolvidas ao mesmo tempo e integradas à `main` na máquina local, antes de o repositório ir para o GitHub. Os PRs foram abertos na publicação, com os commits originais, e por isso a data de abertura deles é posterior à dos merges.

## Decisões

**Stack.** Node 24 com TypeScript executado sem etapa de build, Express 5, PostgreSQL 16 e HTML gerado no servidor. São poucas peças para um MVP, e o PostgreSQL oferece o que R07 pede: trava de linha, constraints e triggers. Tudo roda em contêiner, com versões fixadas.

**R07, lotação sob concorrência.** Há duas camadas:

1. Toda operação que muda ingresso abre uma transação e trava primeiro a linha do evento (`SELECT ... FOR UPDATE`). Compras do mesmo evento entram em fila, e a última vaga é decidida por quem chega antes.
2. O evento guarda o número de vagas ocupadas, mantido por trigger a partir dos ingressos, com a constraint `occupied BETWEEN 0 AND capacity`. Se algum código esquecer a trava, o banco recusa a venda excedente. A mesma constraint impede reduzir a lotação abaixo das vagas ocupadas (R03).

A prova está nos testes com chamadas paralelas (última vaga, API contra vitrine, edição de lotação e cancelamento no meio das compras), na rajada do passo 15 repetida em eventos novos e em um teste que tenta furar a constraint direto no banco.

**Resposta assíncrona do gateway.** A compra grava, na mesma transação, o ingresso pendente e a resposta que o gateway simulado vai dar, com a hora de chegada. Um laço no processo da aplicação busca as respostas vencidas a cada 200 ms e as aplica com o evento travado. Só ingresso pendente muda, então a resposta que chega depois do cancelamento é ignorada. Como a espera fica no banco, reiniciar o produto não perde respostas. O número do cartão não é gravado.

**Avaliação isolada do implementador.** Cada avaliação foi feita por um subagente novo do Claude Code, de contexto vazio, em um clone limpo do commit avaliado. Ele segue [estas instruções](docs/prompts/evaluator.md): lê o PRD e o contrato, não lê spec, plano nem relatórios anteriores, não corrige nada e só cria o próprio relatório. Os relatórios foram commitados como chegaram. O gate falha se um deles mudar depois do commit, ou se o estado do projeto discordar do último veredito.

## Como o trabalho aconteceu

- F01, F02, F03 e F06 foram implementadas em sequência na `main`. F04 e F05 foram implementadas ao mesmo tempo por dois subagentes, cada um em sua worktree e branch.
- A F01 foi reprovada na primeira avaliação: a subida não percebia a porta ocupada só em IPv6, e `localhost` respondia pelo outro processo. Corrigido e aprovado na rodada seguinte.
- As primeiras tentativas de avaliar F02, F03 e a segunda rodada da F01 foram interrompidas por uma queda do Docker na máquina, antes de haver relatório. Foram refeitas do zero, uma por vez, com avaliadores novos.
- O implementador da F04 apontou que o contrato não dizia os campos do corpo da compra. O contrato foi completado antes da avaliação.
- No fluxo completo em clone limpo, uma confirmação levou 4,4 s, perto demais do limite de 5 s. O teto do atraso rápido do gateway baixou de 4,3 para 3,5 s, e a F03 foi avaliada de novo.

## Fluxo do avaliador automatizado

Os passos 2 a 16 do enunciado rodam em um navegador de verdade, com o produto no ar. Precisa de Node LTS:

```bash
cd e2e && npm ci && npx playwright install chromium && npm start
```
