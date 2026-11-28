import type { Command } from './commands'
import type { DisplayInfo } from './displays'
import type { AppState } from './model'

export interface PickedMedia {
  file: string
  label: string
}

/** What the preload exposes to every window as `window.coliseu`. */
export interface ColiseuApi {
  getState(): Promise<AppState>
  onState(cb: (state: AppState) => void): () => void
  dispatch(cmd: Command): void
  listDisplays(): Promise<DisplayInfo[]>
  identifyDisplays(): void
  pickMedia(kind: 'image' | 'sound'): Promise<PickedMedia | null>
}

export const IPC = {
  getState: 'state:get',
  stateChanged: 'state:changed',
  command: 'command',
  listDisplays: 'displays:list',
  identify: 'displays:identify',
  pickMedia: 'media:pick'
} as const
