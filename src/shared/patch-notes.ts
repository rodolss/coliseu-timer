/**
 * What changed in each version, in the operator's words. The panel shows the notes of the running
 * version once, the first time it opens after an update, one change per page. Add an entry here with
 * every release, with an animation of each change where one helps (`npm run patch-gifs`).
 */

/** What a change is: shown as a tag on its page. */
export type ChangeKind = 'novo' | 'melhoria' | 'correcao'

export interface PatchItem {
  heading: string
  text: string
  kind?: ChangeKind
  /** Where to find it in the program ("Campeonatos › Ver mesas"). */
  where?: string
  /** A short animation of the change, in src/renderer/src/assets/patch-notes/ ("1.10.0/widget.gif"). */
  media?: string
}

export interface PatchNote {
  version: string
  /** Short headline and the list of changes. */
  title: string
  items: PatchItem[]
}

export const PATCH_NOTES: PatchNote[] = [
  {
    version: '1.12.0',
    title: 'Inscritos, premiação, sorteio no Coliseu e análises da loja',
    items: [
      {
        heading: 'Tudo do torneio, etapa por etapa',
        kind: 'novo',
        text: 'O torneio que ainda não começou mostra só o logo do jogo e o formato. Clique nele e siga as etapas: taxa e premiação, mesas, inscritos e pagamentos, rodadas. O cronômetro aparece quando você finaliza as inscrições.',
        where: 'Painel › clique no torneio',
        media: '1.12.0/etapas.gif'
      },
      {
        heading: 'Inscritos e pagamentos',
        kind: 'novo',
        text: 'Digite os nomes, cole a lista copiada do site do jogo ou leia o arquivo do TOM. A lista fica em ordem alfabética, uma chave marca quem pagou, e o pote e a premiação se atualizam ao lado. Se a pessoa deve de outro torneio, o aviso aparece no nome dela.',
        where: 'Painel › torneio › Inscritos e pagamentos',
        media: '1.12.0/inscritos.gif'
      },
      {
        heading: 'Premiação em boosters, pelo valor',
        kind: 'novo',
        text: 'Cadastre um ou mais tipos de booster, cada um com o seu preço, e o programa divide o pote entre os premiados. Se der quebrado, você escolhe arredondar para baixo ou para cima. Uma tabela mostra quantos jogadores levam a top 3, 4, 8, 16 e assim por diante, e cada opção tem um “?” que explica a diferença.',
        where: 'Painel › torneio › Taxa e premiação',
        media: '1.12.0/boosters.gif'
      },
      {
        heading: 'Lista de inscritos na TV',
        kind: 'novo',
        text: 'Mostre na TV quem está inscrito, quem já pagou e as mesas do torneio, com o jogo e o QR code do check-in sempre à vista. Quando o cronômetro começa, a lista sai sozinha.',
        where: 'Compartilhar Conteúdo › Lista de inscritos',
        media: '1.12.0/lista-tv.gif'
      },
      {
        heading: 'Sorteio no Coliseu',
        kind: 'novo',
        text: 'Sorteie um dos inscritos com uma batalha de gladiadores na TV: eles vão saindo um a um, até sobrar o sorteado. Você escolhe quanto tempo dura, de 20 segundos a uma hora, o que serve também para o intervalo. Tem música e sons, com volume próprio.',
        where: 'Torneio em andamento › Sortear',
        media: '1.12.0/batalha.gif'
      },
      {
        heading: 'Batalha naval e corrida de bigas',
        kind: 'novo',
        text: 'O sorteio tem mais dois jeitos: navios na arena inundada, em que quem perde afunda, e bigas na pista, em que quem capota sai. Se o computador não der conta das animações, elas ficam mais leves sozinhas.',
        where: 'Torneio em andamento › Sortear',
        media: '1.12.0/naval-corrida.gif'
      },
      {
        heading: 'Jogadores',
        kind: 'novo',
        text: 'Veja quem está devendo, quem mais gastou e o histórico de torneios de cada pessoa. A página abre nos últimos 30 dias, e dá para mudar o período.',
        where: 'Menu › Jogadores',
        media: '1.12.0/jogadores.gif'
      },
      {
        heading: 'Análises',
        kind: 'novo',
        text: 'Descubra em quais jogos vale investir, quais estão caindo e quais pararam. O ano inteiro também aparece mês a mês, com um resumo.',
        where: 'Menu › Análises',
        media: '1.12.0/analises.gif'
      },
      {
        heading: 'Calendário de cara nova',
        kind: 'melhoria',
        text: 'O próximo torneio vem em destaque, com os dias seguintes logo depois, e um filtro mostra só o jogo que você quer ver.',
        where: 'Menu › Calendário',
        media: '1.12.0/calendario.gif'
      },
      {
        heading: 'Cancelar um torneio que não vai acontecer',
        kind: 'novo',
        text: 'Antes de começar, dá para cancelar o torneio. Ninguém fica devendo, e o programa lembra quem já tinha pago e precisa receber de volta.',
        where: 'Painel › torneio › Cancelar'
      },
      {
        heading: 'Cores dos jogos',
        kind: 'melhoria',
        text: 'Magic agora é branco, Pokémon amarelo, One Piece azul e Yu-Gi-Oh! marrom. Se você já tinha escolhido outra cor para um jogo, ela continua como estava.',
        where: 'Menu › Modelos'
      }
    ]
  },
  {
    version: '1.11.0',
    title: 'Conteúdo e premiação na TV, cronômetros coloridos e configurações de cara nova',
    items: [
      {
        heading: 'Cores no cronômetro',
        kind: 'novo',
        text: 'O anel do cronômetro já mostra desde o início o que vem pela frente: verde, amarelo (últimos 5 minutos) e vermelho (tempo extra). Ele vai se esvaziando, e o número muda de cor na hora certa. No widget, o número também muda de cor.'
      },
      {
        heading: 'Compartilhar conteúdo em qualquer tela',
        kind: 'novo',
        text: 'Agora dá para mostrar uma janela ou um print em uma tela, ou em várias de uma vez, sem precisar de torneio. Cabem até dois conteúdos ao mesmo tempo, nas telas e nos torneios. A partir do amarelo (últimos 5 minutos), o timer passa à frente do conteúdo e do slideshow.',
        where: 'Painel › Telas › Compartilhar Conteúdo'
      },
      {
        heading: 'Premiação na TV',
        kind: 'novo',
        text: 'Com o torneio encerrado, um botão mostra na TV quanto cada colocação recebe, em crédito na loja ou em boosters. Dá para deixar ao lado do print da classificação.',
        where: 'Painel › torneio encerrado › Mostrar premiação'
      },
      {
        heading: 'Alarmes em um só lugar',
        kind: 'melhoria',
        text: 'Som, volume, toques, saídas de som e avisos falados agora ficam juntos nas Configurações. Som, volume e toques valem de uma vez para todos os jogos, e cada modelo ainda pode ter os seus.',
        where: 'Configurações › Alarmes'
      },
      {
        heading: 'Configurações de cara nova',
        kind: 'melhoria',
        text: 'Cada assunto ficou no seu cartão, com chaves de ligar e desligar, botões no lugar de listas e o aviso “Salvo” a cada mudança. Também há mensagens prontas para todas as TVs.',
        where: 'Configurações e a engrenagem de cada TV'
      },
      {
        heading: 'Número de cada tela no painel',
        kind: 'melhoria',
        text: 'Cada TV da lista Telas do painel agora mostra o número da sua tela, o mesmo que aparece nela ao clicar em Identificar. Enquanto as telas mostram os números, eles acendem também no painel, para saber qual é qual na hora.',
        where: 'Painel › Telas › Identificar'
      },
      {
        heading: 'Modo leve',
        kind: 'novo',
        text: 'Em computadores com pouca memória, o Modo leve desliga as animações de enfeite das TVs (faíscas, luzes e brilhos) e o programa fica bem mais leve. Os avisos de fim de tempo continuam piscando. Em computadores com 8 GB ou menos ele já vem ligado, e dá para ligar e desligar quando quiser.',
        where: 'Configurações › Computador'
      },
      {
        heading: 'Menos memória com muitas TVs',
        kind: 'melhoria',
        text: 'Todas as TVs agora rodam juntas num só processo, e as telas que ninguém vê não ficam mais abertas por trás. Com 8 TVs, o programa usa cerca de 30% menos memória, e 35% com o Modo leve. Se as TVs travarem, elas reabrem sozinhas em poucos segundos e o painel avisa.'
      }
    ]
  },
  {
    version: '1.10.0',
    title: 'Mesas da loja, premiação automática e um widget que vai aonde você quiser',
    items: [
      {
        heading: 'Cada torneio nas suas mesas',
        kind: 'novo',
        text: 'No fim do check-in, informe os jogadores e a partir de qual mesa o torneio vai. O programa sugere a primeira mesa livre, mostra o mapa da loja com as mesas dos outros torneios e não deixa passar da capacidade. Clique numa mesa do mapa para começar nela.',
        where: 'Iniciar um torneio › Mesas',
        media: '1.10.0/mesas-inicio.gif'
      },
      {
        heading: 'Mesas na TV',
        kind: 'novo',
        text: 'Assim que as mesas são escolhidas, a TV do torneio mostra por 5 minutos onde os jogadores sentam, como “Mesas 9 a 16”. Para mostrar de novo, é só pedir no menu do torneio.',
        where: 'Menu ⋯ do torneio › Mostrar mesas na TV',
        media: '1.10.0/mesas-tv.gif'
      },
      {
        heading: 'Ver mesas',
        kind: 'novo',
        text: 'O botão no topo dos campeonatos mostra quantas mesas estão em uso e abre o mapa da loja: cada torneio na sua cor e com a logo do jogo, as mesas livres e o maior espaço livre para o próximo torneio. Passe o mouse num torneio para acender as mesas dele.',
        where: 'Campeonatos › Ver mesas',
        media: '1.10.0/ver-mesas.gif'
      },
      {
        heading: 'Capacidade da loja',
        kind: 'novo',
        text: 'Diga quantos jogadores a loja comporta ao mesmo tempo. Com 108 lugares são 54 mesas, em 9 mesas compridas de 12 lugares. É o limite do mapa e da escolha das mesas.',
        where: 'Configurações › Sua loja',
        media: '1.10.0/capacidade.gif'
      },
      {
        heading: 'Rodadas pelo número de jogadores',
        kind: 'novo',
        text: 'Com os jogadores do check-in, o programa sugere as rodadas do suíço: 8 jogadores jogam 3 rodadas, 16 jogam 4, 32 jogam 5. Dá para mudar o número sugerido, e os jogadores aparecem no cartão do torneio.',
        where: 'Iniciar um torneio › Jogadores e rodadas',
        media: '1.10.0/rodadas.gif'
      },
      {
        heading: 'Premiação automática',
        kind: 'novo',
        text: 'Com a inscrição de cada jogo no modelo, o programa calcula o pote e o prêmio de cada colocação, já descontando o repasse e a parte da loja. Ajuste só para um torneio, ou copie a premiação pronta para mandar no grupo.',
        where: 'Iniciar um torneio › Premiação, e menu ⋯ › Premiação',
        media: '1.10.0/premiacao.gif'
      },
      {
        heading: 'Widget arrastável',
        kind: 'melhoria',
        text: 'Arraste o widget do timer para qualquer lugar da tela, e ele lembra onde ficou. Um clique sem arrastar continua abrindo o painel.',
        where: 'Widget da área de trabalho',
        media: '1.10.0/widget.gif'
      },
      {
        heading: 'A TV volta sozinha',
        kind: 'correcao',
        text: 'Se o cabo HDMI de uma TV solta e volta, o timer reaparece na TV certa, em tela cheia, sem cobrir o painel do notebook.',
        media: '1.10.0/tv-reconecta.gif'
      },
      {
        heading: 'As TVs não somem mais',
        kind: 'correcao',
        text: 'Passar o mouse nas miniaturas da barra de tarefas do Windows deixava as janelas transparentes, e os timers sumiam das TVs. Agora as TVs ficam sempre à mostra.',
        media: '1.10.0/espiar.gif'
      },
      {
        heading: 'Botões legíveis em qualquer cor',
        kind: 'correcao',
        text: 'Em torneios de cor clara, como o branco do Magic ou o amarelo do Pokémon, a letra dos botões fica escura sozinha para dar para ler.',
        media: '1.10.0/cores-claras.gif'
      },
      {
        heading: 'Novidades em páginas',
        kind: 'melhoria',
        text: 'Esta tela: uma novidade por página, com uma animação de como funciona. Use as setas do teclado para passar, e reveja quando quiser clicando na versão, embaixo do relógio.',
        where: 'Menu lateral › Versão'
      }
    ]
  },
  {
    version: '1.9.0',
    title: 'Torneios em destaque e tempos por formato',
    items: [
      {
        heading: 'Tela exclusiva para torneio em destaque',
        text: 'Um torneio marcado com ★ no calendário ganha uma tela só dele nas TVs, com luzes na cor do jogo, contagem regressiva, inscrição, premiação (o campo Observação) e QR code. Dá para desligar por TV ou em todas.'
      },
      {
        heading: 'Programação',
        text: 'A tela de próximos torneios agora se chama Programação e mostra os próximos 8 dias. Os torneios em destaque aparecem sempre, seja qual for a data.'
      },
      {
        heading: 'Tempos de cada formato',
        text: 'Em Modelos → Editar, cada formato do jogo tem rodada, tempo extra, turnos extras e mensagem da TV, já preenchidos. Mude o que quiser, volte ao oficial com um clique ou crie os seus formatos.'
      },
      {
        heading: 'Riftbound com rodada de 60 minutos',
        text: 'Segue a recomendação oficial. Só muda onde a loja ainda usava os 55 minutos antigos.'
      },
      {
        heading: 'Editor de modelos mais simples',
        text: 'Tudo em três partes. Clique na logo para trocar a imagem, e o programa pergunta antes de fechar se houver alteração não salva.'
      },
      {
        heading: 'Widget mostra quando está pausado',
        text: 'A janelinha acima da hora do Windows agora avisa quando um timer está pausado, inclusive no tempo extra.'
      }
    ]
  },
  {
    version: '1.8.0',
    title: 'Widget do timer na área de trabalho',
    items: [
      {
        heading: 'Widget acima da hora do Windows',
        text: 'Quando o painel está fechado, minimizado ou atrás de outras janelas, uma janelinha sempre por cima mostra cada campeonato em andamento: a logo do jogo, o formato e o tempo restante.'
      },
      {
        heading: 'Um clique abre o painel',
        text: 'Clique no widget para voltar ao painel. Ele não tira o foco do que você está fazendo e some sozinho quando o painel está na frente.'
      },
      {
        heading: 'Pode desligar',
        text: 'Em Configurações → Computador, o interruptor "Widget do timer na área de trabalho" liga e desliga a janelinha.'
      }
    ]
  },
  {
    version: '1.7.0',
    title: 'Tela do organizador totalmente nova',
    items: [
      {
        heading: 'Menu lateral com páginas',
        text: 'Ao vivo, Calendário, Modelos, Histórico e Configurações agora são páginas do menu à esquerda. Os formulários continuam abrindo por cima.'
      },
      {
        heading: 'Ao vivo: os campeonatos no centro',
        text: 'Os campeonatos viram cartões grandes, com o status colorido (pronto, em andamento, pausado, tempo extra, tempo encerrado). As TVs ficam numa coluna à direita. Novo campeonato e Pausar tudo ficam no topo.'
      },
      {
        heading: 'Escolha a TV direto no cartão',
        text: 'O botão com o nome da TV, no pé de cada cartão, lista as TVs: é só marcar ou desmarcar. Arrastar para a TV continua funcionando.'
      },
      {
        heading: 'Hoje no calendário',
        text: 'Uma faixa no topo do Ao vivo mostra os torneios do dia, o horário e quanto falta para o check-in abrir.'
      },
      {
        heading: 'Mensagens prontas na TV',
        text: 'Cada TV tem atalhos como “Pausa de 10 minutos” e “Pareamentos no mural”: um clique coloca, outro tira.'
      },
      {
        heading: 'Histórico com números da loja',
        text: 'Total de torneios, os do mês, duração média, o jogo mais jogado e um gráfico por jogo, com filtro.'
      },
      {
        heading: 'Menos cliques sem querer',
        text: 'Editar, Reiniciar, Encerrar torneio e Remover ficam no botão “⋯” de cada cartão. Agora dá para encerrar um torneio a qualquer momento.'
      },
      {
        heading: 'TVs com acabamento premium',
        text: 'As telas de Hoje, Próximos torneios e a da logo ganharam visual novo: fundo com luz suave, cartões de vidro e o status do check-in em destaque.'
      },
      {
        heading: 'Mais informação na TV',
        text: 'Cada timer mostra a que horas a rodada termina e o nome do jogo. O QR do check-in diz quando o torneio começa e quanto custa. Sem mensagem, a barra anuncia o próximo torneio.'
      },
      {
        heading: 'Escolha o que cada TV mostra',
        text: 'Na engrenagem de cada TV (ou em Configurações, para todas), dá para desligar a tela de Hoje e a de Próximos torneios. Com as duas desligadas, a TV fica só com a logo e a hora.'
      },
      {
        heading: 'Avisos e atalho',
        text: 'Uma mensagem rápida confirma cada ação (mensagem enviada, campeonato criado…). A tecla N abre um novo campeonato.'
      }
    ]
  },
  {
    version: '1.6.0',
    title: 'Mais controle sobre as telas e o calendário',
    items: [
      {
        heading: 'Segundo plano na bandeja do Windows',
        text: 'Fechar o painel no X não encerra mais o programa: ele continua rodando na bandeja e as TVs seguem com os timers. Para fechar de vez, botão direito no ícone da bandeja e Sair.'
      },
      {
        heading: 'Mouse travado na tela principal',
        text: 'O mouse não vai mais para as TVs. Dá para desligar nas Configurações ou no menu da bandeja.'
      },
      {
        heading: 'Janela ao vivo na TV',
        text: 'Em Compartilhar Conteúdo, o botão Ao vivo mostra a janela em tempo real, em vez de uma foto. O Print continua disponível. A janela sai da TV se for fechada ou minimizada.'
      },
      {
        heading: 'Configurar Navegador',
        text: 'Um passo a passo (Edge, Chrome e Firefox) para o navegador não congelar na TV quando outra janela fica por cima.'
      },
      {
        heading: 'Torneios Quinzenal e Mensal',
        text: 'No calendário, além de Uma vez e Toda semana, agora há Quinzenal (semana sim, semana não) e Mensal (por exemplo, todo 1º sábado do mês). O “i” ao lado de Repetição explica cada opção.'
      },
      {
        heading: 'Ocultar a Tela Principal',
        text: 'O cartão da Tela Principal ganhou o botão Ocultar. A TV continua funcionando, e dá para mostrar de novo pela linha que aparece embaixo.'
      }
    ]
  }
]

/** The notes of this version, if it has any. */
export function notesFor(version: string): PatchNote | null {
  return PATCH_NOTES.find((n) => n.version === version) ?? null
}
