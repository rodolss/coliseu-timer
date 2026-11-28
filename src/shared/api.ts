import type { Command } from './commands'
import type { DisplayInfo } from './displays'
import type { AppState } from './model'

/** An open window offered for a print: its title and a small preview. */
export interface WindowSource {
  id: string
  name: string
  /** data: URL of the preview image */
  thumbnail: string
  /** data: URL of the program icon, when Windows gives one */
  icon: string | null
}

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
  /** Open windows (browsers etc.) with a preview, to pick one for a print. */
  listWindows(): Promise<WindowSource[]>
  /** Takes a print of that window and keeps it in the app; returns its file name, or null if it is gone. */
  captureWindow(id: string): Promise<string | null>
}

export const IPC = {
  getState: 'state:get',
  stateChanged: 'state:changed',
  command: 'command',
  listDisplays: 'displays:list',
  identify: 'displays:identify',
  pickMedia: 'media:pick',
  listWindows: 'windows:list',
  captureWindow: 'windows:capture'
} as const
