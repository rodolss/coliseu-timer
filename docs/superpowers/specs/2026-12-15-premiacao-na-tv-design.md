# Premiação na TV (aprovado em 2026-12-15)

- No torneio encerrado, o botão "Mostrar premiação" põe a premiação no espaço dele nas TVs.
- Conta como um dos dois conteúdos (ao lado do print da classificação, por exemplo) e fica até ser removida.
- Mostra: número de jogadores, total distribuído e o prêmio de cada colocação. Nunca arrecadado, repasse ou parte da loja.
- Dinheiro aparece como "R$ 80 em crédito"; boosters como "3 boosters". Sem nomes de vencedores.
- Calculada na hora a partir do torneio (`prizeSplit`): ajustar a premiação atualiza a TV.

**Implementação:** novo tipo de conteúdo `{ kind: 'prize' }`, só em torneios.
