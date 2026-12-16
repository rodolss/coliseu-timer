import type { ComponentType } from 'react'
import type { Command } from '@shared/commands'
import type { AppState } from '@shared/model'

/** What a scene can do to its made-up program while it is recorded. */
export interface SceneApi {
  state(): AppState
  dispatch(cmd: Command): void
  set(next: AppState): void
}

/** One situation of the program, shown with its real components, to be recorded as an animation. */
export interface Scene {
  /** The state the program starts from. */
  state: () => AppState
  /** What the window shows. */
  View: ComponentType
  /** Changes the recorder triggers by name, for what the mouse cannot do (a cable coming loose). */
  acts?: Record<string, (api: SceneApi) => void>
  /** The order the computer lists the TVs' screens in, by display id (what Identificar numbers them by). */
  displayOrder?: number[]
}

/** Moves the recorder may ask for that are only look (a caption, a before/after switch). */
export function emit(name: string, detail?: unknown): void {
  window.dispatchEvent(new CustomEvent(`scene:${name}`, { detail }))
}
