import type { TimerState } from './timer'

export type BuiltinSoundId = 'classic' | 'beep' | 'bell' | 'siren'

export type SoundRef = { kind: 'builtin'; id: BuiltinSoundId } | { kind: 'file'; file: string; label: string }

/** Settings shared by a preset and the championships created from it. */
export interface TimerConfig {
  durationMs: number
  overtimeEnabled: boolean
  overtimeDurationMs: number
  totalRounds: number
  endMessage: string
  sound: SoundRef
  /** 0–1 */
  volume: number
}

export interface Preset extends TimerConfig {
  id: string
  name: string
  color: string
  image: string | null
}

export interface Championship extends TimerConfig {
  id: string
  presetId: string | null
  name: string
  color: string
  image: string | null
  round: number
  timer: TimerState
  pausedByPauseAll: boolean
}

export type TvLayout = 1 | 2 | 3 | 4

export interface DisplayRef {
  id: number
  label: string
  width: number
  height: number
}

export interface Tv {
  id: string
  name: string
  display: DisplayRef | null
  layout: TvLayout
  /** Championship ids; length always equals `layout`. */
  slots: (string | null)[]
  message: string
  alarmOnTv: boolean
  /** The operator freed this TV's screen: its window no longer stays above other windows. Reset on restart. */
  released: boolean
  /** '' = Windows default output */
  audioDeviceId: string
}

export interface Settings {
  openAtLogin: boolean
  panelAudioDeviceId: string
  testMode: boolean
}

export interface AppState {
  version: 1
  presets: Preset[]
  championships: Championship[]
  tvs: Tv[]
  settings: Settings
}

export type NewId = () => string
