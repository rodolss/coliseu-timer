import type { ColiseuApi } from '@shared/api'
import type { Command } from '@shared/commands'

declare global {
  interface Window {
    coliseu: ColiseuApi
  }
}

/** Always read lazily so tests can install a fake `window.coliseu`. */
export const api = (): ColiseuApi => window.coliseu

export function dispatch(cmd: Command): void {
  window.coliseu.dispatch(cmd)
}
