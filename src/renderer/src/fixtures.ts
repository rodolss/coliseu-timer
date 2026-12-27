/**
 * Made-up championships, TVs and states: for the tests, and for the scenes recorded as the patch
 * notes' animations (scripts/patch-gifs). No test library here, so both can use them.
 */
import type { AppState, Championship, Tv } from '@shared/model'
import { defaultState } from '@shared/persistence'
import { NO_PRIZE } from '@shared/prize'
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
    shares: [],
    ended: false,
    startedAt: null,
    endedAt: null,
    players: null,
    firstTable: null,
    tablesUntil: null,
    // Closed, so the tournament is ready to start.
    registrationClosedAt: 0,
    // A MAGIC at R$ 20 entry, like the store's.
    prize: { ...NO_PRIZE, entry: 20 },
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
    shares: [],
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
