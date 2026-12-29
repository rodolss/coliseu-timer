import type { Roster } from './model'
import type { SoundRef } from './model'
import { type DrawKind, drawOnTv, drawPool, finishDraw, isFighting, newDraw, validDrawKind } from './draw'
import { sanitizeRule, type FormatRule } from './format-rules'
import { gameOf, hasFormat } from './game-formats'
import { isTvLayout, resizeSlots } from './layout'
import type { AppState, Championship, DisplayRef, NewId, Preset, ScheduledEvent, Settings, TimerConfig, Tv, TvLayout } from './model'
import { DEFAULT_COLOR, isHexColor } from './palette'
import { inReais, NO_PRIZE, sanitizePrize } from './prize'
import { validPlayers } from './swiss'
import { TABLES_ON_TV_MS, tableRange, validFirstTable } from './tables'
import {
  acknowledgeTimer,
  addTime,
  createTimer,
  pauseTimer,
  resetTimer,
  startTimer,
  tickTimer,
  toggleTimer
} from './timer'
import { localTime } from './local-time'
import { GAME_LOGOS } from './game-logos'
import { fitRoster, nameKey, registrationStage, type Person } from './roster'
import { putShare, shareKey, type Share, type ShareMode } from './share'
import { tickState } from './tick'

/** How long a print stays on the TV before the full timer comes back. */
export const SNAPSHOT_MS = 7 * 60_000

export type ChampionshipInput = TimerConfig & {
  presetId: string | null
  name: string
  color: string
  image: string | null
  round: number
  /** How many players checked in (only when editing a championship; a new one starts without). */
  players?: number | null
  /** Its first table (only when editing a championship; a new one starts without). */
  firstTable?: number | null
}

export type PresetInput = Omit<Preset, 'id'>

/** What 'Configurações' can change on every TV at once. */
export type AllTvsPatch = Partial<Pick<Tv, 'message' | 'alarmOnTv' | 'audioDeviceId' | 'rotation' | 'released' | 'slideshow' | 'showToday' | 'showUpcoming' | 'showFeatured'>>

export type TvPatch = Partial<Pick<Tv, 'name' | 'display' | 'message' | 'alarmOnTv' | 'audioDeviceId' | 'released' | 'rotation' | 'slideshow' | 'showToday' | 'showUpcoming' | 'showFeatured'>>

export type ShareTarget = { championship: string } | { tvs: string[] }
export type ShareContent = { kind: 'live'; source: string; name: string } | { kind: 'print'; file: string } | { kind: 'prize' } | { kind: 'roster' }

export type Command =
  /** Puts people on a tournament's list, creating the players not known yet. */
  | { type: 'roster/add'; id: string; people: Person[] }
  | { type: 'roster/remove'; id: string; playerId: string }
  | { type: 'roster/pay'; id: string; playerId: string; paid: boolean }
  /** Whether the player already signed up in the tournament's official app. */
  | { type: 'roster/signup'; id: string; playerId: string; signedUp: boolean }
  | { type: 'roster/fee'; id: string; fee: number | null }
  /** Closes the registrations, so the tournament can start; or opens them again before it does. */
  | { type: 'roster/close'; id: string }
  | { type: 'roster/reopen'; id: string }
  | { type: 'player/update'; id: string; name: string; phone: string; aliases: string }
  /** The alarm (repeats, sound, volume) of every model and open tournament. */
  | { type: 'alarms/set'; timeUp?: number; final?: number; sound?: SoundRef; volume?: number }
  | { type: 'championship/create'; input: ChampionshipInput }
  | { type: 'championship/update'; id: string; patch: Partial<ChampionshipInput> }
  | { type: 'championship/remove'; id: string }
  /** Called off before it started: it goes away like a removed one, and nobody on its list owes it. */
  | { type: 'championship/cancel'; id: string }
  | { type: 'championship/nextRound'; id: string }
  /** Content besides the timers, on a championship's slot or on whole screens. */
  | { type: 'share/put'; target: ShareTarget; content: ShareContent; mode: ShareMode }
  | { type: 'share/remove'; target: ShareTarget; key: string }
  /** Shows again, for a few minutes, which tables the tournament uses. */
  | { type: 'championship/showTables'; id: string }
  /**
   * Draws one of the players (picked by whoever asks), told after `lengthMs`; tells it right away; takes
   * it off the TVs (before the winner is told, it never happened); or puts everyone back in.
   */
  | { type: 'draw/start'; id: string; winner: string; lengthMs: number; kind?: DrawKind }
  | { type: 'draw/finish'; id: string }
  | { type: 'draw/stop'; id: string }
  | { type: 'draw/reset'; id: string }
  | { type: 'championship/end'; id: string }
  | { type: 'history/remove'; id: string }
  | { type: 'championship/setCheckinUrl'; id: string; url: string }
  | { type: 'schedule/add'; event: EventInput }
  | { type: 'schedule/update'; id: string; patch: Partial<EventInput> }
  | { type: 'schedule/remove'; id: string }
  | { type: 'timer/toggle'; id: string }
  | { type: 'timer/add'; id: string; ms: number }
  | { type: 'timer/reset'; id: string }
  | { type: 'timer/acknowledge'; id: string }
  | { type: 'all/pause' }
  | { type: 'all/resume' }
  | { type: 'preset/create'; input: PresetInput }
  | { type: 'preset/update'; id: string; patch: Partial<PresetInput> }
  | { type: 'preset/remove'; id: string }
  | { type: 'tv/create'; name: string; display: DisplayRef | null }
  | { type: 'tv/update'; id: string; patch: TvPatch }
  | { type: 'tv/remove'; id: string }
  | { type: 'tvs/updateAll'; patch: AllTvsPatch }
  | { type: 'tv/move'; id: string; toIndex: number }
  | { type: 'tv/setLayout'; id: string; layout: TvLayout }
  | { type: 'tv/assignSlot'; tvId: string; slot: number; championshipId: string | null }
  | { type: 'tv/addChampionship'; tvId: string; championshipId: string }
  | { type: 'tv/removeChampionship'; tvId: string; championshipId: string }
  | { type: 'settings/update'; patch: Partial<Settings> }
  | { type: 'format/add'; game: string; name: string }
  | { type: 'format/remove'; game: string; name: string }
  /** The store's times for a format (an official one it changed, or one it created). */
  | { type: 'format/setRule'; game: string; name: string; rule: FormatRule }
  /** Back to the official times of a format. */
  | { type: 'format/resetRule'; game: string; name: string }

export function championshipInputFromPreset(p: Preset): ChampionshipInput {
  return {
    presetId: p.id,
    name: p.name,
    color: p.color,
    image: p.image,
    round: 1,
    durationMs: p.durationMs,
    overtimeEnabled: p.overtimeEnabled,
    overtimeDurationMs: p.overtimeDurationMs,
    totalRounds: p.totalRounds,
    endMessage: p.endMessage,
    finalMessage: p.finalMessage,
    alarmPlaysTimeUp: p.alarmPlaysTimeUp,
    alarmPlaysFinal: p.alarmPlaysFinal,
    sound: p.sound,
    volume: p.volume,
    prize: p.prize
  }
}

const clampPlays = (n: number): number => Math.min(10, Math.max(0, Math.floor(n) || 0))

/** Normalizes the shared timer settings; null when the duration is unusable. */
function sanitizeConfig<T extends TimerConfig & { color: string }>(value: T): T | null {
  if (!Number.isFinite(value.durationMs) || value.durationMs <= 0) return null
  return {
    ...value,
    durationMs: Math.floor(value.durationMs),
    overtimeDurationMs: Math.max(0, Math.floor(value.overtimeDurationMs)),
    totalRounds: Math.max(1, Math.floor(value.totalRounds) || 1),
    volume: Math.min(1, Math.max(0, value.volume)),
    alarmPlaysTimeUp: clampPlays(value.alarmPlaysTimeUp),
    alarmPlaysFinal: clampPlays(value.alarmPlaysFinal),
    prize: sanitizePrize(value.prize) ?? NO_PRIZE,
    color: isHexColor(value.color) ? value.color : DEFAULT_COLOR
  }
}

function replaceById<T extends { id: string }>(list: T[], id: string, fn: (item: T) => T | null): T[] | null {
  const index = list.findIndex((item) => item.id === id)
  if (index < 0) return null
  const updated = fn(list[index]!)
  if (updated === null || updated === list[index]) return null
  const copy = list.slice()
  copy[index] = updated
  return copy
}

function mapChampionship(state: AppState, id: string, fn: (c: Championship) => Championship | null): AppState {
  const championships = replaceById(state.championships, id, fn)
  return championships ? { ...state, championships } : state
}

function mapTv(state: AppState, id: string, fn: (t: Tv) => Tv | null): AppState {
  const tvs = replaceById(state.tvs, id, fn)
  return tvs ? { ...state, tvs } : state
}

/** fn over the TVs with these ids; the same state when it changes none of them. */
function mapTvs(state: AppState, ids: string[], fn: (t: Tv) => Tv): AppState {
  const tvs = state.tvs.map((tv) => (ids.includes(tv.id) ? fn(tv) : tv))
  return tvs.some((tv, i) => tv !== state.tvs[i]) ? { ...state, tvs } : state
}

function mapRoster(state: AppState, id: string, fn: (r: Roster) => Roster): AppState {
  return { ...state, rosters: state.rosters.map((r) => (r.id === id ? fn(r) : r)) }
}

/** The list says how many play: prizes and rounds follow it. */
function syncPlayers(state: AppState, id: string): AppState {
  const count = state.rosters.find((r) => r.id === id)?.entries.length ?? 0
  return { ...state, championships: state.championships.map((c) => (c.id === id ? { ...c, players: count || null } : c)) }
}

/** The registration price to start from: the calendar's, or else the model's entry when it is money. */
export function rosterFee(state: AppState, c: Championship): number | null {
  const key = Object.keys(state.scheduleLinks).find((k) => state.scheduleLinks[k] === c.id)
  const event = key ? state.schedule.find((e) => key.startsWith(`${e.id}@`)) : undefined
  if (event && event.priceCents !== null) return event.priceCents / 100
  return inReais(c.prize) && c.prize.entry > 0 ? c.prize.entry : null
}

/** The list of a tournament that has none yet, still empty. */
function emptyRoster(state: AppState, c: Championship, now: number): Roster {
  return { id: c.id, name: c.name, game: GAME_LOGOS.find((g) => g.id === gameOf(c))?.label ?? c.name, createdAt: now, fee: rosterFee(state, c), entries: [] }
}

/** The fee may be told before anyone is on the list. */
function setRosterFee(state: AppState, id: string, raw: number | null, now: number): AppState {
  const fee = raw === null || !Number.isFinite(raw) ? null : Math.max(0, raw)
  const c = state.championships.find((x) => x.id === id)
  if (c && !state.rosters.some((r) => r.id === id)) return { ...state, rosters: [...state.rosters, { ...emptyRoster(state, c, now), fee }] }
  return mapRoster(state, id, (r) => ({ ...r, fee }))
}

function addToRoster(state: AppState, id: string, people: Person[], now: number, newId: NewId): AppState {
  const c = state.championships.find((x) => x.id === id)
  const existing = state.rosters.find((r) => r.id === id)
  if (!c && !existing) return state
  const roster: Roster = existing ?? emptyRoster(state, c!, now)
  const players = [...state.players]
  const entries = [...roster.entries]
  // Never more people than the store seats.
  for (const person of fitRoster(state, id, people.filter((p) => p.name.trim())).fits) {
    const name = person.name.replace(/\s+/g, ' ').trim()
    if (!name) continue
    const keys = [name, person.alias ?? ''].filter(Boolean).map(nameKey)
    let player = players.find((p) => [p.name, ...p.aliases].some((known) => keys.includes(nameKey(known))))
    if (!player) {
      player = { id: newId(), name, phone: '', aliases: person.alias ? [person.alias] : [] }
      players.push(player)
    }
    if (!entries.some((e) => e.playerId === player.id)) entries.push({ playerId: player.id, paidAt: null })
  }
  if (entries.length === roster.entries.length) return state
  const next = { ...roster, entries }
  return syncPlayers({ ...state, players, rosters: existing ? state.rosters.map((r) => (r.id === id ? next : r)) : [...state.rosters, next] }, id)
}

function updateChampionship(c: Championship, patch: Partial<ChampionshipInput>, now: number): Championship | null {
  const merged = sanitizeConfig({ ...c, ...patch })
  if (!merged) return null
  const round = Math.max(1, Math.floor(merged.round) || 1)
  let timer = { ...c.timer, overtimeEnabled: merged.overtimeEnabled, overtimeDurationMs: merged.overtimeDurationMs }
  if (timer.status === 'ready' && merged.durationMs !== c.durationMs) timer = resetTimer(timer, merged.durationMs)
  const players = validPlayers(merged.players)
  const firstTable = validFirstTable(merged.firstTable)
  // Tables told or changed: the TV shows them for a few minutes.
  const range = tableRange(players, firstTable)
  // While the registrations are open the players come and go: the TVs show the tables at the start.
  const moved = range !== null && registrationStage(c) !== 'open' && (players !== c.players || firstTable !== c.firstTable)
  return { ...merged, round, players, firstTable, tablesUntil: moved ? now + TABLES_ON_TV_MS : c.tablesUntil, timer: tickTimer(timer, now) }
}

/**
 * Applies one operator command. Timers are first brought up to `now`, so a command
 * never acts on a timer that has already expired but not yet been ticked.
 * Invalid commands return the (ticked) state unchanged.
 */
/**
 * A TV keeps one slot per championship it shows (gaps closed), at least one slot and at most four;
 * its layout follows. The TV picture arranges itself for how many there are.
 */
function withSlots(tv: Tv, slots: (string | null)[]): Tv {
  const filled = slots.filter((id): id is string => id !== null).slice(0, 4)
  const layout = Math.max(1, filled.length) as TvLayout
  return { ...tv, layout, slots: resizeSlots(filled, layout) }
}

export function applyCommand(state: AppState, cmd: Command, now: number, newId: NewId): AppState {
  return markStarts(reduce(tickState(state, now), cmd, now, newId), now)
}

/** The time runs: the list of players leaves the TV, so that everyone sees the timer. Other content stays. */
const timerInSight = (c: Championship): Championship =>
  c.timer.status === 'running' && c.shares.some((s) => s.kind === 'roster') ? { ...c, shares: c.shares.filter((s) => s.kind !== 'roster') } : c

/** The first time a championship's timer runs is when its tournament started. */
function markStarts(state: AppState, now: number): AppState {
  if (!state.championships.some((c) => c.startedAt === null && c.timer.status === 'running')) return state
  return {
    ...state,
    championships: state.championships.map((c) => (c.startedAt === null && c.timer.status === 'running' ? { ...c, startedAt: now } : c))
  }
}

function reduce(state: AppState, cmd: Command, now: number, newId: NewId): AppState {
  switch (cmd.type) {
    case 'championship/create': {
      const input = sanitizeConfig(cmd.input)
      if (!input) return state
      const championship: Championship = {
        ...input,
        id: newId(),
        round: Math.max(1, Math.floor(input.round) || 1),
        timer: createTimer(input.durationMs, input),
        pausedByPauseAll: false,
        shares: [],
        ended: false,
        startedAt: null,
        endedAt: null,
        // Asked when it starts.
        players: null,
        firstTable: null,
        tablesUntil: null,
        registrationClosedAt: null
      }
      return { ...state, championships: [...state.championships, championship] }
    }
    case 'championship/update':
      return mapChampionship(state, cmd.id, (c) => updateChampionship(c, cmd.patch, now))
    case 'championship/remove': {
      if (!state.championships.some((c) => c.id === cmd.id)) return state
      // Removing the championship of a calendar tournament cancels that day: it leaves the board
      // and check-in does not make it again (the event's other dates are not touched).
      const scheduleLinks = Object.fromEntries(
        Object.entries(state.scheduleLinks).map(([key, id]) => [key, id === cmd.id ? CANCELLED_LINK : id])
      )
      return {
        ...state,
        championships: state.championships.filter((c) => c.id !== cmd.id),
        tvs: state.tvs.map((tv) =>
          tv.slots.includes(cmd.id) ? withSlots(tv, tv.slots.map((s) => (s === cmd.id ? null : s))) : tv
        ),
        scheduleLinks
      }
    }
    case 'championship/cancel': {
      const c = state.championships.find((x) => x.id === cmd.id)
      if (!c || c.startedAt !== null || c.ended) return state
      const next = applyCommand(state, { type: 'championship/remove', id: cmd.id }, now, newId)
      return { ...next, rosters: next.rosters.flatMap((r) => (r.id !== cmd.id ? [r] : r.entries.length ? [{ ...r, cancelledAt: now }] : [])) }
    }
    case 'championship/end': {
      // Ended: no more alarms; a finished timer counts as confirmed. A tournament that was played
      // goes to the history.
      const c = state.championships.find((x) => x.id === cmd.id)
      if (!c || c.ended) return state
      const ended = mapChampionship(state, cmd.id, (x) => ({
        ...x,
        ended: true,
        endedAt: now,
        pausedByPauseAll: false,
        timer: acknowledgeTimer(pauseTimer(x.timer, now))
      }))
      if (c.startedAt === null) return ended
      const record = { id: newId(), ...(state.rosters.some((r) => r.id === c.id && r.entries.length > 0) ? { rosterId: c.id } : {}), name: c.name, game: gameOf(c), rounds: c.round, startedAt: c.startedAt, endedAt: now, durationMs: now - c.startedAt, players: c.players }
      return { ...ended, history: [...ended.history, record] }
    }
    case 'schedule/add': {
      const event = sanitizeEvent(cmd.event)
      return event ? { ...state, schedule: [...state.schedule, { ...event, id: newId() }] } : state
    }
    case 'schedule/update': {
      const current = state.schedule.find((e) => e.id === cmd.id)
      const event = current && sanitizeEvent({ ...current, ...cmd.patch })
      if (!current || !event) return state
      // Edited: a championship of it that was removed is forgotten; rescheduled (date or start
      // changed), an ended one too. Its next check-in then makes a new one.
      const rescheduled = event.date !== current.date || event.startTime !== current.startTime
      const byId = new Map(state.championships.map((c) => [c.id, c]))
      return {
        ...state,
        schedule: state.schedule.map((e) => (e.id === cmd.id ? { ...event, id: e.id } : e)),
        scheduleLinks: withoutLinks(state.scheduleLinks, cmd.id, (championshipId) => {
          // A cancelled day comes back only when rescheduled.
          if (championshipId === CANCELLED_LINK) return rescheduled
          const c = byId.get(championshipId)
          return !c || (rescheduled && c.ended)
        })
      }
    }
    case 'schedule/remove':
      if (!state.schedule.some((e) => e.id === cmd.id)) return state
      return {
        ...state,
        schedule: state.schedule.filter((e) => e.id !== cmd.id),
        scheduleLinks: withoutLinks(state.scheduleLinks, cmd.id, () => true)
      }
    case 'championship/setCheckinUrl': {
      const url = normalizeUrl(cmd.url)
      return mapChampionship(state, cmd.id, (c) => ((c.checkinUrl ?? '') === url ? null : { ...c, checkinUrl: url }))
    }
    case 'history/remove':
      return state.history.some((r) => r.id === cmd.id) ? { ...state, history: state.history.filter((r) => r.id !== cmd.id) } : state
    case 'roster/add':
      return addToRoster(state, cmd.id, cmd.people, now, newId)
    case 'roster/remove':
      return syncPlayers(mapRoster(state, cmd.id, (r) => ({ ...r, entries: r.entries.filter((e) => e.playerId !== cmd.playerId) })), cmd.id)
    case 'roster/pay':
      return mapRoster(state, cmd.id, (r) => ({ ...r, entries: r.entries.map((e) => (e.playerId === cmd.playerId ? { ...e, paidAt: cmd.paid ? now : null } : e)) }))
    case 'roster/signup':
      return mapRoster(state, cmd.id, (r) => ({ ...r, entries: r.entries.map((e) => (e.playerId === cmd.playerId ? { ...e, signedUpAt: cmd.signedUp ? now : null } : e)) }))
    case 'roster/fee':
      return setRosterFee(state, cmd.id, cmd.fee, now)
    case 'roster/close':
      return mapChampionship(state, cmd.id, (c) => (registrationStage(c) === 'open' ? { ...c, registrationClosedAt: now } : null))
    case 'roster/reopen':
      return mapChampionship(state, cmd.id, (c) => (registrationStage(c) === 'closed' ? { ...c, registrationClosedAt: null } : null))
    case 'player/update': {
      const name = cmd.name.trim()
      if (!name) return state
      const aliases = cmd.aliases.split(',').map((a) => a.trim()).filter(Boolean)
      return { ...state, players: state.players.map((p) => (p.id === cmd.id ? { ...p, name, phone: cmd.phone.trim(), aliases } : p)) }
    }
    case 'share/put': {
      const { target, content, mode } = cmd
      if ('tvs' in target) {
        // Prizes and lists belong to a tournament: a screen on its own has none.
        if (content.kind === 'prize' || content.kind === 'roster') return state
        const item: Share = content.kind === 'print' ? { ...content, until: null } : content
        return mapTvs(state, target.tvs, (tv) => ({ ...tv, shares: putShare(tv.shares, item, mode) }))
      }
      const item: Share = content.kind === 'print' ? { ...content, until: now + SNAPSHOT_MS } : content
      return mapChampionship(state, target.championship, (c) => ({ ...c, shares: putShare(c.shares, item, mode) }))
    }
    case 'share/remove': {
      const without = <T extends { shares: Share[] }>(owner: T): T =>
        owner.shares.some((s) => shareKey(s) === cmd.key) ? { ...owner, shares: owner.shares.filter((s) => shareKey(s) !== cmd.key) } : owner
      if ('tvs' in cmd.target) return mapTvs(state, cmd.target.tvs, without)
      return mapChampionship(state, cmd.target.championship, (c) => (without(c) === c ? null : without(c)))
    }
    case 'championship/showTables':
      return mapChampionship(state, cmd.id, (c) => (tableRange(c.players, c.firstTable) ? { ...c, tablesUntil: now + TABLES_ON_TV_MS } : null))
    case 'draw/start': {
      const next = mapChampionship(state, cmd.id, (c) => {
        const pool = drawPool(c, state.rosters.find((r) => r.id === c.id))
        if (c.startedAt === null || !pool.includes(cmd.winner) || (c.draw && isFighting(c.draw, now))) return null
        return { ...c, draw: newDraw(pool, cmd.winner, cmd.lengthMs, now, validDrawKind(cmd.kind)), drawn: [...(c.drawn ?? []), cmd.winner] }
      })
      const draw = next.championships.find((c) => c.id === cmd.id)?.draw
      // The next draw starts with the time and the look chosen for this one.
      return next === state || !draw ? state : { ...next, settings: { ...next.settings, drawMs: draw.lengthMs, drawKind: draw.kind ?? 'battle' } }
    }
    case 'draw/finish':
      return mapChampionship(state, cmd.id, (c) => {
        if (!c.draw || !isFighting(c.draw, now)) return null
        const draw = finishDraw(c.draw, now)
        return draw === c.draw ? null : { ...c, draw }
      })
    case 'draw/stop':
      return mapChampionship(state, cmd.id, (c) => {
        if (!c.draw || !drawOnTv(c, now)) return null
        if (!isFighting(c.draw, now)) return { ...c, draw: { ...c.draw, until: now } }
        const { draw, ...rest } = c
        return { ...rest, drawn: c.drawn?.filter((id) => id !== draw.winner) ?? [] }
      })
    case 'draw/reset':
      return mapChampionship(state, cmd.id, (c) => (c.drawn?.length ? { ...c, drawn: [] } : null))
    case 'championship/nextRound':
      return mapChampionship(state, cmd.id, (c) => ({
        ...c,
        round: c.round + 1,
        timer: resetTimer(c.timer, c.durationMs),
        pausedByPauseAll: false,
        ended: false
      }))
    case 'timer/toggle':
      // A calendar tournament does not start while its check-in is open.
      if (startLockedUntil(state, cmd.id, now) !== null) return state
      // Nor does any tournament with its registrations still open.
      return mapChampionship(state, cmd.id, (c) => (registrationStage(c) === 'open' ? null : timerInSight({ ...c, timer: toggleTimer(c.timer, now), pausedByPauseAll: false })))
    case 'timer/add':
      return mapChampionship(state, cmd.id, (c) => {
        const timer = addTime(c.timer, cmd.ms, now)
        return timer === c.timer ? null : { ...c, timer }
      })
    case 'timer/reset':
      return mapChampionship(state, cmd.id, (c) => ({
        ...c,
        timer: resetTimer(c.timer, c.durationMs),
        pausedByPauseAll: false
      }))
    case 'timer/acknowledge':
      return mapChampionship(state, cmd.id, (c) => {
        const timer = acknowledgeTimer(c.timer)
        return timer === c.timer ? null : { ...c, timer }
      })
    case 'all/pause': {
      if (!state.championships.some((c) => c.timer.status === 'running')) return state
      return {
        ...state,
        championships: state.championships.map((c) => {
          if (c.timer.status !== 'running') return c
          const timer = pauseTimer(c.timer, now)
          return { ...c, timer, pausedByPauseAll: timer.status === 'paused' }
        })
      }
    }
    case 'all/resume': {
      if (!state.championships.some((c) => c.pausedByPauseAll)) return state
      return {
        ...state,
        championships: state.championships.map((c) =>
          c.pausedByPauseAll ? timerInSight({ ...c, timer: startTimer(c.timer, now), pausedByPauseAll: false }) : c
        )
      }
    }
    case 'preset/create': {
      const input = sanitizeConfig(cmd.input)
      if (!input) return state
      return { ...state, presets: [...state.presets, { ...input, id: newId() }] }
    }
    case 'preset/update': {
      const presets = replaceById(state.presets, cmd.id, (p) => sanitizeConfig({ ...p, ...cmd.patch, id: p.id }))
      return presets ? { ...state, presets } : state
    }
    case 'preset/remove': {
      if (!state.presets.some((p) => p.id === cmd.id)) return state
      return {
        ...state,
        presets: state.presets.filter((p) => p.id !== cmd.id),
        championships: state.championships.map((c) => (c.presetId === cmd.id ? { ...c, presetId: null } : c))
      }
    }
    case 'tv/create': {
      const tv: Tv = {
        shares: [],
        id: newId(),
        name: cmd.name,
        display: cmd.display,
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
        showFeatured: true
      }
      const ignored = state.settings.ignoredDisplayIds
      const settings = cmd.display && ignored.includes(cmd.display.id)
        ? { ...state.settings, ignoredDisplayIds: ignored.filter((id) => id !== cmd.display!.id) }
        : state.settings
      return { ...state, tvs: [...state.tvs, tv], settings }
    }
    case 'tv/update':
      return mapTv(state, cmd.id, (tv) => ({ ...tv, ...cmd.patch }))
    case 'tv/remove':
      // Only TVs without a connected screen are forgotten (the panel offers nothing else); if that
      // screen is connected again it simply becomes a TV again.
      return state.tvs.some((t) => t.id === cmd.id) ? { ...state, tvs: state.tvs.filter((t) => t.id !== cmd.id) } : state
    case 'tv/move': {
      const from = state.tvs.findIndex((t) => t.id === cmd.id)
      if (from < 0 || !Number.isInteger(cmd.toIndex)) return state
      const to = Math.max(0, Math.min(state.tvs.length - 1, cmd.toIndex))
      if (to === from) return state
      const tvs = state.tvs.slice()
      const [moved] = tvs.splice(from, 1)
      tvs.splice(to, 0, moved!)
      return { ...state, tvs }
    }
    case 'tvs/updateAll':
      return state.tvs.length ? { ...state, tvs: state.tvs.map((tv) => ({ ...tv, ...cmd.patch })) } : state
    case 'tv/setLayout':
      if (!isTvLayout(cmd.layout)) return state
      return mapTv(state, cmd.id, (tv) =>
        tv.layout === cmd.layout ? null : { ...tv, layout: cmd.layout, slots: resizeSlots(tv.slots, cmd.layout) }
      )
    case 'tv/assignSlot': {
      const { championshipId, slot } = cmd
      if (championshipId !== null && !state.championships.some((c) => c.id === championshipId)) return state
      return mapTv(state, cmd.tvId, (tv) => {
        if (!Number.isInteger(slot) || slot < 0 || slot >= tv.layout) return null
        if (tv.slots[slot] === championshipId) return null
        const slots = tv.slots.slice()
        slots[slot] = championshipId
        return withSlots(tv, slots)
      })
    }
    case 'tv/addChampionship': {
      if (!state.championships.some((c) => c.id === cmd.championshipId)) return state
      return mapTv(state, cmd.tvId, (tv) => {
        const filled = tv.slots.filter((id): id is string => id !== null)
        if (filled.includes(cmd.championshipId) || filled.length >= 4) return null
        return withSlots(tv, [...filled, cmd.championshipId])
      })
    }
    // Taken off one TV from the championship card ("Na TV"): the others close the gap.
    case 'tv/removeChampionship':
      return mapTv(state, cmd.tvId, (tv) => (tv.slots.includes(cmd.championshipId) ? withSlots(tv, tv.slots.filter((id) => id !== cmd.championshipId)) : null))
    case 'format/setRule': {
      const rule = sanitizeRule(cmd.rule)
      if (!rule || !cmd.name.trim()) return state
      return { ...state, formatRules: { ...state.formatRules, [cmd.game]: { ...(state.formatRules[cmd.game] ?? {}), [cmd.name]: rule } } }
    }
    case 'format/resetRule': {
      const current = state.formatRules[cmd.game]
      if (!current?.[cmd.name]) return state
      const { [cmd.name]: _dropped, ...rules } = current
      return { ...state, formatRules: { ...state.formatRules, [cmd.game]: rules } }
    }
    case 'format/add': {
      const name = cmd.name.trim()
      if (!name || hasFormat(state, cmd.game, name)) return state
      const list = state.customFormats[cmd.game] ?? []
      return { ...state, customFormats: { ...state.customFormats, [cmd.game]: [...list, name] } }
    }
    case 'format/remove': {
      const list = state.customFormats[cmd.game] ?? []
      if (!list.includes(cmd.name)) return state
      const { [cmd.name]: _dropped, ...rules } = state.formatRules[cmd.game] ?? {}
      return {
        ...state,
        customFormats: { ...state.customFormats, [cmd.game]: list.filter((f) => f !== cmd.name) },
        formatRules: { ...state.formatRules, [cmd.game]: rules }
      }
    }
    case 'alarms/set': {
      const own = {
        ...(cmd.sound !== undefined ? { sound: cmd.sound } : {}),
        ...(cmd.volume !== undefined ? { volume: Math.min(1, Math.max(0, cmd.volume)) } : {})
      }
      const patch = {
        ...(cmd.timeUp !== undefined ? { alarmPlaysTimeUp: clampPlays(cmd.timeUp) } : {}),
        ...(cmd.final !== undefined ? { alarmPlaysFinal: clampPlays(cmd.final) } : {})
      }
      return {
        ...state,
        presets: state.presets.map((p) => ({ ...p, ...patch, ...own })),
        championships: state.championships.map((c) => ({ ...c, ...patch, ...own })),
        settings: {
          ...state.settings,
          ...patch,
          ...(own.sound ? { alarmSound: own.sound } : {}),
          ...(own.volume !== undefined ? { alarmVolume: own.volume } : {})
        }
      }
    }
    case 'settings/update':
      return { ...state, settings: { ...state.settings, ...cmd.patch } }
    default:
      return state
  }
}

export type EventInput = Omit<ScheduledEvent, 'id'>

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

export function isEventDate(v: unknown): v is string {
  const m = typeof v === 'string' ? DATE.exec(v) : null
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3])
}

export const isEventTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v)

/** A calendar event with sane values, or null when its date or time is not valid. */
export function sanitizeEvent(e: Partial<EventInput>): EventInput | null {
  if (!isEventDate(e.date) || !isEventTime(e.startTime) || typeof e.name !== 'string' || !e.name.trim()) return null
  const minutes = Number(e.checkinMinutes)
  return {
    presetId: typeof e.presetId === 'string' ? e.presetId : null,
    name: e.name.trim(),
    date: e.date,
    startTime: e.startTime,
    checkinMinutes: Number.isFinite(minutes) ? Math.max(0, Math.min(24 * 60, Math.round(minutes))) : 30,
    note: typeof e.note === 'string' ? e.note.trim() : '',
    priceCents: typeof e.priceCents === 'number' && Number.isFinite(e.priceCents) && e.priceCents >= 0 ? Math.round(e.priceCents) : null,
    weekly: e.weekly === true,
    until: e.weekly === true && isEventDate(e.until) ? e.until : null,
    ...(e.weekly === true && (e.repeat === 'biweekly' || e.repeat === 'monthly') ? { repeat: e.repeat } : {}),
    // Only a one-off tournament can be featured.
    featured: e.featured === true && e.weekly !== true,
    // A weekly event has no link of its own: each week gets its own on its championship.
    checkinUrl: e.weekly === true ? '' : normalizeUrl(e.checkinUrl)
  }
}

/** The links (`<event id>@<date>` → championship) without those of an event that `drop` picks. */
function withoutLinks(links: Record<string, string>, eventId: string, drop: (championshipId: string) => boolean): Record<string, string> {
  return Object.fromEntries(Object.entries(links).filter(([key, id]) => !(key.startsWith(`${eventId}@`) && drop(id))))
}

/**
 * Until when a calendar championship may not start: its check-in is open until the start time.
 * Null when it may start (made by hand, already started, or the start time has come).
 */
export function startLockedUntil(state: AppState, championshipId: string, now: number): number | null {
  const c = state.championships.find((x) => x.id === championshipId)
  if (!c || c.startedAt !== null || c.timer.status === 'running') return null
  for (const [key, linked] of Object.entries(state.scheduleLinks)) {
    if (linked !== championshipId) continue
    const at = key.lastIndexOf('@')
    const event = state.schedule.find((e) => e.id === key.slice(0, at))
    if (!event) continue
    const startAt = localTime(key.slice(at + 1), event.startTime)
    if (now < startAt) return startAt
  }
  return null
}

/** Marks a calendar date whose championship the organizer removed: that day is cancelled. */
export const CANCELLED_LINK = 'cancelado'

/** A link as typed ("forms.gle/abc") made openable ("https://forms.gle/abc"); '' when empty. */
export function normalizeUrl(url: unknown): string {
  const text = typeof url === 'string' ? url.trim() : ''
  if (!text) return ''
  return /^https?:\/\//i.test(text) ? text : `https://${text}`
}
