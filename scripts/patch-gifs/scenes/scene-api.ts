import type { ColiseuApi } from '@shared/api'
import { applyCommand, type Command } from '@shared/commands'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import type { SceneApi } from './scene'

/**
 * The screens a scene's computer has: the notebook's own, then the TVs' screens, in the order a scene
 * lists them (`displayOrder`, by display id) or the TVs' order. TVs without a screen add none.
 */
function displaysOf(state: AppState, order?: number[]): DisplayInfo[] {
  const notebook: DisplayInfo = { id: 1, label: 'Tela integrada', primary: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
  const tvs = state.tvs.flatMap((tv) => (tv.display ? [tv.display] : []))
  const sorted = order ? [...tvs].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : tvs
  return [notebook, ...sorted.map((d, i) => ({ id: d.id, label: d.label, primary: false, bounds: { x: 1920 * (i + 1), y: 0, width: d.width, height: d.height } }))]
}

/**
 * The program's api for a scene: the real reducer over a state kept in the page, so clicks in the
 * scene change it as they would in the program. Nothing reaches a disk, a screen or a speaker.
 */
export function installSceneApi(initial: AppState, version: string, displayOrder?: number[]): SceneApi {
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
    listDisplays: () => Promise.resolve(displaysOf(state, displayOrder)),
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
