import type { AppState, Championship, Player, Roster } from './model'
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

/** How many more people a tournament's list takes: the store's seats, less who is on it. */
export function rosterRoom(state: AppState, id: string): number {
  return Math.max(0, state.settings.storeCapacity - (state.rosters.find((r) => r.id === id)?.entries.length ?? 0))
}

/** Who still fits on a tournament's list, in order; whoever is already on it takes no new seat. */
export function fitRoster(state: AppState, id: string, people: Person[]): { fits: Person[]; leftOut: Person[] } {
  const keysOf = (p: { name: string; aliases: string[] }): string[] => [p.name, ...p.aliases].map(nameKey)
  const listed = new Set(state.rosters.find((r) => r.id === id)?.entries.map((e) => e.playerId))
  const taken = new Set(state.players.filter((p) => listed.has(p.id)).flatMap(keysOf))
  let room = rosterRoom(state, id)
  const fits: Person[] = []
  const leftOut: Person[] = []
  for (const person of people) {
    const keys = [person.name, person.alias ?? ''].map(nameKey).filter(Boolean)
    if (!keys.some((k) => taken.has(k))) {
      if (room === 0) {
        leftOut.push(person)
        continue
      }
      room -= 1
      const known = state.players.find((p) => keysOf(p).some((k) => keys.includes(k)))
      for (const k of [...keys, ...(known ? keysOf(known) : [])]) taken.add(k)
    }
    fits.push(person)
  }
  return { fits, leftOut }
}

/** Before its first start a tournament goes through its registrations: open, then closed. Null once started or ended. */
export function registrationStage(c: Championship): 'open' | 'closed' | null {
  if (c.startedAt !== null || c.ended || c.timer.status !== 'ready') return null
  return c.registrationClosedAt === null ? 'open' : 'closed'
}

/** A list is collected from once its tournament is over: ended, gone from the panel, or from another day. */
export function isDue(state: AppState, roster: Roster, now: number): boolean {
  if (roster.cancelledAt) return false
  const c = state.championships.find((x) => x.id === roster.id)
  return !c || c.ended || localDate(roster.createdAt) < localDate(now)
}

export interface Debt {
  rosterId: string
  game: string
  tournament: string
  date: number
  /** Reais; null when the tournament had no price told. */
  fee: number | null
}

/** What a player still owes, leaving out one tournament (the one being registered). */
export function debtsOf(state: AppState, playerId: string, now: number, except = ''): Debt[] {
  return state.rosters
    .filter((r) => r.id !== except && r.fee !== 0 && isDue(state, r, now) && r.entries.some((e) => e.playerId === playerId && e.paidAt === null))
    .map((r) => ({ rosterId: r.id, game: r.game, tournament: r.name, date: r.createdAt, fee: r.fee }))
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

/** Who paid for a tournament that was called off, until the money is given back. */
export function refunds(state: AppState): (Debt & { playerId: string; name: string })[] {
  return state.rosters
    .filter((r) => r.cancelledAt && r.fee !== 0)
    .flatMap((r) =>
      r.entries.flatMap((e) => {
        const player = state.players.find((p) => p.id === e.playerId)
        return player && e.paidAt !== null ? [{ playerId: player.id, name: player.name, rosterId: r.id, game: r.game, tournament: r.name, date: r.createdAt, fee: r.fee }] : []
      })
    )
}

export interface Balance {
  playerId: string
  name: string
  /** What they owe the store, and in how many registrations. */
  owes: { total: number; count: number }
  /** What the store gives back to them. */
  gets: { total: number; count: number }
}

/** Everyone with something to settle, the biggest debt first. */
export function balances(state: AppState, now: number): Balance[] {
  const none = { total: 0, count: 0 }
  const byPlayer = new Map<string, Balance>(pendencies(state, now).map((p) => [p.playerId, { playerId: p.playerId, name: p.name, owes: { total: p.total, count: p.items.length }, gets: none }]))
  for (const r of refunds(state)) {
    const b = byPlayer.get(r.playerId) ?? { playerId: r.playerId, name: r.name, owes: none, gets: none }
    byPlayer.set(r.playerId, { ...b, gets: { total: b.gets.total + (r.fee ?? 0), count: b.gets.count + 1 } })
  }
  return [...byPlayer.values()].sort((a, b) => b.owes.total - a.owes.total || b.gets.total - a.gets.total || a.name.localeCompare(b.name, 'pt-BR'))
}

export interface Registration extends Debt {
  paidAt: number | null
  /** How many were on that tournament's list. */
  players: number
  /** open: a tournament not over yet; free: no price, nothing to pay. */
  status: 'paid' | 'due' | 'open' | 'free' | 'cancelled'
}

export interface PlayerHistory {
  player: Player
  /** Newest first. */
  items: Registration[]
  due: number
  paid: number
  /** Registrations, without the tournaments called off. */
  visits: number
  payments: number
  /** Payments made by the end of the tournament's day. */
  onTime: number
  first: number | null
  last: number | null
  /** What they play, the most played first. */
  games: { game: string; count: number; spent: number }[]
}

/** Every registration of a player, and what they add up to. */
export function playerHistory(state: AppState, id: string, now: number): PlayerHistory | null {
  const player = state.players.find((p) => p.id === id)
  if (!player) return null
  const items = state.rosters
    .flatMap((r): Registration[] => {
      const entry = r.entries.find((e) => e.playerId === id)
      if (!entry) return []
      const status = r.cancelledAt ? 'cancelled' : r.fee === 0 ? 'free' : entry.paidAt !== null ? 'paid' : isDue(state, r, now) ? 'due' : 'open'
      return [{ rosterId: r.id, game: r.game, tournament: r.name, date: r.createdAt, fee: r.fee, paidAt: entry.paidAt, players: r.entries.length, status }]
    })
    .sort((a, b) => b.date - a.date)
  const played = items.filter((i) => i.status !== 'cancelled')
  const paid = played.filter((i) => i.status === 'paid')
  const sum = (list: Registration[]) => list.reduce((total, i) => total + (i.fee ?? 0), 0)
  const games = [...new Set(played.map((i) => i.game))].map((game) => ({ game, count: played.filter((i) => i.game === game).length, spent: sum(paid.filter((i) => i.game === game)) }))
  return {
    player,
    items,
    due: sum(items.filter((i) => i.status === 'due')),
    paid: sum(paid),
    visits: played.length,
    payments: paid.length,
    onTime: paid.filter((i) => localDate(i.paidAt!) <= localDate(i.date)).length,
    first: played.at(-1)?.date ?? null,
    last: played[0]?.date ?? null,
    games: games.sort((a, b) => b.count - a.count || b.spent - a.spent)
  }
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
  const rosters = state.rosters.filter((r) => !r.cancelledAt && r.entries.length > 0 && localDate(r.createdAt).startsWith(month))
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
      const mine = state.rosters.filter((r) => !r.cancelledAt && r.entries.some((e) => e.playerId === p.id))
      const last = mine.length ? Math.max(...mine.map((r) => r.createdAt)) : null
      const spent = mine.reduce((sum, r) => sum + (r.entries.find((e) => e.playerId === p.id)!.paidAt !== null ? (r.fee ?? 0) : 0), 0)
      return { id: p.id, name: p.name, phone: p.phone, aliases: p.aliases, visits: mine.length, spent, last, away: last !== null && now - last > AWAY_MS }
    })
    .sort((a, b) => b.visits - a.visits || b.spent - a.spent || a.name.localeCompare(b.name, 'pt-BR'))
}
