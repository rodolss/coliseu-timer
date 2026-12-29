import { normalizeUrl, sanitizeEvent } from './commands'
import { isTvLayout, resizeSlots } from './layout'
import type {
  AppState,
  BuiltinSoundId,
  Championship,
  DisplayRef,
  NewId,
  Preset,
  Player,
  Roster,
  Settings,
  SoundRef,
  TimerConfig,
  Tv,
  ScheduledEvent,
  TournamentRecord,
  TvLayout
} from './model'
import { DEFAULT_DRAW_MS, validDrawKind, validDrawMs, type Draw } from './draw'
import { DEFAULT_COLOR, isHexColor } from './palette'
import { FORMAT_RULES, MAIN_FORMAT, sanitizeRule, type FormatRule } from './format-rules'
import { logoRef, type GameLogoId } from './game-logos'
import { MAX_SHARES, type Share } from './share'
import { tickTimer, type TimerState, type TimerStatus } from './timer'
import { gameOf } from './game-formats'
import { defaultPrize, sanitizePrize, type PrizeConfig } from './prize'
import { validPlayers } from './swiss'
import { DEFAULT_CAPACITY, validCapacity, validFirstTable } from './tables'
import type { WidgetPlace } from './widget'

const PRINT_MS = 7 * 60_000
export const DEFAULT_OVERTIME_MS = 5 * 60000
export const DEFAULT_FINAL_MESSAGE = 'REPORTEM OS RESULTADOS'
export const DEFAULT_ALARM_PLAYS_TIME_UP = 1
export const DEFAULT_ALARM_PLAYS_FINAL = 2
export const MAX_ALARM_PLAYS = 10
export const DEFAULT_SOUND: SoundRef = { kind: 'builtin', id: 'classic' }
/** Bump when the round rules of the shipped presets change, so saved presets are corrected once. */
export const PRESET_RULES_VERSION = 3

export const DEFAULT_SETTINGS: Settings = { alarmPlaysTimeUp: 1, alarmPlaysFinal: 2, alarmSound: { kind: 'builtin', id: 'classic' }, alarmVolume: 1, openAtLogin: true, panelAudioDeviceId: '', testMode: false, gameLogosAdded: true, presetRulesVersion: PRESET_RULES_VERSION, ignoredDisplayIds: [], roundBreakMs: 10 * 60_000, storeName: 'ColiseuTCG', storeLogo: null, checkinUrl: '', voiceAnnouncements: true, hideMainTv: false, lockMouse: true, showWidget: true, widgetPlace: null, lastSeenVersion: '', storeCapacity: DEFAULT_CAPACITY, drawMs: DEFAULT_DRAW_MS, drawKind: 'battle', drawVolume: 0.7, liteMode: false }

const BUILTIN_SOUND_IDS: BuiltinSoundId[] = ['classic', 'beep', 'bell', 'siren']
const TIMER_STATUSES: TimerStatus[] = ['ready', 'running', 'paused', 'finished']

type Raw = Record<string, unknown>

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const strOr = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback)
const boolOr = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n))

export function defaultPresets(newId: NewId): Preset[] {
  const common = {
    overtimeEnabled: true,
    overtimeDurationMs: DEFAULT_OVERTIME_MS,
    totalRounds: 4,
    sound: DEFAULT_SOUND,
    volume: 1,
    image: null,
    finalMessage: DEFAULT_FINAL_MESSAGE,
    alarmPlaysTimeUp: DEFAULT_ALARM_PLAYS_TIME_UP,
    alarmPlaysFinal: DEFAULT_ALARM_PLAYS_FINAL
  }
  // Each game's preset follows the round rules of its main format (see format-rules.ts).
  const game = (name: string, logo: GameLogoId, color: string): Preset => ({
    ...common,
    id: newId(),
    name,
    color,
    image: logoRef(logo),
    ...mainFormatTiming(logo),
    prize: defaultPrize(logo)
  })
  return [
    game('MAGIC', 'magic', '#ffffff'),
    game('POKEMON', 'pokemon', '#faf200'),
    game('ONE PIECE', 'one-piece', '#2563eb'),
    game('RIFTBOUND', 'riftbound', '#ea580c'),
    game('YU-GI-OH!', 'yu-gi-oh', '#572e00'),
    game('LORCANA', 'lorcana', '#7c3aed'),
    game('FLESH AND BLOOD', 'flesh-and-blood', '#b91c1c'),
    game('STAR WARS: UNLIMITED', 'star-wars-unlimited', '#0891b2')
  ]
}

/** Round time, overtime and end message of a game's main format, as preset fields. */
function mainFormatTiming(game: GameLogoId): Pick<Preset, 'durationMs' | 'overtimeEnabled' | 'overtimeDurationMs' | 'endMessage'> {
  return timingFromRule(FORMAT_RULES[game][MAIN_FORMAT[game]]!)
}

/** A format rule as the timer fields of a preset or championship. */
export function timingFromRule(rule: FormatRule): Pick<Preset, 'durationMs' | 'overtimeEnabled' | 'overtimeDurationMs' | 'endMessage'> {
  return {
    durationMs: rule.minutes * 60000,
    overtimeEnabled: rule.overtimeMinutes !== null,
    overtimeDurationMs: (rule.overtimeMinutes ?? DEFAULT_OVERTIME_MS / 60000) * 60000,
    endMessage: rule.endMessage || 'TEMPO ENCERRADO'
  }
}

export function defaultState(newId: NewId, lowMemory = false): AppState {
  return { version: 1, presets: defaultPresets(newId), championships: [], tvs: [], settings: { ...DEFAULT_SETTINGS, liteMode: lowMemory }, customFormats: {}, formatRules: {}, history: [], players: [], rosters: [], schedule: [], scheduleLinks: {} }
}

export function parseSound(raw: unknown): SoundRef {
  if (!isObj(raw)) return DEFAULT_SOUND
  if (raw.kind === 'builtin' && BUILTIN_SOUND_IDS.includes(raw.id as BuiltinSoundId)) {
    return { kind: 'builtin', id: raw.id as BuiltinSoundId }
  }
  if (raw.kind === 'file' && isNonEmptyString(raw.file)) {
    return { kind: 'file', file: raw.file, label: strOr(raw.label, raw.file) }
  }
  return DEFAULT_SOUND
}

/** Prizes saved before the places could be chosen: a tournament under way keeps the old table. */
function parsePrize(raw: Raw): PrizeConfig {
  const prize = sanitizePrize(raw.prize)
  if (!prize) return defaultPrize(gameOf({ image: isNonEmptyString(raw.image) ? raw.image : null, name: typeof raw.name === 'string' ? raw.name : '' }))
  return prize.places ? prize : { ...prize, places: isNum(raw.startedAt) || raw.ended === true ? 'table' : 'third' }
}

function parseTimerConfig(raw: Raw): TimerConfig | null {
  if (!isNum(raw.durationMs) || raw.durationMs <= 0) return null
  return {
    durationMs: Math.floor(raw.durationMs),
    overtimeEnabled: boolOr(raw.overtimeEnabled, true),
    overtimeDurationMs: isNum(raw.overtimeDurationMs) && raw.overtimeDurationMs >= 0 ? raw.overtimeDurationMs : DEFAULT_OVERTIME_MS,
    totalRounds: isNum(raw.totalRounds) ? Math.max(1, Math.floor(raw.totalRounds)) : 1,
    endMessage: strOr(raw.endMessage, 'TEMPO ENCERRADO'),
    sound: parseSound(raw.sound),
    volume: isNum(raw.volume) ? clamp(raw.volume, 0, 1) : 1,
    finalMessage: strOr(raw.finalMessage, DEFAULT_FINAL_MESSAGE),
    alarmPlaysTimeUp: isNum(raw.alarmPlaysTimeUp) ? clamp(Math.floor(raw.alarmPlaysTimeUp), 0, MAX_ALARM_PLAYS) : DEFAULT_ALARM_PLAYS_TIME_UP,
    alarmPlaysFinal: isNum(raw.alarmPlaysFinal) ? clamp(Math.floor(raw.alarmPlaysFinal), 0, MAX_ALARM_PLAYS) : DEFAULT_ALARM_PLAYS_FINAL,
    // Saved before prizes existed: the game's own settings.
    prize: parsePrize(raw)
  }
}

function parsePreset(raw: unknown): Preset | null {
  if (!isObj(raw) || !isNonEmptyString(raw.id) || typeof raw.name !== 'string') return null
  const config = parseTimerConfig(raw)
  if (!config) return null
  return {
    id: raw.id,
    name: raw.name,
    color: isHexColor(raw.color) ? raw.color : DEFAULT_COLOR,
    image: isNonEmptyString(raw.image) ? raw.image : null,
    ...config
  }
}

function parseTimer(raw: unknown): TimerState | null {
  if (!isObj(raw)) return null
  if (!isNum(raw.configuredDurationMs) || !isNum(raw.remainingMs)) return null
  if (!(raw.endAt === null || isNum(raw.endAt))) return null
  if (!TIMER_STATUSES.includes(raw.status as TimerStatus)) return null
  if (typeof raw.acknowledged !== 'boolean') return null
  const status = raw.status as TimerStatus
  const endAt = raw.endAt as number | null
  if (status === 'running' && endAt === null) return null
  return {
    configuredDurationMs: raw.configuredDurationMs,
    remainingMs: raw.remainingMs,
    endAt: status === 'running' ? endAt : null,
    status,
    acknowledged: raw.acknowledged,
    overtimeEnabled: boolOr(raw.overtimeEnabled, true),
    overtimeDurationMs: isNum(raw.overtimeDurationMs) && raw.overtimeDurationMs >= 0 ? raw.overtimeDurationMs : DEFAULT_OVERTIME_MS
  }
}

const isPrintFile = (v: unknown): v is string => typeof v === 'string' && /^[\w-]+\.png$/i.test(v)

/**
 * The prints still up: one whose time passed while closed is dropped, and so is any live window (it
 * cannot outlive the program: its capture id is only good while it runs).
 */
function parsePrints(raw: unknown, now: number, onScreen: boolean): Share[] {
  if (!Array.isArray(raw)) return []
  return raw
    .flatMap((s): Share[] => {
      if (isObj(s) && (s.kind === 'prize' || s.kind === 'roster')) return onScreen ? [] : [{ kind: s.kind }]
      if (!isObj(s) || s.kind !== 'print' || !isPrintFile(s.file)) return []
      if (onScreen) return [{ kind: 'print', file: s.file, until: null }]
      const until = isNum(s.until) ? s.until : now + PRINT_MS
      return until > now ? [{ kind: 'print', file: s.file, until }] : []
    })
    .slice(0, MAX_SHARES)
}

/** A break's draw goes on after the program restarts. */
function parseDraw(raw: unknown): { draw?: Draw } {
  if (!isObj(raw) || !isNonEmptyString(raw.winner) || !isNum(raw.at) || !isNum(raw.lengthMs) || !isNum(raw.until) || !Array.isArray(raw.out)) return {}
  return { draw: { winner: raw.winner, at: raw.at, lengthMs: raw.lengthMs, out: raw.out.filter(isNonEmptyString), until: raw.until, ...(validDrawKind(raw.kind) === 'battle' ? {} : { kind: validDrawKind(raw.kind) }) } }
}

function parseChampionship(raw: unknown, now: number): Championship | null {
  if (!isObj(raw) || !isNonEmptyString(raw.id) || typeof raw.name !== 'string') return null
  const config = parseTimerConfig(raw)
  const timer = parseTimer(raw.timer)
  if (!config || !timer) return null
  return {
    id: raw.id,
    presetId: isNonEmptyString(raw.presetId) ? raw.presetId : null,
    name: raw.name,
    color: isHexColor(raw.color) ? raw.color : DEFAULT_COLOR,
    image: isNonEmptyString(raw.image) ? raw.image : null,
    round: isNum(raw.round) ? Math.max(1, Math.floor(raw.round)) : 1,
    timer: tickTimer(timer, now),
    pausedByPauseAll: boolOr(raw.pausedByPauseAll, false),
    ended: boolOr(raw.ended, false),
    startedAt: isNum(raw.startedAt) ? raw.startedAt : null,
    endedAt: isNum(raw.endedAt) ? raw.endedAt : null,
    players: validPlayers(raw.players),
    firstTable: validFirstTable(raw.firstTable),
    tablesUntil: isNum(raw.tablesUntil) ? raw.tablesUntil : null,
    registrationClosedAt: isNum(raw.registrationClosedAt) ? raw.registrationClosedAt : null,
    ...parseDraw(raw.draw),
    ...(Array.isArray(raw.drawn) ? { drawn: raw.drawn.filter(isNonEmptyString) } : {}),
    ...(normalizeUrl(raw.checkinUrl) ? { checkinUrl: normalizeUrl(raw.checkinUrl) } : {}),
    // Versions up to 1.10 saved one print as `snapshot` and `snapshotUntil`.
    shares: parsePrints(Array.isArray(raw.shares) ? raw.shares : [{ kind: 'print', file: raw.snapshot, until: raw.snapshotUntil }], now, false),
    ...config
  }
}

export function parseDisplayRef(raw: unknown): DisplayRef | null {
  if (!isObj(raw) || !isNum(raw.id) || !isNum(raw.width) || !isNum(raw.height)) return null
  return { id: raw.id, label: strOr(raw.label, ''), width: raw.width, height: raw.height }
}

function parseTv(raw: unknown, championshipIds: Set<string>): Tv | null {
  if (!isObj(raw) || !isNonEmptyString(raw.id) || typeof raw.name !== 'string') return null
  const savedLayout = isTvLayout(raw.layout) ? raw.layout : 1
  // One slot per championship shown, gaps closed (saved data may have empty slots in between).
  const filled = Array.isArray(raw.slots)
    ? [...new Set(raw.slots.slice(0, savedLayout).filter((s): s is string => typeof s === 'string' && championshipIds.has(s)))]
    : []
  const layout = Math.max(1, filled.length) as TvLayout
  return {
    id: raw.id,
    name: raw.name,
    display: parseDisplayRef(raw.display),
    layout,
    slots: resizeSlots(filled, layout),
    message: strOr(raw.message, ''),
    alarmOnTv: boolOr(raw.alarmOnTv, true),
    shares: parsePrints(raw.shares, 0, true),
    // Safety first: after a restart every TV is back on top of its screen.
    released: false,
    rotation: ([0, 90, 180, 270] as const).find((r) => r === raw.rotation) ?? 0,
    audioDeviceId: strOr(raw.audioDeviceId, ''),
    slideshow: boolOr(raw.slideshow, false),
    showToday: boolOr(raw.showToday, true),
    showUpcoming: boolOr(raw.showUpcoming, true),
    showFeatured: boolOr(raw.showFeatured, true)
  }
}

function parseCustomFormats(raw: unknown): Record<string, string[]> {
  if (!isObj(raw)) return {}
  const out: Record<string, string[]> = {}
  for (const [game, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue
    const names = list.filter((n): n is string => typeof n === 'string' && n.trim() !== '').map((n) => n.trim())
    if (names.length) out[game] = [...new Set(names)]
  }
  return out
}

function parseFormatRules(raw: unknown): Record<string, Record<string, FormatRule>> {
  if (!isObj(raw)) return {}
  const out: Record<string, Record<string, FormatRule>> = {}
  for (const [game, formats] of Object.entries(raw)) {
    if (!isObj(formats)) continue
    const rules: Record<string, FormatRule> = {}
    for (const [name, rule] of Object.entries(formats)) {
      const ok = sanitizeRule(rule)
      if (ok && name.trim()) rules[name.trim()] = ok
    }
    if (Object.keys(rules).length) out[game] = rules
  }
  return out
}

function parseSettings(raw: unknown, lowMemory: boolean): Settings {
  if (!isObj(raw)) return { ...DEFAULT_SETTINGS, liteMode: lowMemory }
  return {
    alarmPlaysTimeUp: isNum(raw.alarmPlaysTimeUp) ? clamp(Math.floor(raw.alarmPlaysTimeUp), 0, MAX_ALARM_PLAYS) : DEFAULT_ALARM_PLAYS_TIME_UP,
    alarmPlaysFinal: isNum(raw.alarmPlaysFinal) ? clamp(Math.floor(raw.alarmPlaysFinal), 0, MAX_ALARM_PLAYS) : DEFAULT_ALARM_PLAYS_FINAL,
    alarmSound: parseSound(raw.alarmSound),
    alarmVolume: isNum(raw.alarmVolume) ? clamp(raw.alarmVolume, 0, 1) : 1,
    openAtLogin: boolOr(raw.openAtLogin, DEFAULT_SETTINGS.openAtLogin),
    panelAudioDeviceId: strOr(raw.panelAudioDeviceId, ''),
    testMode: boolOr(raw.testMode, DEFAULT_SETTINGS.testMode),
    // Missing in data saved before the logos shipped: those get them once, below.
    gameLogosAdded: boolOr(raw.gameLogosAdded, false),
    presetRulesVersion: isNum(raw.presetRulesVersion) ? raw.presetRulesVersion : 0,
    ignoredDisplayIds: Array.isArray(raw.ignoredDisplayIds) ? raw.ignoredDisplayIds.filter(isNum) : [],
    roundBreakMs: isNum(raw.roundBreakMs) && raw.roundBreakMs >= 0 ? raw.roundBreakMs : DEFAULT_SETTINGS.roundBreakMs,
    storeName: typeof raw.storeName === 'string' && raw.storeName.trim() ? raw.storeName.trim() : DEFAULT_SETTINGS.storeName,
    storeLogo: isNonEmptyString(raw.storeLogo) ? raw.storeLogo : null,
    checkinUrl: normalizeUrl(raw.checkinUrl),
    voiceAnnouncements: boolOr(raw.voiceAnnouncements, true),
    hideMainTv: boolOr(raw.hideMainTv, false),
    lockMouse: boolOr(raw.lockMouse, true),
    showWidget: boolOr(raw.showWidget, true),
    widgetPlace: parseWidgetPlace(raw.widgetPlace),
    lastSeenVersion: strOr(raw.lastSeenVersion, ''),
    storeCapacity: validCapacity(raw.storeCapacity) ?? DEFAULT_CAPACITY,
    drawMs: validDrawMs(raw.drawMs) ?? DEFAULT_DRAW_MS,
    drawKind: validDrawKind(raw.drawKind),
    drawVolume: isNum(raw.drawVolume) ? Math.min(1, Math.max(0, raw.drawVolume)) : DEFAULT_SETTINGS.drawVolume,
    // Missing until the user (or this computer's memory, the first time) decides it.
    liteMode: boolOr(raw.liteMode, lowMemory)
  }
}

/** A saved widget place, or null (its usual corner) when it is missing or broken. */
function parseWidgetPlace(raw: unknown): WidgetPlace | null {
  if (!isObj(raw) || !isNum(raw.x) || !isNum(raw.y)) return null
  if (raw.anchor !== 'top' && raw.anchor !== 'bottom') return null
  return { x: raw.x, y: raw.y, anchor: raw.anchor }
}

function parseList<T>(raw: unknown, parse: (item: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of raw) {
    const parsed = parse(item)
    const id = (parsed as { id?: string } | null)?.id
    if (parsed && id && !seen.has(id)) {
      seen.add(id)
      out.push(parsed)
    }
  }
  return out
}

/** `env.lowMemory`: this computer has little memory (Modo leve starts on when the data does not say). */
export function parseState(raw: unknown, now: number, newId: NewId, env: { lowMemory?: boolean } = {}): AppState {
  const lowMemory = env.lowMemory ?? false
  if (!isObj(raw) || raw.version !== 1) return defaultState(newId, lowMemory)
  const presets = Array.isArray(raw.presets) ? parseList(raw.presets, parsePreset) : defaultPresets(newId)
  const championships = parseList(raw.championships, (c) => parseChampionship(c, now))
  const ids = new Set(championships.map((c) => c.id))
  const tvs = parseList(raw.tvs, (t) => parseTv(t, ids))
  const state: AppState = fixFormatNames({ version: 1, presets, championships, tvs, settings: parseSettings(raw.settings, lowMemory), customFormats: parseCustomFormats(raw.customFormats), formatRules: parseFormatRules(raw.formatRules), history: parseHistory(raw.history), players: parseList(raw.players, parsePlayer), rosters: parseList(raw.rosters, parseRoster), schedule: parseSchedule(raw.schedule), scheduleLinks: parseLinks(raw.scheduleLinks) })
  const withLogos = state.settings.gameLogosAdded ? state : addGameLogos(state, newId)
  // Version 1: the shipped presets take the official times once. Later versions only correct what
  // changed, and only where the store kept the old official value (its own choices stay).
  const upgraded = withLogos.settings.presetRulesVersion >= 1 ? withLogos : applyPresetRules(withLogos, newId)
  if (upgraded.settings.presetRulesVersion >= PRESET_RULES_VERSION) return upgraded
  return gameColors(upgraded.settings.presetRulesVersion >= 2 ? upgraded : riftboundSixtyMinutes(upgraded), newId)
}

/** The colours the games shipped with until version 3. */
const OLD_COLORS: Record<string, string> = { MAGIC: '#d97706', POKEMON: '#2563eb', 'ONE PIECE': '#e10613', 'YU-GI-OH!': '#ca8a04' }

/** Version 3: each game in its own colour; a preset the store painted stays as it is. */
function gameColors(state: AppState, newId: NewId): AppState {
  const shipped = new Map(defaultPresets(newId).map((p) => [p.name, p.color]))
  const presets = state.presets.map((p) => {
    const name = p.name.trim().toUpperCase()
    return OLD_COLORS[name] !== undefined && p.color.toLowerCase() === OLD_COLORS[name] ? { ...p, color: shipped.get(name)! } : p
  })
  return { ...state, presets, settings: { ...state.settings, presetRulesVersion: PRESET_RULES_VERSION } }
}

/** Version 2 (Riot, March 2026): Riftbound rounds are 60 minutes; a preset still on the old 55 follows. */
function riftboundSixtyMinutes(state: AppState): AppState {
  const presets = state.presets.map((p) =>
    p.name.trim().toUpperCase() === 'RIFTBOUND' && p.durationMs === 55 * 60_000 ? { ...p, durationMs: 60 * 60_000 } : p
  )
  return { ...state, presets, settings: { ...state.settings, presetRulesVersion: 2 } }
}

/**
 * One-time correction of the shipped presets saved before the round rules were researched: each
 * one named like a shipped game takes the timing of that game's main format. Presets you renamed
 * or created are left as they are.
 */
function applyPresetRules(state: AppState, newId: NewId): AppState {
  const shipped = new Map(defaultPresets(newId).map((p) => [p.name, p]))
  const presets = state.presets.map((p) => {
    const game = shipped.get(p.name.trim().toUpperCase())
    if (!game) return p
    const { durationMs, overtimeEnabled, overtimeDurationMs, endMessage } = game
    return { ...p, durationMs, overtimeEnabled, overtimeDurationMs, endMessage }
  })
  return { ...state, presets, settings: { ...state.settings, presetRulesVersion: 2 } }
}

/**
 * One-time upgrade of data saved before the game logos shipped: presets of a known game get its
 * logo (custom images are kept), the games missing from the list are added, and championships
 * made from those presets get the logo too.
 */
function addGameLogos(state: AppState, newId: NewId): AppState {
  const key = (name: string) => name.trim().toUpperCase()
  const presets = state.presets.slice()
  for (const game of defaultPresets(newId)) {
    const index = presets.findIndex((p) => key(p.name) === key(game.name))
    if (index < 0) presets.push(game)
    else if (!presets[index]!.image) presets[index] = { ...presets[index]!, image: game.image }
  }
  const imageOf = new Map(presets.map((p) => [p.id, p.image]))
  const byName = new Map(presets.map((p) => [key(p.name), p.image]))
  const championships = state.championships.map((c) =>
    c.image ? c : { ...c, image: (c.presetId ? imageOf.get(c.presetId) : null) ?? byName.get(key(c.name)) ?? null }
  )
  return { ...state, presets, championships, settings: { ...state.settings, gameLogosAdded: true } }
}

function parsePlayer(raw: unknown): Player | null {
  if (!isObj(raw) || !isNonEmptyString(raw.id) || !isNonEmptyString(raw.name)) return null
  return { id: raw.id, name: raw.name, phone: strOr(raw.phone, ''), aliases: Array.isArray(raw.aliases) ? raw.aliases.filter(isNonEmptyString) : [] }
}

function parseRoster(raw: unknown): Roster | null {
  if (!isObj(raw) || !isNonEmptyString(raw.id) || typeof raw.name !== 'string' || !isNum(raw.createdAt)) return null
  const entries = Array.isArray(raw.entries)
    ? raw.entries.flatMap((e) => (isObj(e) && isNonEmptyString(e.playerId) ? [{ playerId: e.playerId, paidAt: isNum(e.paidAt) ? e.paidAt : null, ...(isNum(e.signedUpAt) ? { signedUpAt: e.signedUpAt } : {}) }] : []))
    : []
  return { id: raw.id, name: raw.name, game: strOr(raw.game, raw.name), createdAt: raw.createdAt, fee: isNum(raw.fee) && raw.fee >= 0 ? raw.fee : null, entries, ...(isNum(raw.cancelledAt) ? { cancelledAt: raw.cancelledAt } : {}) }
}

function parseHistory(raw: unknown): TournamentRecord[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r): TournamentRecord[] => {
    if (!isObj(r) || !isNonEmptyString(r.id) || typeof r.name !== 'string') return []
    if (!isNum(r.rounds) || !isNum(r.startedAt) || !isNum(r.endedAt) || !isNum(r.durationMs)) return []
    return [{ id: r.id, ...(isNonEmptyString(r.rosterId) ? { rosterId: r.rosterId } : {}), name: r.name, game: typeof r.game === 'string' ? r.game : null, rounds: r.rounds, startedAt: r.startedAt, endedAt: r.endedAt, durationMs: r.durationMs, players: validPlayers(r.players) }]
  })
}

function parseSchedule(raw: unknown): ScheduledEvent[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r): ScheduledEvent[] => {
    if (!isObj(r) || !isNonEmptyString(r.id)) return []
    const event = sanitizeEvent(r as Partial<ScheduledEvent>)
    return event ? [{ ...event, id: r.id }] : []
  })
}

function parseLinks(raw: unknown): Record<string, string> {
  if (!isObj(raw)) return {}
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string'))
}

/** Format names saved with an old spelling, and the right one. */
const RENAMED_FORMATS: Record<string, string> = { Standart: 'Standard' }
const fixFormat = (name: string): string => RENAMED_FORMATS[name.trim()] ?? name

/**
 * Data saved before a format's name was corrected ("Standart" → "Standard") takes the right name:
 * championships, calendar events, the history and the formats the store created.
 */
function fixFormatNames(state: AppState): AppState {
  return {
    ...state,
    championships: state.championships.map((c) => ({ ...c, name: fixFormat(c.name) })),
    schedule: state.schedule.map((e) => ({ ...e, name: fixFormat(e.name) })),
    history: state.history.map((r) => ({ ...r, name: fixFormat(r.name) })),
    customFormats: Object.fromEntries(
      Object.entries(state.customFormats).map(([game, names]) => [game, [...new Set(names.map(fixFormat))]])
    )
  }
}
