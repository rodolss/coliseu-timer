import type { Championship } from './model'

/** Players at a table: a match is one player against another. */
export const SEATS_PER_TABLE = 2
/** How many players the store seats at once, when the organizer has not said (the Coliseu: 108). */
export const DEFAULT_CAPACITY = 108
/** How long the TV shows which tables a tournament uses, once they are told. */
export const TABLES_ON_TV_MS = 5 * 60_000

/**
 * The store's long tables seat 6 players on each side, facing each other: 6 tournament tables
 * (matches) each, numbered from the bottom up, the long tables going from left to right.
 */
export const TABLES_PER_LONG_TABLE = 6

/** The tournament tables on each long table, left to right, each list from the bottom up. */
export function storeLayout(tables: number): number[][] {
  return Array.from({ length: Math.ceil(Math.max(0, tables) / TABLES_PER_LONG_TABLE) }, (_, i) => {
    const first = i * TABLES_PER_LONG_TABLE + 1
    return Array.from({ length: Math.min(TABLES_PER_LONG_TABLE, tables - first + 1) }, (_, j) => first + j)
  })
}

/** Tables from `first` to `last`, both included. */
export interface TableRange {
  first: number
  last: number
}

/** What the tables need to know about a tournament. */
export type TableHolder = Pick<Championship, 'id' | 'name' | 'color' | 'ended' | 'players' | 'firstTable' | 'tablesUntil'>

/** A range of tables another tournament is using. */
export interface BusyTables extends TableRange {
  id: string
  name: string
  color: string
}

/** Tables for this many players: two to a table, and an odd player still gets a seat. */
export function tablesFor(players: number): number {
  return Math.ceil(players / SEATS_PER_TABLE)
}

/** The store's tables, for how many players it seats at once. */
export function storeTables(capacity: number): number {
  return Math.floor(capacity / SEATS_PER_TABLE)
}

/** The tables a tournament uses, or null until both its players and its first table are told. */
export function tableRange(players: number | null, firstTable: number | null): TableRange | null {
  if (players === null || firstTable === null) return null
  return { first: firstTable, last: firstTable + tablesFor(players) - 1 }
}

/** "Mesas 1 a 8", or "Mesa 5" for a single table. */
export function tablesLabel(range: TableRange): string {
  return range.first === range.last ? `Mesa ${range.first}` : `Mesas ${range.first} a ${range.last}`
}

/** Where a tournament is, in words: its tables, or from which one on while its players are not told. */
export function tablesPlace(players: number | null, firstTable: number | null): string | null {
  const range = tableRange(players, firstTable)
  if (range) return tablesLabel(range)
  return firstTable === null ? null : `A partir da mesa ${firstTable}`
}

const wholeFrom = (value: unknown, least: number): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const n = Math.floor(value)
  return n >= least && n <= 9999 ? n : null
}

/** A first table as saved or typed: a whole number from 1, or null (not told). */
export function validFirstTable(value: unknown): number | null {
  return wholeFrom(value, 1)
}

/** A store capacity (players at once) as saved or typed: a whole number from 2, or null. */
export function validCapacity(value: unknown): number | null {
  return wholeFrom(value, SEATS_PER_TABLE)
}

/** The tables the other tournaments that are not over are using. */
export function busyTables(championships: readonly TableHolder[], exceptId: string): BusyTables[] {
  return championships.flatMap((c) => {
    const range = c.id === exceptId || c.ended ? null : tableRange(c.players, c.firstTable)
    return range ? [{ id: c.id, name: c.name, color: c.color, ...range }] : []
  })
}

/** The tournaments whose tables a range runs into. */
export function overlaps<T extends TableRange>(range: TableRange, busy: readonly T[]): T[] {
  return busy.filter((b) => b.first <= range.last && range.first <= b.last)
}

/**
 * The first table to suggest: the lowest one whose range runs into no other tournament and fits in
 * the store. When none does, the one right after the tables in use (the check then says it is too far).
 */
export function suggestFirstTable(players: number, capacity: number, busy: readonly TableRange[]): number {
  const need = tablesFor(players)
  const starts = [1, ...busy.map((b) => b.last + 1)].sort((a, b) => a - b)
  const free = starts.filter((first) => overlaps({ first, last: first + need - 1 }, busy).length === 0)
  return free.find((first) => first + need - 1 <= storeTables(capacity)) ?? free[free.length - 1] ?? 1
}

/** Whether a table is in one of these ranges. */
const inAny = (n: number, ranges: readonly TableRange[]): boolean => ranges.some((r) => n >= r.first && n <= r.last)

/** How many of the store's tables are in use (a table two tournaments share counts once). */
export function tablesInUse(total: number, busy: readonly TableRange[]): number {
  let used = 0
  for (let n = 1; n <= total; n++) if (inAny(n, busy)) used++
  return used
}

/** The runs of free tables in the store, in order (where the next tournament fits). */
export function freeRuns(total: number, busy: readonly TableRange[]): TableRange[] {
  const runs: TableRange[] = []
  for (let n = 1; n <= total; n++) {
    if (inAny(n, busy)) continue
    const last = runs[runs.length - 1]
    if (last && last.last === n - 1) last.last = n
    else runs.push({ first: n, last: n })
  }
  return runs
}

/** The tables the TV shows for a while after they are told, or null. */
export function tablesOnTv(c: TableHolder, now: number): TableRange | null {
  if (c.ended || c.tablesUntil === null || now >= c.tablesUntil) return null
  return tableRange(c.players, c.firstTable)
}
