/**
 * What changed in each version, in the operator's words. The panel shows the notes of the running
 * version once, the first time it opens after an update. Add an entry here with every release.
 */
export interface PatchNote {
  version: string
  /** Short headline and the list of changes. */
  title: string
  items: { heading: string; text: string }[]
}

export const PATCH_NOTES: PatchNote[] = [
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
