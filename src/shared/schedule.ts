import { applyCommand, championshipInputFromPreset, type EventInput } from './commands'
import { ruleFor } from './format-rules'
import { gameOf } from './game-formats'
import { forecastEnd } from './history'
import { timingFromRule } from './persistence'
import type { AppState, Championship, NewId, Preset, ScheduledEvent } from './model'

export type { EventInput }

const DAY = 24 * 60 * 60_000
/** How far ahead the board looks. */
export const BOARD_DAYS = 30
/** When an event has no preset to estimate from. */
const FALLBACK_LENGTH = 4 * 60 * 60_000

export type BoardStatus = 'scheduled' | 'checkin' | 'running'

export interface BoardEntry {
  /** `<event id>@<date>`: one date of an event. */
  key: string
  event: ScheduledEvent
  startAt: number
  checkinAt: number
  status: BoardStatus
  /** The championship made when check-in opened, if any. */
  championship: Championship | null
}

/** Epoch ms of a local date (YYYY-MM-DD) at a local time (HH:MM). */
export function localTime(date: string, time = '00:00'): number {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y!, m! - 1, d!, hh!, mm!).getTime()
}

/** The local date (YYYY-MM-DD) of an instant. */
export function localDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y!, m! - 1, d! + days, 12).getTime())
}

/** The dates of an event (YYYY-MM-DD) whose start falls between `from` and `to`. */
function datesOf(e: ScheduledEvent, from: number, to: number): string[] {
  if (!e.weekly) {
    const start = localTime(e.date, e.startTime)
    return start >= from && start <= to ? [e.date] : []
  }
  const out: string[] = []
  let date = e.date
  // Jump close to `from` instead of walking week by week from a date long past.
  const weeksBehind = Math.floor((from - localTime(e.date, e.startTime)) / (7 * DAY))
  if (weeksBehind > 1) date = addDays(date, (weeksBehind - 1) * 7)
  for (let i = 0; i < 60; i++, date = addDays(date, 7)) {
    if (e.until && date > e.until) break
    const start = localTime(date, e.startTime)
    if (start > to) break
    if (start >= from) out.push(date)
  }
  return out
}

/** The championship an event makes: its preset, with the official timing of its format. */
export function eventChampionshipInput(preset: Preset, e: ScheduledEvent) {
  const rule = ruleFor(gameOf(preset), e.name)
  return { ...championshipInputFromPreset(preset), name: e.name, ...(rule ? timingFromRule(rule) : {}) }
}

/** How long a tournament of this event usually takes (rounds × round + overtime + break). */
function expectedLength(state: AppState, e: ScheduledEvent): number {
  const p = state.presets.find((x) => x.id === e.presetId)
  if (!p) return FALLBACK_LENGTH
  const c = eventChampionshipInput(p, e)
  return c.totalRounds * (c.durationMs + (c.overtimeEnabled ? c.overtimeDurationMs : 0) + state.settings.roundBreakMs)
}

/**
 * What the board shows now and for the next 30 days, soonest first. Each date of an event is
 * scheduled (check-in later), in check-in, or running (its championship started); it leaves the
 * board when its championship ends or is removed, or when it should be long over.
 */
export function boardEntries(state: AppState, now: number): BoardEntry[] {
  const byId = new Map(state.championships.map((c) => [c.id, c]))
  const entries: BoardEntry[] = []
  for (const event of state.schedule) {
    const length = expectedLength(state, event)
    for (const date of datesOf(event, now - length, now + BOARD_DAYS * DAY)) {
      const key = `${event.id}@${date}`
      const startAt = localTime(date, event.startTime)
      const checkinAt = startAt - event.checkinMinutes * 60_000
      const linked = state.scheduleLinks[key]
      const championship = linked ? (byId.get(linked) ?? null) : null
      let status: BoardStatus | null
      if (championship) {
        // Its championship decides: ended → gone, started → running.
        if (championship.ended) status = null
        else if (championship.startedAt !== null) status = 'running'
        else status = now < startAt + length ? 'checkin' : null
      } else if (now < checkinAt) status = 'scheduled'
      else status = now < startAt + length ? 'checkin' : null
      if (status) entries.push({ key, event, startAt, checkinAt, status, championship })
    }
  }
  return entries.sort((a, b) => a.startAt - b.startAt)
}

/** When a running board entry should end (its championship's forecast). */
export function entryEnd(state: AppState, entry: BoardEntry, now: number): number | null {
  return entry.championship ? (forecastEnd(entry.championship, state, now)?.at ?? null) : null
}

/**
 * Check-in opened: the event's championship appears in the list by itself, configured from its
 * preset, and comes back if it disappears during check-in.
 */
export function openCheckins(state: AppState, now: number, newId: NewId): AppState {
  let next = state
  for (const entry of boardEntries(state, now)) {
    // The calendar rules: a championship of the event that is not there (never made, or gone) is made.
    if (entry.status !== 'checkin' || entry.championship) continue
    const preset = state.presets.find((p) => p.id === entry.event.presetId) ?? state.presets[0]
    if (!preset) continue
    const before = new Set(next.championships.map((c) => c.id))
    next = applyCommand(next, { type: 'championship/create', input: eventChampionshipInput(preset, entry.event) }, now, newId)
    const made = next.championships.find((c) => !before.has(c.id))
    if (made) next = { ...next, scheduleLinks: { ...next.scheduleLinks, [entry.key]: made.id } }
  }
  return next
}

/** A countdown as an airport board says it: 45MIN, 2H 15MIN, 3 DIAS. */
export function countdownLabel(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000))
  if (minutes < 60) return `${minutes}MIN`
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m ? `${h}H ${String(m).padStart(2, '0')}MIN` : `${h}H`
  }
  const days = Math.floor(minutes / (24 * 60))
  return `${days} ${days === 1 ? 'DIA' : 'DIAS'}`
}

/** The next date (YYYY-MM-DD) an event happens from now on, or null when it is over. */
export function nextDate(e: ScheduledEvent, now: number): string | null {
  return datesOf(e, now, now + 400 * DAY)[0] ?? null
}

/**
 * Events that are over leave the calendar: no date ahead and nothing on the board any more (a
 * tournament of today in check-in or running stays until it ends). Their championships stay.
 */
export function pruneSchedule(state: AppState, now: number): AppState {
  if (state.schedule.length === 0) return state
  const onBoard = new Set(boardEntries(state, now).map((e) => e.event.id))
  const over = new Set(state.schedule.filter((e) => !onBoard.has(e.id) && nextDate(e, now) === null).map((e) => e.id))
  if (over.size === 0) return state
  const isOver = (key: string) => over.has(key.slice(0, key.lastIndexOf('@')))
  return {
    ...state,
    schedule: state.schedule.filter((e) => !over.has(e.id)),
    scheduleLinks: Object.fromEntries(Object.entries(state.scheduleLinks).filter(([key]) => !isOver(key)))
  }
}

/** The entry fee as the board shows it: INSCRIÇÃO R$ 30,00, ENTRADA GRATUITA, or nothing. */
export function priceLabel(cents: number | null): string | null {
  if (cents === null) return null
  if (cents === 0) return 'ENTRADA GRATUITA'
  const value = (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `INSCRIÇÃO R$ ${value}`
}

/** What the organizer typed as a fee (30 · 30,50 · R$ 1.250,00), in cents; null when empty or not a number. */
export function parsePrice(text: string): number | null {
  const digits = text.replace(/[^\d,.]/g, '')
  if (!digits) return null
  // Brazilian style: dots group thousands, the comma marks cents (a lone dot is taken as cents too).
  const normal = digits.includes(',') ? digits.replace(/\./g, '').replace(',', '.') : digits
  const value = Number(normal)
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null
}
