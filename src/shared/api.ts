import type { Command } from './commands'
import type { DisplayInfo } from './displays'
import type { AppState } from './model'
import type { UpdateInfo } from './update'

/** An open window offered for a print: its title and a small preview. */
export interface WindowSource {
  id: string
  name: string
  /** data: URL of the preview image */
  thumbnail: string
  /** data: URL of the program icon, when Windows gives one */
  icon: string | null
}

/** About this computer, for the settings. */
export interface SystemInfo {
  /** Installed memory, rounded to whole GB (a "8 GB" computer says 8). */
  totalMemoryGb: number
}

export interface PickedMedia {
  file: string
  label: string
}

/** What the preload exposes to every window as `window.coliseu`. */
export type TvNotice = 'reopened' | 'gave-up'

export interface ColiseuApi {
  getState(): Promise<AppState>
  onState(cb: (state: AppState) => void): () => void
  dispatch(cmd: Command): void
  listDisplays(): Promise<DisplayInfo[]>
  identifyDisplays(): void
  /** Brings the panel to the front (the desktop widget asks for it when clicked). */
  focusPanel(): void
  /** The desktop widget is being dragged ('start') or was let go ('end'). */
  widgetDrag(phase: 'start' | 'end'): void
  pickMedia(kind: 'image' | 'sound'): Promise<PickedMedia | null>
  /** Open windows (browsers etc.) with a preview, to pick one for a print. */
  listWindows(): Promise<WindowSource[]>
  /** Takes a print of that window and keeps it in the app; returns its file name, or null if it is gone. */
  captureWindow(id: string): Promise<string | null>
  /** The running version and where the automatic update stands. */
  getUpdate(): Promise<UpdateInfo>
  onUpdate(cb: (info: UpdateInfo) => void): () => void
  /** "Reiniciar agora": install the downloaded version right away. */
  installUpdate(): void
  /** A WAV file (served as media) saying this SSML with Windows' voices, or null when it cannot. */
  speak(ssml: string): Promise<string | null>
  /** About this computer: how much memory it has (Modo leve is recommended up to 8 GB). */
  getSystemInfo(): Promise<SystemInfo>
  /** The TVs whose window is open and working (the panel sounds the alarms of the others). */
  getLiveTvs(): Promise<string[]>
  onLiveTvs(cb: (tvIds: string[]) => void): () => void
  /** The TVs' process crashed: they were reopened, or they crashed too often and were left closed. */
  onNotice(cb: (kind: TvNotice) => void): () => void
}

export const IPC = {
  getState: 'state:get',
  stateChanged: 'state:changed',
  command: 'command',
  listDisplays: 'displays:list',
  identify: 'displays:identify',
  focusPanel: 'panel:focus',
  widgetDrag: 'widget:drag',
  pickMedia: 'media:pick',
  listWindows: 'windows:list',
  captureWindow: 'windows:capture',
  getUpdate: 'update:get',
  updateChanged: 'update:changed',
  installUpdate: 'update:install',
  speak: 'voice:speak',
  getSystemInfo: 'system:info',
  getLiveTvs: 'tvs:live:get',
  liveTvsChanged: 'tvs:live',
  notice: 'panel:notice'
} as const
