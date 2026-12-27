import type { AppState, Championship, Roster } from './model'
import { localDate } from './local-time'

/** Someone to put on a list: a name and, from a game's file, their ID there. */
export interface Person {
  name: string
  alias?: string
}

const HEADERS = new Set(['nome', 'name', 'player', 'jogador', 'participante', 'participantes', 'players'])

const tidy = (s: string): string => s.replace(/\s+/g, ' ').trim()
/** The same person however a site writes the name. */
export const nameKey = (s: string): string => tidy(s).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Names from text copied off a game's site: one per line, its first column that has letters. */
export function parseNames(text: string): string[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const cell = line.split(/\t|;|\|/).map((c) => tidy(c.replace(/^\s*\d+\s*(?:[.)º°-]\s*|\s+)/, ''))).find((c) => /\p{L}/u.test(c))
    return cell && !HEADERS.has(nameKey(cell)) ? [cell] : []
  })
}

const unescape = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

/** The players of a Pokémon TOM file (.tdf or players.xml). */
export function parseTom(xml: string): Person[] {
  return [...xml.matchAll(/<player\b([^>]*)>([\s\S]*?)<\/player>/g)].flatMap(([, attributes, body]) => {
    const tag = (name: string) => tidy(unescape(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(body!)?.[1] ?? ''))
    const name = tidy(`${tag('firstname')} ${tag('lastname')}`)
    const alias = /userid="([^"]+)"/.exec(attributes!)?.[1]
    return name ? [alias ? { name, alias } : { name }] : []
  })
}

/** Before its first start a tournament goes through its registrations: open, then closed. Null once started or ended. */
export function registrationStage(c: Championship): 'open' | 'closed' | null {
  if (c.startedAt !== null || c.ended || c.timer.status !== 'ready') return null
  return c.registrationClosedAt === null ? 'open' : 'closed'
}

/** A list is collected from once its tournament is over: ended, gone from the panel, or from another day. */
export function isDue(state: AppState, roster: Roster, now: number): boolean {
  const c = state.championships.find((x) => x.id === roster.id)
  return !c || c.ended || localDate(roster.createdAt) < localDate(now)
}

export interface Debt {
  rosterId: string
  tournament: string
  date: number
  /** Reais; null when the tournament had no price told. */
  fee: number | null
}

/** What a player still owes, leaving out one tournament (the one being registered). */
export function debtsOf(state: AppState, playerId: string, now: number, except = ''): Debt[] {
  return state.rosters
    .filter((r) => r.id !== except && r.fee !== 0 && isDue(state, r, now) && r.entries.some((e) => e.playerId === playerId && e.paidAt === null))
    .map((r) => ({ rosterId: r.id, tournament: r.name, date: r.createdAt, fee: r.fee }))
}

export function pendencies(state: AppState, now: number): { playerId: string; name: string; total: number; items: Debt[] }[] {
  return state.players
    .map((p) => {
      const items = debtsOf(state, p.id, now)
      return { playerId: p.id, name: p.name, items, total: items.reduce((sum, d) => sum + (d.fee ?? 0), 0) }
    })
    .filter((p) => p.items.length > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'pt-BR'))
}

export interface GameRow {
  game: string
  tournaments: number
  players: number
  average: number
  /** Paid registrations, in reais. */
  income: number
}

const paidIncome = (r: Roster): number => (r.fee ?? 0) * r.entries.filter((e) => e.paidAt !== null).length

/** A month (YYYY-MM) by game, the biggest income first. */
export function monthReport(state: AppState, month: string): { games: GameRow[]; total: GameRow } {
  const rosters = state.rosters.filter((r) => r.entries.length > 0 && localDate(r.createdAt).startsWith(month))
  const row = (game: string, list: Roster[]): GameRow => {
    const players = list.reduce((sum, r) => sum + r.entries.length, 0)
    return { game, tournaments: list.length, players, average: list.length ? Math.round(players / list.length) : 0, income: list.reduce((sum, r) => sum + paidIncome(r), 0) }
  }
  const games = [...new Set(rosters.map((r) => r.game))].map((game) => row(game, rosters.filter((r) => r.game === game)))
  return { games: games.sort((a, b) => b.income - a.income || b.players - a.players), total: row('Total', rosters) }
}

const AWAY_MS = 30 * 86_400_000

export function playerStats(state: AppState, now: number): { id: string; name: string; phone: string; aliases: string[]; visits: number; spent: number; last: number | null; away: boolean }[] {
  return state.players
    .map((p) => {
      const mine = state.rosters.filter((r) => r.entries.some((e) => e.playerId === p.id))
      const last = mine.length ? Math.max(...mine.map((r) => r.createdAt)) : null
      const spent = mine.reduce((sum, r) => sum + (r.entries.find((e) => e.playerId === p.id)!.paidAt !== null ? (r.fee ?? 0) : 0), 0)
      return { id: p.id, name: p.name, phone: p.phone, aliases: p.aliases, visits: mine.length, spent, last, away: last !== null && now - last > AWAY_MS }
    })
    .sort((a, b) => b.visits - a.visits || b.spent - a.spent || a.name.localeCompare(b.name, 'pt-BR'))
}
