/** Where the program stands with its automatic updates (from GitHub Releases). */
export type UpdateStatus =
  | { kind: 'dev' } // a development run: no updates
  | { kind: 'checking' }
  | { kind: 'current' } // up to date
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'ready'; version: string } // downloaded: installs when the program closes
  | { kind: 'error' } // no internet, GitHub down…: tried again later

export interface UpdateInfo {
  /** The version running now. */
  current: string
  status: UpdateStatus
}

/** One line for the settings: how the program is doing with updates. */
export function updateLabel({ current, status }: UpdateInfo): string {
  switch (status.kind) {
    case 'dev':
      return `Versão ${current} · cópia de desenvolvimento (não se atualiza)`
    case 'checking':
      return `Versão ${current} · procurando atualização…`
    case 'current':
      return `Versão ${current} · atualizado`
    case 'downloading':
      return `Versão ${current} · baixando a versão ${status.version} (${status.percent}%)`
    case 'ready':
      return `Versão ${current} · versão ${status.version} pronta: instala ao fechar o programa`
    case 'error':
      return `Versão ${current} · não foi possível procurar atualização agora (tenta de novo mais tarde)`
  }
}
