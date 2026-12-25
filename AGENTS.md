# AGENTS.md

Porta de entrada para qualquer agente que trabalhe neste repositório. A Catraca vende ingressos para eventos pequenos; o que o produto faz está em `docs/PRD.md`.

## Comandos

| Para | Comando |
|---|---|
| Subir tudo, com a seed | `./scripts/up.sh` |
| Derrubar tudo | `./scripts/down.sh` (com `--volumes`, apaga também os dados) |
| Rodar os gates | `./scripts/gates.sh` |

Os três usam Docker e não precisam de `npm install`. O produto fica em `http://localhost:4310`.

Para rodar mais de uma cópia ao mesmo tempo (worktrees, avaliação), dê a cada uma um projeto e uma porta, nos três comandos:

```bash
export COMPOSE_PROJECT_NAME=catraca-f04 CATRACA_PORT=4314
```

`GATEWAY_FAST_MS` e `GATEWAY_SLOW_MS` (formato `min-max`) encurtam o gateway em testes locais. Não os defina ao avaliar: o modo padrão segue os tempos do brief.

## Mapa dos artefatos

| Artefato | Caminho |
|---|---|
| Brief: as regras R01 a R13, por extenso | `docs/brief.md` |
| PRD: features, grafo, waves, critérios | `docs/PRD.md` |
| Estado do projeto | `docs/state.json` |
| Spec, plano e contrato de cada feature | `docs/features/Fnn-nome/{spec,plan,contract}.md` |
| Relatórios de avaliação | `docs/features/Fnn-nome/evaluations/NNN.md` |
| Instruções do implementador e do avaliador | `docs/prompts/` |
| Fluxo do avaliador (passos 2 a 16), com navegador, contra o produto no ar | `e2e/` |
| Código, migrações e testes | `src/`, `migrations/`, `test/` |

## Ciclo de uma feature

1. Leia `docs/state.json` e pegue a próxima feature cujas dependências estejam concluídas.
2. Escreva spec, plano e contrato antes do código. Todo critério da feature no PRD aponta para pelo menos um item do contrato.
3. Implemente com testes. `./scripts/gates.sh` precisa passar.
4. Chame um avaliador de contexto vazio com `docs/prompts/evaluator.md`. **Quem implementou não avalia.**
5. Item reprovado: corrija e peça uma avaliação nova, em arquivo novo. Relatório commitado nunca é alterado.
6. Com tudo aprovado, atualize `docs/state.json`.

## Regras do projeto

- **Invariantes ficam no banco.** Lotação, transições de status e unicidade são garantidas por constraint ou trigger, não só por `if` na aplicação.
- **Ordem de trava: evento primeiro, ingresso depois.** Toda operação que muda ingresso abre transação e chama `lockEvent` antes. Isso serializa as operações do mesmo evento e evita deadlock.
- **Uma transação usa uma conexão.** Dentro de `transaction`, use só o `tx` recebido.
- **Compra só por `purchaseTicket`.** Vitrine e API de parceiros não têm caminhos próprios.
- **Dinheiro em centavos inteiros.** Nada de ponto flutuante.
- **HTML só pelo template `html`**, que escapa os valores.
- **O número do cartão nunca é gravado nem registrado em log.**
- Mudança de esquema é uma migração nova; migração já integrada não é editada.
- Testes usam o banco de verdade. Regra que envolve concorrência tem teste com chamadas paralelas.
- Código em inglês; textos da interface e documentos em português.
