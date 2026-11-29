import { gameOf } from './game-formats'
import type { AppState, Championship, TournamentRecord } from './model'
import { remainingAt } from './timer'

/** How many recent tournaments of a kind the average is taken from. */
const SAMPLE = 10

export type ForecastBasis = { kind: 'format' | 'game'; count: number } | { kind: 'preset' }

export interface Forecast {
  /** When the tournament should end (epoch ms). */
  at: number
  /** What the time per round comes from. */
  basis: ForecastBasis
}

const formatKey = (name: string) => name.trim().toUpperCase()

/** Average time per round (overtime and breaks included) of the most recent tournaments given. */
function perRound(records: TournamentRecord[]): number {
  const recent = records
    .filter((r) => r.rounds > 0)
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, SAMPLE)
  return recent.reduce((sum, r) => sum + r.durationMs / r.rounds, 0) / recent.length
}

/**
 * When a tournament should end: what is left of the current round plus its usual extra (overtime,
 * results, pairings), plus the rounds left. The time per round is the average of past tournaments
 * of the same format, else of the same game, else the championship's own round time + overtime
 * limit + the usual break between rounds.
 */
export function forecastEnd(c: Championship, state: AppState, now: number): Forecast | null {
  if (c.ended) return null
  const game = gameOf(c)
  const usable = state.history.filter((r) => r.rounds > 0)
  const sameGame = usable.filter((r) => r.game === game)
  const sameFormat = sameGame.filter((r) => formatKey(r.name) === formatKey(c.name))
  const group = sameFormat.length ? sameFormat : sameGame
  const basis: ForecastBasis = sameFormat.length
    ? { kind: 'format', count: Math.min(SAMPLE, sameFormat.length) }
    : sameGame.length
      ? { kind: 'game', count: Math.min(SAMPLE, sameGame.length) }
      : { kind: 'preset' }
  const round = group.length
    ? perRound(group)
    : c.durationMs + (c.overtimeEnabled ? c.overtimeDurationMs : 0) + state.settings.roundBreakMs
  const extra = Math.max(0, round - c.durationMs)
  const current = Math.max(0, remainingAt(c.timer, now)) + extra
  const later = Math.max(0, c.totalRounds - c.round) * round
  return { at: Math.round(now + current + later), basis }
}

/** A duration as people say it: 3h 42min, 45min. */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min`
}
