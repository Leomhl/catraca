# F01: Contas e acesso (plano)

1. Esqueleto: `package.json` com versões fixadas, Dockerfile, Compose, `up.sh`, `down.sh`, `gates.sh`.
2. Banco: pool, transação, migrações com trava, tabelas `users` e `sessions`.
3. Contas: cadastro, senha, autenticação, seed.
4. HTTP: template com escape, layout, sessão, `requireRole`, rotas de conta.
5. Testes: cadastro, dados inválidos, cadastro simultâneo, seed repetida, acesso por papel.
6. Verificador de artefatos no gate: PRD, contratos, relatórios e estado precisam concordar.
