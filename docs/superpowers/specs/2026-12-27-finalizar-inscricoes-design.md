# Finalizar as inscrições antes de começar (pedido em 2026-12-27)

**Intenção:** a lista de inscritos passava despercebida. Ela vira uma etapa do torneio, que só começa com as inscrições finalizadas.

## Comportamento
- Todo torneio nasce com as inscrições abertas. O cartão mostra um bloco em destaque com inscritos, pagos e a situação.
- Enquanto abertas, o botão principal é "Finalizar inscrições" (abre a lista), no cartão e na TV do painel. "Iniciar" só aparece depois.
- Na lista, "Finalizar inscrições" fecha a etapa e trava a entrada e a saída de nomes; pagamentos continuam. "Reabrir inscrições" desfaz, até o torneio começar.
- Depois de começar, a lista volta a aceitar mudanças (quem chega atrasado), como antes.
- A trava vale no comando `timer/toggle`, não só no botão. Torneio já começado nunca é travado.

## Escolhas do implementador (rever)
- Sem nenhum nome, o botão vira "Finalizar sem lista": é um passo consciente, e o número de jogadores é digitado ao iniciar.
- Quem não pagou não impede de finalizar; a janela avisa quantos faltam.
- Dá para finalizar durante o check-in; o horário de início continua valendo.

## Abordagens
- **Escolhida:** `registrationClosedAt` no torneio, com comandos `roster/close` e `roster/reopen`.
- Só um aviso ao iniciar: mais simples, mas continua fácil de ignorar.
- Campo na lista (`Roster`): não serve para torneio sem lista, que ainda não tem registro.
