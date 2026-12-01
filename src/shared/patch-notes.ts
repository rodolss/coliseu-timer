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
