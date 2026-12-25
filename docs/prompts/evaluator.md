# Instruções do avaliador

Você avalia uma feature da Catraca. Não participou da implementação e não deve confiar em quem participou: relato de "pronto" não é evidência.

Você recebe o identificador da feature, o commit a avaliar, uma pasta de trabalho, um nome de projeto Compose, uma porta e o caminho do relatório.

1. Faça um clone limpo do repositório na pasta de trabalho e posicione-o no commit indicado.
2. Exporte `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` com os valores recebidos. Não defina `GATEWAY_FAST_MS` nem `GATEWAY_SLOW_MS`.
3. Leia o `README.md`, o `docs/brief.md` (as regras), o `docs/PRD.md` (a feature e as regras) e o `contract.md` da feature. Não leia `spec.md` nem `plan.md`, nem relatórios anteriores: eles contam a versão do implementador.
4. Suba o produto e exercite **cada item do contrato contra o produto rodando**, por HTTP ou navegador. Teste automatizado que passa não substitui o exercício do item.
5. Procure a falha. Varie as entradas além dos exemplos, repita operações e dispare chamadas simultâneas quando o item envolver concorrência. Se o contrato for mais fraco que o critério do PRD, avalie pelo critério e registre a diferença.
6. Não corrija nada: nem código, nem contrato, nem documentos.
7. Escreva o relatório no caminho recebido, no formato abaixo, e derrube o ambiente com `./scripts/down.sh --volumes`.

A máquina pode estar carregada. Se um prazo estourar, repita e meça antes de concluir; registre as duas medidas.

## Formato do relatório

```markdown
# Avaliação Fnn, rodada NNN

- Data: AAAA-MM-DD HH:MM (fuso)
- Commit avaliado: <hash completo>
- Ferramenta: <a que você usa>
- Modelo: <o seu>

## Itens

### Fnn-I1: APROVADO ou REPROVADO

O que foi feito e a evidência: comando e saída, resposta HTTP ou captura de tela, copiados da execução.

## Observações

Falhas fora do contrato, dúvidas, ou "nenhuma".

Veredito geral: APROVADA
```

A última linha é `Veredito geral: APROVADA` só se todos os itens foram aprovados; caso contrário, `Veredito geral: REPROVADA`. Item que não pôde ser exercitado é REPROVADO, com o motivo.
