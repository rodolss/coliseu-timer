# Inscritos, pagamentos e relatórios (aprovado em 2026-12-16)

**Intenção:** substituir a lista de papel do balcão (nome, inscrição no site do TCG, X de quem pagou).

## Decisões
- Só no notebook do balcão. Celular, crédito por jogador, integração com o programa de estoque/comanda
  e ligação direta com os sistemas dos TCGs ficam para depois.
- O jogador se inscreve no app/site do jogo pelo QR code; no Pokémon dá nome/ID no balcão (TOM).
- Entrada de nomes: colar a lista copiada do site, digitar (com sugestão) e ler o arquivo do TOM.
- Cadastro criado sozinho; só o nome é obrigatório.
- Pagamento: só pago ou não pago (data guardada sozinha). Pode ser marcado depois de encerrado.
- A lista define o número de jogadores: a premiação se ajusta sozinha (conta todos os inscritos);
  se o total pedir outro número de rodadas, o programa avisa e só muda se o operador confirmar.
- Pendências: por pessoa, com cada torneio não pago; aviso quando um devedor entra em outro torneio.
- Relatórios por mês: inscritos, média e entrada (inscrições pagas) por jogo, comparado ao mês anterior;
  por jogador: quem mais vem, quem mais gasta, quem não vem há mais de 30 dias. Sem cálculo de lucro.
- TVs: botão que mostra nomes e total, sem pagamentos.
- Sem cópia de segurança (decisão do operador).

## Escolhas do implementador (rever)
- Valor da inscrição: o do calendário; sem ele, a inscrição do modelo; editável na lista do torneio.
- Remover um torneio ou um registro do histórico não apaga uma dívida.
- Torneios sem lista continuam com o número de jogadores digitado, como hoje.

## Abordagem
Lista dentro do torneio (`entries`) e cadastro de jogadores no estado atual; o histórico passa a guardar a lista.
Alternativa descartada: banco de dados separado (mais código e outra forma de salvar, sem necessidade neste volume).

## Etapas (cada uma utilizável)
1. Lista do torneio: cadastro, digitar e colar, pago/não pago, ligação com jogadores, rodadas e premiação.
2. Pendências e aviso no balcão.
3. Relatórios.
4. Arquivo do TOM e lista nas TVs.
