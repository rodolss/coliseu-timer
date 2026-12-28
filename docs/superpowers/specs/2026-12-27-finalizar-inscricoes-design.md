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

## Revisão (2026-12-27, pedida pelo operador): cartão limpo e passo a passo
- Com as inscrições abertas, o cartão mostra só o logo do jogo e o tipo de torneio. Clicar nele abre o passo a passo.
- Etapas: 1 Taxa e premiação (taxa, tipo de prêmio e como o pote é formado), 2 Mesas (onde o torneio começa; aparece na lista da TV), 3 Inscritos e pagamentos (um switch por pessoa, nomes em ordem alfabética), 4 Rodadas. A última tem "Finalizar inscrições"; só então o cartão mostra o tempo e "Iniciar".
- O passo a passo absorve a janela que abria ao iniciar (jogadores, mesas, premiação): "Iniciar" começa direto e mostra as mesas nas TVs.
- Premiação como uma conta de cima para baixo: tipo de prêmio, pote pelas inscrições ou fixo, inscrição, repasse, loja, pote e cada colocação. A taxa é perguntada primeiro e vale para os pagamentos e o pote; todos os ajustes do prêmio ficam na etapa 1; a etapa dos inscritos só mostra a distribuição (pote, colocações, loja e repasse).
- Na etapa 1, o dinheiro vem antes do prêmio: taxa, repasse e parte da loja são informados uma vez, e o que sobra é o pote de qualquer tipo de prêmio.
- O link do check-in fica no topo da etapa dos inscritos, sempre aberto, e diz se já há QR code.
- Cada linha a partir de "O prêmio é em" tem um "?" que abre um balão explicando as opções; um de cada vez, Esc ou clique fora fecha só o balão.
- Boosters: a última linha, com nome e preço preenchidos, mostra "+", que abre outra linha; com mais de uma, todas têm "×", inclusive a recém-aberta. Uma linha sem preço não entra na conta.
- Repasse e parte da loja ficam em uma bandeja, fechada por padrão, que resume o que é descontado; "Sobra para o pote" fica sempre à vista.
- Quantos ganham: 1 a cada 3, sempre num top 3, 4, 8, 16, 32, 64… (o que cai no meio vai para baixo). Cada premiado recebe ao menos a inscrição (ou 1 booster); o resto do pote é dividido por colocação (1, 1/2, 1/3…), e se não sobrar um terço do pote para isso, premia menos gente. Uma tabela de referência mostra a faixa de jogadores de cada top. A tabela antiga só vale para torneios que já estavam em andamento.
- Boosters pelo valor: cada tipo tem nome e preço. O arrecadado (sem repasse e parte da loja) é dividido por igual entre os tipos: o mais caro sai em menor quantidade e o mais barato em maior. Para baixo, a sobra fica com a loja; para cima, a loja completa um booster só, com o menor valor possível (sempre menos que o booster mais barato). Eles são repartidos para cada colocação valer perto do seu percentual do pote; o 1º leva ao menos um do mais barato e completa com os mais caros (se só ganhar um, é o mais caro). A sobra fica com a loja; o que falta, a loja completa. "Por jogador" continua existindo.
- Na etapa 2, pote e prêmios à esquerda e os nomes à direita, 12 à vista e o resto rolando.
- A lista não passa da capacidade da loja (Configurações › Sua loja); numa lista colada ou do TOM entram os que cabem e a janela diz quem ficou de fora.
- Sem lista: "Continuar sem lista" pede o número de jogadores. "Finalizar sem mesas" segue sem elas.
- Editar, remover, escolher TVs, compartilhar e o link do check-in, que saíram do cartão, ficam dentro do passo a passo.
- Quando o tempo começa a correr (Iniciar, continuar ou retomar todos), a lista de inscritos sai da TV e o timer aparece. Outros conteúdos (janela ao vivo, print, premiação) ficam.
- Sorteio: com o torneio iniciado e com lista, "Sortear" no cartão escolhe um inscrito, pago ou não, todos com a mesma chance. Quem já saiu não volta, até "Colocar todos de novo".
  - O tempo até sair o sorteado é escolhido (30 s a 30 min, ou outro até 60 min) e lembrado: serve para preencher um intervalo. O vencedor fica mais 20 s na TV, ou 60 s se o sorteio durou 2 min ou mais.
  - Nas TVs do torneio, fica na frente de tudo, com a contagem e os tempos das rodadas nos cantos. Todos entram pelo portão, a câmera sobe para a vista de cima e os duelos se revezam; os eliminados saem um a um, em intervalos iguais, vão para a arquibancada com o nome e entram na lista do canto.
  - Tudo sai do sorteio gravado e da hora: todas as TVs mostram o mesmo, e continua se o programa reabrir.
  - Lutadores: um modelo 3D simples com 8 peles em pixel art (4 mulheres, 4 homens), originais, que lembram mundos de espaço, magia, elfos e anões, dragões e Roma. Duelos com piruetas, saltos e mortais; quem espera a vez também faz graça.
  - Sons próprios (marcha, trompas, golpes, eliminação, tambores e vitória), com volume na janela do sorteio; em sorteios de 2 min ou mais, golpes e eliminações tocam mais baixo.
  - "Terminar agora" encerra em poucos segundos; "Cancelar sorteio" desfaz, e ninguém conta como sorteado.
- A lista de inscritos vai para a TV só por "Compartilhar Conteúdo"; o cartão e a etapa dos inscritos não têm mais um botão próprio.
- Na TV, a lista de inscritos mostra também o logo e o tipo do torneio, e o QR code enquanto o check-in está aberto. Quem pagou tem a etiqueta "Pago" ao lado do nome; de quem não pagou, a TV não diz nada.
