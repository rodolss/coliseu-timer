import type { AppState, Championship } from '@shared/model'
import { startTimer } from '@shared/timer'
import { makeChampionship, makeState } from '@renderer/fixtures'

/** The store as the scenes of 1.10.0 show it: its models, with the colours the Coliseu uses. */
export function store(partial: Partial<AppState> = {}): AppState {
  const state = makeState()
  const colours: Record<string, string> = { MAGIC: '#ffffff', POKEMON: '#faf200', 'ONE PIECE': '#2563eb' }
  const presets = state.presets.map((p) => (colours[p.name] ? { ...p, color: colours[p.name]! } : p))
  return { ...state, presets, settings: { ...state.settings, storeName: 'Coliseu', lastSeenVersion: '1.10.0' }, ...partial }
}

/** A Standard tournament of one of the store's games. */
export function tournament(state: AppState, game: string, partial: Partial<Championship> = {}): Championship {
  const p = state.presets.find((x) => x.name === game)
  if (!p) throw new Error(`Sem modelo ${game}`)
  return makeChampionship({
    presetId: p.id,
    name: 'Standard',
    color: p.color,
    image: p.image,
    prize: p.prize,
    durationMs: p.durationMs,
    totalRounds: 5,
    ...partial
  })
}

/** The same tournament, its round started this many minutes ago. */
export function running(c: Championship, minutesIn: number): Championship {
  const at = Date.now() - minutesIn * 60_000
  return { ...c, startedAt: at, timer: startTimer(c.timer, at) }
}

/** The tournaments on when the scenes start: Commander (Magic) and Standard (One Piece), with their tables. */
export function floor(state: AppState): Championship[] {
  return [
    running(tournament(state, 'MAGIC', { id: 'magic', name: 'Commander', players: 25, firstTable: 1 }), 21),
    running(tournament(state, 'ONE PIECE', { id: 'onepiece', name: 'Standard', players: 19, firstTable: 43 }), 12)
  ]
}

/** Liga Lorcana, at R$ 20 the entry. */
export function lorcana(state: AppState, partial: Partial<Championship> = {}): Championship {
  const liga = tournament(state, 'LORCANA', { id: 'lorcana', name: 'Liga Lorcana', ...partial })
  return { ...liga, prize: { ...liga.prize, entry: 20 } }
}
