import { vi } from 'vitest'
import type { ColiseuApi } from '@shared/api'
import type { Command } from '@shared/commands'
import type { AppState, Championship, Tv } from '@shared/model'
import { defaultState } from '@shared/persistence'
import { createTimer } from '@shared/timer'

let seq = 0

export function makeChampionship(partial: Partial<Championship> = {}): Championship {
  const durationMs = partial.durationMs ?? 3000000
  return {
    id: `c${++seq}`,
    presetId: null,
    name: 'MAGIC',
    color: '#d97706',
    image: null,
    round: 1,
    timer: createTimer(durationMs, { overtimeEnabled: true, overtimeDurationMs: 300000 }),
    pausedByPauseAll: false,
    snapshot: null,
    snapshotUntil: null,
    liveWindow: null,
    ended: false,
    startedAt: null,
    endedAt: null,
    durationMs,
    overtimeEnabled: true,
    overtimeDurationMs: 300000,
    totalRounds: 4,
    endMessage: 'TEMPO! 5 turnos extras',
    sound: { kind: 'builtin', id: 'classic' },
    volume: 1,
    finalMessage: 'REPORTEM OS RESULTADOS',
    alarmPlaysTimeUp: 1,
    alarmPlaysFinal: 2,
    ...partial
  }
}

export function makeTv(partial: Partial<Tv> = {}): Tv {
  return {
    id: `tv${++seq}`,
    name: 'TV Entrada',
    display: null,
    layout: 1,
    slots: [null],
    message: '',
    alarmOnTv: true,
    released: false,
    rotation: 0,
    audioDeviceId: '',
    slideshow: false,
    showToday: true,
    showUpcoming: true,
    showFeatured: true,
    ...partial
  }
}

export function makeState(partial: Partial<AppState> = {}): AppState {
  let n = 0
  return { ...defaultState(() => `p${++n}`), ...partial }
}

export function installFakeApi(state: AppState) {
  const dispatch = vi.fn<(cmd: Command) => void>()
  const listeners = new Set<(s: AppState) => void>()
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
    pickMedia: vi.fn(() => Promise.resolve(null)),
    listWindows: vi.fn(() => Promise.resolve([])),
    captureWindow: vi.fn(() => Promise.resolve(null)),
    getUpdate: vi.fn(() => Promise.resolve({ current: '1.1.0', status: { kind: 'current' as const } })),
    onUpdate: vi.fn(() => () => undefined),
    installUpdate: vi.fn(),
    speak: vi.fn(() => Promise.resolve(null))
  }
  window.coliseu = api
  return { api, dispatch, emit: (next: AppState) => listeners.forEach((cb) => cb(next)) }
}
