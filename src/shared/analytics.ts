import { gameOf } from './game-formats'
import { GAME_LOGOS } from './game-logos'
import { localDate, localTime } from './local-time'
import type { AppState } from './model'
import { nextDate } from './schedule'

const DAY = 86_400_000
/** A game with no tournament for longer than this is stopped. */
export const IDLE_DAYS = 30
/** Fewer players than this in a tournament, on average, asks for attention. */
export const FEW_PLAYERS = 8
/** How much the average must move, in %, to say that a game grows or falls. */
export const TREND_PERCENT = 20
/** Tournaments needed on each side to compare two periods. */
const ENOUGH = 2

export type GameStatus = 'growing' | 'steady' | 'unknown' | 'few' | 'falling' | 'idle' | 'never'

/** One tournament that happened, from its registration list or, without one, from the history. */
interface Played {
  game: string
  format: string
  at: number
  /** null when nobody told how many came. */
  players: number | null
  income: number
  people: string[]
  durationMs: number | null
}

export interface Group {
  name: string
  tournaments: number
  average: number | null
}

export interface GameAnalysis {
  game: string
  /** The shipped logo, when the game has one. */
  logo: string | null
  status: GameStatus
  tournaments: number
  /** Registrations in the period; null when no tournament told its players. */
  players: number | null
  average: number | null
  /** Different people on the lists. */
  people: number
  income: number
  /** The average against the period before, in %; null without enough tournaments on both sides. */
  change: number | null
  /** Registrations in each of the last six months, the oldest first. */
  months: { month: string; players: number }[]
  lastAt: number | null
  /** The next one on the calendar. */
  nextAt: number | null
  formats: Group[]
  weekdays: Group[]
  averageMs: number | null
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const labelOf = (id: string | null, name: string): string => GAME_LOGOS.find((g) => g.id === id)?.label ?? name
const mean = (values: number[]): number | null => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
const known = (list: Played[]): number[] => list.flatMap((p) => (p.players === null ? [] : [p.players]))

function played(state: AppState): Played[] {
  const lists = state.rosters.filter((r) => !r.cancelledAt && r.entries.length > 0)
  const records = new Map(state.history.flatMap((h) => (h.rosterId ? [[h.rosterId, h] as const] : [])))
  const ids = new Set(lists.map((r) => r.id))
  return [
    ...lists.map((r): Played => {
      const record = records.get(r.id)
      return {
        game: r.game,
        format: r.name,
        at: record?.startedAt ?? r.createdAt,
        players: Math.max(r.entries.length, record?.players ?? 0),
        income: (r.fee ?? 0) * r.entries.filter((e) => e.paidAt !== null).length,
        people: r.entries.map((e) => e.playerId),
        durationMs: record?.durationMs ?? null
      }
    }),
    ...state.history
      .filter((h) => !h.rosterId || !ids.has(h.rosterId))
      .map((h): Played => ({ game: labelOf(h.game, h.name), format: h.name, at: h.startedAt, players: h.players, income: 0, people: [], durationMs: h.durationMs }))
  ]
}

function groups(list: Played[], nameOf: (p: Played) => string): Group[] {
  return [...new Set(list.map(nameOf))]
    .map((name) => {
      const mine = list.filter((p) => nameOf(p) === name)
      return { name, tournaments: mine.length, average: mean(known(mine)) }
    })
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0) || b.tournaments - a.tournaments)
}

function statusOf(a: Pick<GameAnalysis, 'lastAt' | 'change' | 'average'>, now: number): GameStatus {
  if (a.lastAt === null) return 'never'
  if (now - a.lastAt > IDLE_DAYS * DAY) return 'idle'
  if (a.change !== null && a.change <= -TREND_PERCENT) return 'falling'
  if (a.average !== null && a.average < FEW_PLAYERS) return 'few'
  if (a.change === null) return 'unknown'
  return a.change >= TREND_PERCENT ? 'growing' : 'steady'
}

/** Every game of the store (played, on the calendar or in the models) in the last `days`, the biggest public first. */
export function analyseGames(state: AppState, now: number, days: number): GameAnalysis[] {
  const all = played(state).filter((p) => p.at <= now)
  const today = new Date(now)
  const months = [5, 4, 3, 2, 1, 0].map((back) => localDate(new Date(today.getFullYear(), today.getMonth() - back, 1, 12).getTime()).slice(0, 7))
  const presets = new Map(state.presets.map((p) => [p.id, labelOf(gameOf(p), p.name)]))
  const next = new Map<string, number>()
  for (const e of state.schedule) {
    const game = e.presetId === null ? undefined : presets.get(e.presetId)
    const date = nextDate(e, now)
    if (!game || !date) continue
    const at = localTime(date, e.startTime)
    if (at >= now) next.set(game, Math.min(at, next.get(game) ?? Infinity))
  }
  return [...new Set([...all.map((p) => p.game), ...presets.values()])]
    .map((game): GameAnalysis => {
      const ever = all.filter((p) => p.game === game)
      const within = ever.filter((p) => p.at > now - days * DAY)
      const before = ever.filter((p) => p.at > now - 2 * days * DAY && p.at <= now - days * DAY)
      const [mine, theirs] = [known(within), known(before)]
      const [average, was] = [mean(mine), mean(theirs)]
      const change = average !== null && was && mine.length >= ENOUGH && theirs.length >= ENOUGH ? Math.round(((average - was) / was) * 100) : null
      const lastAt = ever.length ? Math.max(...ever.map((p) => p.at)) : null
      const logo = GAME_LOGOS.find((g) => g.label === game)?.id
      return {
        game,
        logo: logo ? `logo:${logo}` : null,
        status: statusOf({ lastAt, change, average }, now),
        tournaments: within.length,
        players: mine.length ? mine.reduce((a, b) => a + b, 0) : within.length ? null : 0,
        average,
        people: new Set(within.flatMap((p) => p.people)).size,
        income: within.reduce((sum, p) => sum + p.income, 0),
        change,
        months: months.map((month) => ({ month, players: known(ever.filter((p) => localDate(p.at).startsWith(month))).reduce((a, b) => a + b, 0) })),
        lastAt,
        nextAt: next.get(game) ?? null,
        formats: groups(within, (p) => p.format),
        weekdays: groups(within, (p) => WEEKDAYS[new Date(p.at).getDay()]!),
        averageMs: mean(within.flatMap((p) => (p.durationMs === null ? [] : [p.durationMs])))
      }
    })
    .sort((a, b) => (b.players ?? 0) - (a.players ?? 0) || b.tournaments - a.tournaments || (b.lastAt ?? 0) - (a.lastAt ?? 0) || a.game.localeCompare(b.game, 'pt-BR'))
}

/** The four answers at the top: where to invest, the biggest and the smallest public, and the longest without a tournament. */
export function highlights(games: GameAnalysis[]) {
  const withPublic = games.filter((g) => g.players !== null && g.players > 0)
  const idle = games.filter((g) => g.status === 'idle').sort((a, b) => a.lastAt! - b.lastAt!)
  return {
    // Growing with the biggest public; with none growing, the biggest one that holds its public.
    invest: withPublic.find((g) => g.status === 'growing') ?? withPublic.find((g) => g.status === 'steady') ?? null,
    biggest: withPublic[0] ?? null,
    smallest: withPublic.length > 1 ? withPublic.at(-1)! : null,
    idle: idle[0] ?? null
  }
}

export interface ReportRow {
  game: string
  logo: string | null
  tournaments: number
  /** null when no tournament told its players. */
  players: number | null
  average: number | null
  /** Paid registrations, in reais. */
  income: number
  /** In how many months of the year it was played. */
  months: number
}
export interface Report {
  games: ReportRow[]
  total: ReportRow
}

/** A year: each of its twelve months and the whole of it, by game, the biggest public first. */
export function yearReport(state: AppState, year: number, now: number): { months: ({ month: string } & Report)[]; year: Report } {
  const mine = played(state).filter((p) => p.at <= now && new Date(p.at).getFullYear() === year)
  const monthOf = (p: Played): string => localDate(p.at).slice(0, 7)
  const row = (game: string, list: Played[]): ReportRow => {
    const told = known(list)
    const logo = GAME_LOGOS.find((g) => g.label === game)?.id
    return {
      game,
      logo: logo ? `logo:${logo}` : null,
      tournaments: list.length,
      players: told.length || list.length === 0 ? told.reduce((a, b) => a + b, 0) : null,
      average: mean(told),
      income: list.reduce((sum, p) => sum + p.income, 0),
      months: new Set(list.map(monthOf)).size
    }
  }
  const report = (list: Played[]): Report => ({
    games: [...new Set(list.map((p) => p.game))]
      .map((game) => row(game, list.filter((p) => p.game === game)))
      .sort((a, b) => (b.players ?? 0) - (a.players ?? 0) || b.tournaments - a.tournaments || a.game.localeCompare(b.game, 'pt-BR')),
    total: row('Total', list)
  })
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  return { months: months.map((month) => ({ month, ...report(mine.filter((p) => monthOf(p) === month)) })), year: report(mine) }
}

/** The year of the first tournament the store kept, or this one. */
export function firstYear(state: AppState, now: number): number {
  return Math.min(new Date(now).getFullYear(), ...played(state).map((p) => new Date(p.at).getFullYear()))
}
