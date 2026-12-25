# F05: Cancelamento (plano)

Um commit por etapa.

1. Migração com o trigger de evento imutável depois de cancelado; teste direto no banco.
2. `cancelEvent` e a rota; testes de dono, rascunho, repetição, estorno e cancelamento.
3. Página de gestão do evento cancelado; testes de edição e publicação recusadas.
4. Testes de encontro: resposta do gateway depois do cancelamento, e cancelamento disparado junto com compras e respostas, em várias rodadas.
