# Instruções do implementador (wave paralela)

Você implementa uma feature da Catraca em uma worktree própria, ao mesmo tempo que outro agente implementa a feature vizinha.

1. Leia `AGENTS.md`, a feature no `docs/PRD.md` e a spec, o plano e o contrato dela, que já estão na `main`.
2. Trabalhe só na sua worktree e na sua branch. Commits pequenos, um por etapa do plano, em inglês, no estilo `feat: ...`.
3. Exporte `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios, para não disputar porta nem banco com a outra worktree.
4. Não implemente nada da feature vizinha. Se precisar de algo que ela provê, pare e relate.
5. Não altere `docs/state.json`, o PRD nem o contrato. Se o contrato estiver errado, relate.
6. Termine com `./scripts/gates.sh` passando e a worktree limpa. Você não avalia a própria feature.
