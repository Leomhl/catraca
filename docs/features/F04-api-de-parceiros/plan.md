# F04: API de parceiros (plano)

Um commit por etapa.

1. Chave de parceiro na configuração, roteador com 401 em todas as rotas e respostas de erro em JSON; testes de autenticação.
2. Listagem de eventos à venda; testes de publicação e edição refletidas.
3. Compra: validação do corpo, ordem dos erros e chamada a `purchaseTicket`; testes.
4. Consulta de ingresso dos dois canais; testes.
5. Teste de rajada: rodadas em eventos novos com lotação 5 e 30 compras simultâneas, e disputa entre API e vitrine.
