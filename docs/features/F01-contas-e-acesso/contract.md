# F01: Contas e acesso (contrato)

## Pré-requisitos

- Docker em execução e a porta escolhida livre.
- Clone limpo no commit avaliado. `WEB=http://localhost:$CATRACA_PORT`.
- Credenciais da seed no README.

## Itens

### F01-I1: subida em um comando
`./scripts/up.sh` em clone limpo termina com código 0, e `curl -s -o /dev/null -w "%{http_code}" $WEB/` responde 200. Nenhum outro passo é necessário para entrar com as contas da seed.

### F01-I2: derrubar e subir de novo
`./scripts/down.sh` termina com código 0, a porta deixa de responder e `docker ps` não lista contêiner do projeto. `./scripts/up.sh` de novo termina sem erro, e as contas da seed continuam entrando. Subir com o produto já no ar também funciona.

### F01-I3: seed repetível
`docker compose exec app node src/seed.ts`, duas vezes seguidas com o produto no ar, termina com código 0 e não duplica contas.

### F01-I4: cadastro, entrada e saída
Pela interface, uma conta nova (nome, e-mail, senha) é criada e fica logada; "Sair" encerra a sessão; as mesmas credenciais entram de novo. Senha errada não entra. O cookie de uma sessão encerrada não vale mais.

### F01-I5: cadastro inválido
Nome vazio, e-mail mal formado, senha curta e e-mail já usado (inclusive com maiúsculas diferentes) são rejeitados com mensagem e status 422, sem criar conta.

### F01-I6: cadastro simultâneo
Dez envios simultâneos de `POST /cadastro` com o mesmo e-mail novo criam exatamente uma conta: um 303 e nove 422, nenhum 500.

### F01-I7: contas da seed e ausência de cadastro de organizador
Organizador A, organizador B e participante entram com as credenciais do README; os organizadores chegam a `/organizador`. Um cadastro com `role=organizer` acrescentado ao formulário cria só um participante.

### F01-I8: área de organizador protegida
`GET /organizador` e `GET /organizador/qualquer/coisa` não mostram a área: visitante é mandado para `/entrar`, participante recebe 403. `POST` nesses endereços tem o mesmo resultado.

### F01-I9: gates
`./scripts/gates.sh` termina com código 0, mostra testes automatizados executados e não deixa contêiner rodando.

### F01-I10: porta ocupada
Com outro processo ocupando a porta escolhida, `./scripts/up.sh` termina com código diferente de zero e uma mensagem que diz qual porta está ocupada e o que fazer.

## Mapeamento

| Critério do PRD | Itens |
|---|---|
| F01-C1 | F01-I1, F01-I2, F01-I3 |
| F01-C2 | F01-I4, F01-I5, F01-I6 |
| F01-C3 | F01-I7 |
| F01-C4 | F01-I8 |
| F01-C5 | F01-I9, F01-I10 |
