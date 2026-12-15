import type { ColiseuApi } from '@shared/api'
import { applyCommand, type Command } from '@shared/commands'
import type { AppState } from '@shared/model'
import type { SceneApi } from './scene'

/**
 * The program's api for a scene: the real reducer over a state kept in the page, so clicks in the
 * scene change it as they would in the program. Nothing reaches a disk, a screen or a speaker.
 */
export function installSceneApi(initial: AppState, version: string): SceneApi {
  let state = initial
  let n = 0
  const listeners = new Set<(s: AppState) => void>()
  const set = (next: AppState) => {
    state = next
    listeners.forEach((cb) => cb(next))
  }
  const dispatch = (cmd: Command) => set(applyCommand(state, cmd, Date.now(), () => `scene${++n}`))
  const api: ColiseuApi = {
    getState: () => Promise.resolve(state),
    onState: (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    dispatch,
    listDisplays: () => Promise.resolve([]),
    identifyDisplays: () => undefined,
    focusPanel: () => undefined,
    // The widget is moved by the main process in the program; the scene moves it itself.
    widgetDrag: (phase) => window.dispatchEvent(new CustomEvent('scene:widget-drag', { detail: phase })),
    pickMedia: () => Promise.resolve(null),
    listWindows: () => Promise.resolve([]),
    captureWindow: () => Promise.resolve(null),
    getUpdate: () => Promise.resolve({ current: version, status: { kind: 'current' } }),
    onUpdate: () => () => undefined,
    installUpdate: () => undefined,
    speak: () => Promise.resolve(null),
    // The pictures show a store computer: 8 GB.
    getSystemInfo: () => Promise.resolve({ totalMemoryGb: 8 }),
    // In the pictures every TV has its window: the panel sounds nothing for them.
    getLiveTvs: () => Promise.resolve(state.tvs.map((tv) => tv.id)),
    onLiveTvs: () => () => undefined,
    onNotice: () => () => undefined
  }
  window.coliseu = api
  return { state: () => state, dispatch, set }
}
