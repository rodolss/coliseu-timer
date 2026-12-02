import { applyCommand, CANCELLED_LINK, championshipInputFromPreset, type EventInput } from './commands'
import { effectiveRule, gameOf } from './game-formats'
import { localDate, localTime } from './local-time'
import { timingFromRule } from './persistence'
import type { AppState, Championship, NewId, Preset, ScheduledEvent } from './model'

export type { EventInput }
export { localDate, localTime }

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
  /** A championship made by hand (+ Novo campeonato): no time, no fee on the calendar. */
  manual?: boolean
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y!, m! - 1, d! + days, 12).getTime())
}

/**
 * The same weekday of every month: the event's date is, say, the 1st Saturday, so it is the 1st
 * Saturday of each month. The 5th one of a month stands for the last, so it never skips a month.
 */
function monthlyDates(e: ScheduledEvent, from: number, to: number): string[] {
  const [y, m, d] = e.date.split('-').map(Number)
  const weekday = new Date(y!, m! - 1, d!, 12).getDay()
  const nth = Math.ceil(d! / 7)
  const out: string[] = []
  for (let k = 0; k < 600; k++) {
    const first = new Date(y!, m! - 1 + k, 1, 12)
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    let day = 1 + ((weekday - first.getDay() + 7) % 7) + (nth - 1) * 7
    if (nth >= 5 || day > daysInMonth) day = day - 7 * Math.ceil(Math.max(0, day - daysInMonth) / 7)
    const date = localDate(new Date(first.getFullYear(), first.getMonth(), day, 12).getTime())
    if (e.until && date > e.until) break
    const start = localTime(date, e.startTime)
    if (start > to) break
    if (start >= from) out.push(date)
  }
  return out
}

/** The dates of an event (YYYY-MM-DD) whose start falls between `from` and `to`. */
function datesOf(e: ScheduledEvent, from: number, to: number): string[] {
  if (!e.weekly) {
    const start = localTime(e.date, e.startTime)
    return start >= from && start <= to ? [e.date] : []
  }
  if (e.repeat === 'monthly') return monthlyDates(e, from, to)
  const step = e.repeat === 'biweekly' ? 14 : 7
  const out: string[] = []
  let date = e.date
  // Jump close to `from` instead of walking week by week from a date long past.
  const stepsBehind = Math.floor((from - localTime(e.date, e.startTime)) / (step * DAY))
  if (stepsBehind > 1) date = addDays(date, (stepsBehind - 1) * step)
  for (let i = 0; i < 60; i++, date = addDays(date, step)) {
    if (e.until && date > e.until) break
    const start = localTime(date, e.startTime)
    if (start > to) break
    if (start >= from) out.push(date)
  }
  return out
}

/** The championship an event makes: its preset, with the official timing of its format. */
export function eventChampionshipInput(preset: Preset, e: ScheduledEvent, store: Pick<AppState, 'formatRules'> = { formatRules: {} }) {
  const rule = effectiveRule(store, gameOf(preset), e.name)
  return { ...championshipInputFromPreset(preset), name: e.name, ...(rule ? timingFromRule(rule) : {}) }
}

/** How long a tournament of this event usually takes (rounds × round + overtime + break). */
function expectedLength(state: AppState, e: ScheduledEvent): number {
  const p = state.presets.find((x) => x.id === e.presetId)
  if (!p) return FALLBACK_LENGTH
  const c = eventChampionshipInput(p, e, state)
  return c.totalRounds * (c.durationMs + (c.overtimeEnabled ? c.overtimeDurationMs : 0) + state.settings.roundBreakMs)
}

/**
 * What the board shows now and for the next 30 days (a featured tournament: however far ahead), soonest first. Each date of an event is
 * scheduled (check-in later), in check-in, or running (its championship started); it leaves the
 * board when its championship ends or is removed, or when it should be long over.
 */
export function boardEntries(state: AppState, now: number): BoardEntry[] {
  const byId = new Map(state.championships.map((c) => [c.id, c]))
  const entries: BoardEntry[] = []
  for (const event of state.schedule) {
    const length = expectedLength(state, event)
    // A featured tournament (a single date) is announced from the moment it is on the calendar.
    const until = event.featured ? Infinity : now + BOARD_DAYS * DAY
    for (const date of datesOf(event, now - length, until)) {
      const key = `${event.id}@${date}`
      const startAt = localTime(date, event.startTime)
      const checkinAt = startAt - event.checkinMinutes * 60_000
      const linked = state.scheduleLinks[key]
      // The organizer removed that day's championship: the day is cancelled.
      if (linked === CANCELLED_LINK) continue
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
    next = applyCommand(next, { type: 'championship/create', input: eventChampionshipInput(preset, entry.event, next) }, now, newId)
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

/** The entry fee as the board shows it: INSCRIÇÃO R$ 30,00, or ENTRADA GRATUITA (0 or left empty). */
export function priceLabel(cents: number | null): string {
  if (!cents) return 'ENTRADA GRATUITA'
  const value = (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `INSCRIÇÃO R$ ${value}`
}

/** The dates (YYYY-MM-DD) of an event that start between `from` and `to` (a month on the calendar). */
export function eventDates(e: ScheduledEvent, from: number, to: number): string[] {
  return datesOf(e, from, to)
}

/** The check-in link of a tournament whose check-in is open, or null. */
export function checkinLink(state: AppState, entry: BoardEntry): string | null {
  if (entry.status !== 'checkin') return null
  // This tournament's own link first (each week its own), then the event's, then the store's.
  return entry.championship?.checkinUrl || entry.event.checkinUrl || state.settings.checkinUrl || null
}

/** The check-in link to show with a championship made by the calendar, until it starts. */
export function checkinLinkFor(state: AppState, championshipId: string, now: number): string | null {
  const entry = todayBoard(state, now).find((e) => e.championship?.id === championshipId)
  return entry && entry.championship?.startedAt === null ? checkinLink(state, entry) : null
}

/**
 * Today's board: the calendar's tournaments plus the championships made by hand (+ Novo
 * campeonato), which are in check-in until they start, then running, and leave when they end.
 */
export function todayBoard(state: AppState, now: number): BoardEntry[] {
  const calendar = boardEntries(state, now)
  const fromCalendar = new Set(Object.values(state.scheduleLinks))
  const today = localDate(now)
  const manual: BoardEntry[] = state.championships
    .filter((c) => !c.ended && !fromCalendar.has(c.id))
    .map((c) => ({
      key: `manual@${c.id}`,
      event: {
        id: c.id,
        presetId: c.presetId,
        name: c.name,
        date: today,
        startTime: '',
        checkinMinutes: 0,
        note: '',
        priceCents: null,
        weekly: false,
        until: null
      },
      startAt: c.startedAt ?? now,
      checkinAt: now,
      status: c.startedAt === null ? ('checkin' as const) : ('running' as const),
      championship: c,
      manual: true
    }))
  return [...calendar, ...manual].sort((a, b) => a.startAt - b.startAt)
}
