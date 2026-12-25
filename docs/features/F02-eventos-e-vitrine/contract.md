# F02: Eventos e vitrine (contrato)

## Pré-requisitos

- Produto no ar com `./scripts/up.sh`; `WEB=http://localhost:$CATRACA_PORT`.
- Organizadores A e B e participante da seed (README).

## Itens

### F02-I1: criação
Como A, um evento com nome, data futura, local, lotação 2 e preço `100,00` é criado e abre a página de gestão, que mostra os cinco dados e o estado rascunho.

### F02-I2: valores inválidos
São rejeitados com mensagem e status 422, sem criar evento: nome vazio, local vazio, lotação `0`, `-1`, `1,5` e vazia, preço `0`, `-10`, `abc` e vazio, data vazia e data inexistente (30 de fevereiro). O formulário conserva o que foi digitado.

### F02-I3: data no passado
Criar com a data de ontem é rejeitado. Editar um evento existente para a data de ontem é rejeitado e a data anterior permanece.

### F02-I4: rascunho e publicação
O evento recém-criado não aparece na vitrine de um visitante. Depois de publicado na página de gestão, aparece com nome, data, local e preço. Publicar de novo, inclusive por envio direto, não causa erro.

### F02-I5: página de gestão
Cada evento tem um endereço próprio, que pode ser aberto diretamente. Ali o organizador edita nome, data, local, lotação e preço, e a mudança aparece na gestão e na vitrine.

### F02-I6: isolamento entre organizadores
Como B: a lista não mostra evento de A; abrir o endereço da gestão de A responde 404 sem nenhum dado do evento; `POST` direto em `/editar` e `/publicar` do evento de A responde 404 e não muda nada. Um rascunho de A continua rascunho.

### F02-I7: visitante e participante
Visitante e participante que abrem o endereço da gestão, ou enviam `POST` direto a ele, não veem dado do evento nem mudam nada (visitante vai para `/entrar`, participante recebe 403).

### F02-I8: texto do usuário é só texto
Evento com nome `<script>alert(1)</script>` aparece como texto na vitrine e na gestão, sem executar.

## Mapeamento

| Critério do PRD | Itens |
|---|---|
| F02-C1 | F02-I1, F02-I2, F02-I8 |
| F02-C2 | F02-I3 |
| F02-C3 | F02-I4 |
| F02-C4 | F02-I5 |
| X-F02-F01 | F02-I6, F02-I7 |
