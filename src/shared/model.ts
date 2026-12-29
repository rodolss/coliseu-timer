import type { Draw, DrawKind } from './draw'
import type { Share } from './share'

import type { FormatRule } from './format-rules'
import type { PrizeConfig } from './prize'
import type { TimerState } from './timer'
import type { WidgetPlace } from './widget'

export type BuiltinSoundId = 'classic' | 'beep' | 'bell' | 'siren'

export type SoundRef = { kind: 'builtin'; id: BuiltinSoundId } | { kind: 'file'; file: string; label: string }

/** Settings shared by a preset and the championships created from it. */
export interface TimerConfig {
  durationMs: number
  overtimeEnabled: boolean
  overtimeDurationMs: number
  totalRounds: number
  /** Shown on the TV when the round time is up (during overtime, or at the end when there is none). */
  endMessage: string
  /** Shown on the TV when overtime is over. */
  finalMessage: string
  sound: SoundRef
  /** 0–1 */
  volume: number
  /** How many times the alarm sound plays when the round time is up (0 = silent). */
  alarmPlaysTimeUp: number
  /** How many times the alarm sound plays when overtime is over (0 = silent). */
  alarmPlaysFinal: number
  /** How the prizes are worked out (entry, pass-on, store share, fixed pot). */
  prize: PrizeConfig
}

export interface Preset extends TimerConfig {
  id: string
  name: string
  color: string
  image: string | null
}

export interface Championship extends TimerConfig {
  id: string
  presetId: string | null
  name: string
  color: string
  image: string | null
  round: number
  timer: TimerState
  pausedByPauseAll: boolean
  /** Shown in its slot besides the timer (up to two). Live windows are never saved. */
  shares: Share[]
  /** The organizer ended the tournament: the TV shows it ended (and any shared content). */
  ended: boolean
  /** When the organizer closed the registrations (epoch ms); null while open. The first start waits for it. */
  registrationClosedAt: number | null
  /** First time round 1 was started (epoch ms): the tournament's start. */
  startedAt: number | null
  /** When the organizer ended it (epoch ms). */
  endedAt: number | null
  /** This tournament's own check-in link (a weekly event gets a new one each week); '' = none. */
  checkinUrl?: string
  /** How many players checked in (asked when it starts), or null when not told. */
  players: number | null
  /** The first of its tables (two players to a table), asked when it starts; null when not told. */
  firstTable: number | null
  /** Until when the TV shows which tables it uses (epoch ms), set when they are told. */
  tablesUntil: number | null
  /** The last draw among its players. */
  draw?: Draw
  /** Players already drawn, in order: they are not drawn again. */
  drawn?: string[]
}

/** A tournament that was ended: kept to forecast how long the next ones will take. */
export interface Player {
  id: string
  name: string
  phone: string
  /** Other names or IDs the game sites know this player by. */
  aliases: string[]
}

export interface RosterEntry {
  playerId: string
  /** When the registration was marked as paid, or null. */
  paidAt: number | null
  /** When the store marked that the player signed up in the tournament's official app (read the QR code). Only for its own control. */
  signedUpAt?: number | null
}

export interface Roster {
  /** The championship's id. */
  id: string
  name: string
  /** The game's name, as reports group it. */
  game: string
  createdAt: number
  /** Registration price in reais; null when not told. */
  fee: number | null
  entries: RosterEntry[]
  /** When the tournament was called off before starting: nobody owes it, and who had paid gets it back. */
  cancelledAt?: number
}

export interface TournamentRecord {
  /** Its registration list, when it had one. */
  rosterId?: string
  id: string
  /** The format, as named on the championship (e.g. Standard). */
  name: string
  /** The game (logo id), or null for a game without a logo. */
  game: string | null
  /** Rounds played. */
  rounds: number
  startedAt: number
  endedAt: number
  durationMs: number
  /** How many players it had, or null when not told. */
  players: number | null
}

/** A tournament on the store's calendar. */
export interface ScheduledEvent {
  id: string
  /** The preset its championship is made from (game, logo, color, rounds, times). */
  presetId: string | null
  /** The format / title (e.g. Commander), the championship's name. */
  name: string
  /** Local date, YYYY-MM-DD (the first one, for a weekly event). */
  date: string
  /** Local time, HH:MM. */
  startTime: string
  /** Check-in opens this many minutes before the start. */
  checkinMinutes: number
  /** Free text shown on the board (prizes, links). */
  note: string
  /** Entry fee in cents; null = not shown, 0 = free. */
  priceCents: number | null
  /** Repeats from `date` (every week unless `repeat` says otherwise). */
  weekly: boolean
  /** How a repeating event repeats: every week (the default), every other week, or on the same weekday of the month (the 1st Saturday, ...; the 5th = the last). */
  repeat?: 'weekly' | 'biweekly' | 'monthly'
  /** Last date of a weekly event (YYYY-MM-DD), or null for no end. */
  until: string | null
  /** A big one-off tournament, highlighted on the board (never a weekly one). */
  featured?: boolean
  /** Where players check in (a QR code on the TVs while check-in is open); '' = the store's link. */
  checkinUrl?: string
}

export type TvLayout = 1 | 2 | 3 | 4

/** Degrees the program turns the TV picture (clockwise), without changing Windows. */
export type TvRotation = 0 | 90 | 180 | 270

export interface DisplayRef {
  id: number
  label: string
  width: number
  height: number
}

export interface Tv {
  /** Shared on the whole screen (up to two), until removed. Live windows are never saved. */
  shares: Share[]
  id: string
  name: string
  display: DisplayRef | null
  layout: TvLayout
  /** Championship ids; length always equals `layout`. */
  slots: (string | null)[]
  message: string
  alarmOnTv: boolean
  /** The operator freed this TV's screen: its window no longer stays above other windows. Reset on restart. */
  released: boolean
  rotation: TvRotation
  /** '' = Windows default output */
  audioDeviceId: string
  /** While its tournaments are on, the TV also shows the calendar slides between the timers. */
  slideshow: boolean
  /** On a TV without timers (and in its slideshow): today's tournaments. Off with showUpcoming too: only the logo and clock. */
  showToday: boolean
  /** On a TV without timers (and in its slideshow): the tournaments of the next days. */
  showUpcoming: boolean
  /** In the slideshow: a screen of its own for each featured tournament coming up (big, animated). */
  showFeatured: boolean
}

export interface Settings {
  /** Alarm repeats chosen for every game (each model and tournament can still have its own). */
  alarmPlaysTimeUp: number
  alarmPlaysFinal: number
  alarmSound: SoundRef
  alarmVolume: number
  openAtLogin: boolean
  panelAudioDeviceId: string
  testMode: boolean
  /** The shipped game logos were added to the presets (done once, so deleted games stay deleted). */
  gameLogosAdded: boolean
  /** Version of the round rules applied to the shipped presets (to correct older saved presets once). */
  presetRulesVersion: number
  /** Screens whose TV the user removed: they are not turned into a TV again automatically. */
  ignoredDisplayIds: number[]
  /** Usual time between rounds (results, pairings), used to forecast when there is no history. */
  roundBreakMs: number
  /** The store's name, shown on the TVs and the panel. */
  storeName: string
  /** The store's own logo (a media file), or null for the Coliseu logo. */
  storeLogo: string | null
  /** The store's usual check-in link, used when a tournament has none ('' = none). */
  checkinUrl: string
  /** Spoken announcements: a round starting, check-in opening and closing, time over. */
  voiceAnnouncements: boolean
  /** The panel does not show the card of the computer's own screen (its TV keeps working). */
  hideMainTv: boolean
  /** The mouse stays on the computer's own (main) screen while the program runs, so it never wanders onto a TV. */
  lockMouse: boolean
  /** A small always-on-top timer on the desktop, above the Windows clock, while the panel is not in front. */
  showWidget: boolean
  /** How long the last draw among the players took, for the next one (ms). */
  drawMs: number
  /** What the last draw looked like, for the next one. */
  drawKind: DrawKind
  /** How loud its sounds are, from 0 (silent) to 1. */
  drawVolume: number
  /** Where the organizer dragged the widget to (null = its usual corner, above the clock). */
  widgetPlace: WidgetPlace | null
  /** The version whose patch notes the operator has seen ('' = none yet). */
  lastSeenVersion: string
  /** How many players the store seats at once (two to a table): no tournament's tables go past it. */
  storeCapacity: number
  /** Modo leve: the TVs and the widget drop their decorative animations, to use far less memory. */
  liteMode: boolean
}

export interface AppState {
  version: 1
  presets: Preset[]
  championships: Championship[]
  tvs: Tv[]
  settings: Settings
  /** Tournament formats you created, per game (a game id, or "outros"). */
  customFormats: Record<string, string[]>
  /**
   * The store's own times per format (game key → format → rule): an official format it changed, or
   * one it created. They win over the official values, which a later version may correct.
   */
  formatRules: Record<string, Record<string, FormatRule>>
  /** Ended tournaments, newest last. */
  history: TournamentRecord[]
  /** Everyone who ever registered. */
  players: Player[]
  /** The registration list of each tournament; kept when the tournament leaves the panel. */
  rosters: Roster[]
  /** The store's calendar of tournaments. */
  schedule: ScheduledEvent[]
  /** Championship made for each event date when its check-in opened (`<event id>@<date>` → id). */
  scheduleLinks: Record<string, string>
}

export type NewId = () => string
