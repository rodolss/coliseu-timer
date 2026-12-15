import { vi } from 'vitest'
import type { ColiseuApi, TvNotice } from '@shared/api'
import type { Command } from '@shared/commands'
import type { AppState } from '@shared/model'

export { makeChampionship, makeState, makeTv } from './fixtures'

export function installFakeApi(state: AppState) {
  const dispatch = vi.fn<(cmd: Command) => void>()
  const listeners = new Set<(s: AppState) => void>()
  const liveListeners = new Set<(ids: string[]) => void>()
  const noticeListeners = new Set<(kind: TvNotice) => void>()
  const api: ColiseuApi = {
    getState: () => Promise.resolve(state),
    onState: (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    dispatch,
    listDisplays: vi.fn(() => Promise.resolve([])),
    identifyDisplays: vi.fn(),
    focusPanel: vi.fn(),
    widgetDrag: vi.fn(),
    pickMedia: vi.fn(() => Promise.resolve(null)),
    listWindows: vi.fn(() => Promise.resolve([])),
    captureWindow: vi.fn(() => Promise.resolve(null)),
    getUpdate: vi.fn(() => Promise.resolve({ current: '1.1.0', status: { kind: 'current' as const } })),
    onUpdate: vi.fn(() => () => undefined),
    installUpdate: vi.fn(),
    speak: vi.fn(() => Promise.resolve(null)),
    getSystemInfo: vi.fn(() => Promise.resolve({ totalMemoryGb: 8 })),
    // Like the running program: every TV has its window.
    getLiveTvs: vi.fn(() => Promise.resolve(state.tvs.map((tv) => tv.id))),
    onLiveTvs: (cb) => {
      liveListeners.add(cb)
      return () => liveListeners.delete(cb)
    },
    onNotice: (cb) => {
      noticeListeners.add(cb)
      return () => noticeListeners.delete(cb)
    }
  }
  window.coliseu = api
  return {
    api,
    dispatch,
    emit: (next: AppState) => listeners.forEach((cb) => cb(next)),
    emitLiveTvs: (ids: string[]) => liveListeners.forEach((cb) => cb(ids)),
    emitNotice: (kind: TvNotice) => noticeListeners.forEach((cb) => cb(kind))
  }
}
