# F01: Contas e acesso (spec)

## Decisões

- **Stack**: Node 24 com TypeScript executado direto (sem etapa de build), Express 5, PostgreSQL 16 e HTML gerado no servidor. Poucas peças, nenhuma etapa de compilação para quebrar na subida, e um banco com trava de linha e constraints, que R07 exige.
- **Ambiente**: `compose.yaml` com `db` e `app`. Só a porta da aplicação é publicada, em `127.0.0.1`. `up.sh` espera os healthchecks antes de terminar; o contêiner da aplicação migra, roda a seed e só então abre a porta.
- **Dados entre subidas**: o volume do banco sobrevive ao `down.sh`; `--volumes` apaga. A seed usa `ON CONFLICT (email) DO UPDATE`, então pode rodar quantas vezes for preciso e sempre devolve as credenciais do README.
- **Migrações**: arquivos SQL em ordem, aplicados em uma transação com trava consultiva.
- **Gates**: projeto Compose separado, com banco em memória, que não toca no produto que estiver no ar.
- **Senha**: `scrypt` com sal por usuário.
- **Sessão**: token aleatório em cookie `HttpOnly` e `SameSite=Lax`; o banco guarda só o hash. Sair apaga a sessão no servidor. `SameSite=Lax` impede que outro site envie formulários com a sessão do usuário.
- **Papéis**: `requireRole` protege o prefixo `/organizador` inteiro, antes de qualquer rota. Visitante vai para `/entrar`; papel errado recebe 403.
- **E-mail**: gravado em minúsculas, com unicidade no banco. É a constraint, não uma consulta prévia, que decide cadastros simultâneos.

## Rotas

| Rota | Acesso | Resposta |
|---|---|---|
| `GET/POST /cadastro` | todos | cria participante e já entra; 422 com mensagem se inválido |
| `GET/POST /entrar` | todos | organizador vai para `/organizador`, participante para `/`; 401 se incorreto |
| `POST /sair` | todos | encerra a sessão |
| `GET /saude` | todos | 200 com o banco respondendo |
| `/organizador/*` | organizador | 303 para visitante, 403 para participante |

## Provê

`currentUser(res)`, `signedUser(res)`, `requireRole(papel)`, `page(título, usuário, corpo)`, `html`, `field`, `transaction` e os três comandos do harness.
