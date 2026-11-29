import { alarmPhase } from './alarms'
import { gameOf } from './game-formats'
import type { GameLogoId } from './game-logos'
import type { AppState } from './model'
import { checkinLink, todayBoard } from './schedule'

/**
 * Spoken announcements: a round starting, check-in opening and closing, and "report the results"
 * when time is over. They are said in Portuguese by Windows' Daniel voice; English words (game
 * and format names, "check-in") by an English voice, so they sound right.
 */

/** A piece of a sentence; `en` pieces are said by the English voice. */
export interface Speech {
  text: string
  en?: boolean
}

const PT_VOICE = 'Microsoft Daniel'
const EN_VOICE = 'Microsoft Mark'

/** How each game is named aloud, and its own line when a round starts. */
const GAMES: Record<GameLogoId, { name: string; cheer: Speech[] }> = {
  magic: { name: 'Magic', cheer: [{ text: 'Boa partida!' }] },
  'one-piece': { name: 'One Piece', cheer: [{ text: 'Zarpando!' }] },
  pokemon: { name: 'Pokémon', cheer: [{ text: 'Escolham seus ' }, { text: 'Pokémon', en: true }, { text: ' e boa batalha!' }] },
  riftbound: { name: 'Riftbound', cheer: [{ text: 'Boa sorte, invocadores!' }] },
  'yu-gi-oh': { name: 'Yu-Gi-Oh!', cheer: [{ text: "It's time to duel!", en: true }] },
  lorcana: { name: 'Lorcana', cheer: [{ text: 'Boa sorte, ' }, { text: 'Illumineers', en: true }, { text: '!' }] },
  'flesh-and-blood': { name: 'Flesh and Blood', cheer: [{ text: 'Heróis, à arena!' }] },
  'star-wars-unlimited': { name: 'Star Wars Unlimited', cheer: [{ text: 'Que a Força esteja com vocês!' }] }
}

/** Format names said in English (as players say them), with the store's spelling fixed. */
const ENGLISH_FORMATS: Record<string, string> = {
  standart: 'Standard',
  standard: 'Standard',
  'pré-release': 'Pre-release',
  'pre-release': 'Pre-release'
}
const ENGLISH_WORDS = /^(pioneer|modern|legacy|vintage|pauper|commander|draft|sealed|expanded|extra regulation|2v2|advanced|genesys|traditional|speed duel|infinity|pack rush|classic constructed|silver age|living legend|blitz|commoner|ultimate pit fight|premier|eternal|twin suns)$/i

function formatSpeech(format: string): Speech {
  const name = format.trim()
  const fixed = ENGLISH_FORMATS[name.toLowerCase()]
  if (fixed) return { text: fixed, en: true }
  return ENGLISH_WORDS.test(name) ? { text: name, en: true } : { text: name }
}

/** "One Piece Standard" (game, then format); just the format for a game without a logo. */
function title(game: GameLogoId | null, format: string): Speech[] {
  const f = formatSpeech(format)
  return game ? [{ text: GAMES[game].name, en: true }, { text: ' ' }, f] : [f]
}

/** "20:00" → "20 horas", "19:30" → "19 e 30". */
function timeAloud(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return m ? `${h} e ${String(m).padStart(2, '0')}` : `${h} horas`
}

export function roundSpeech(game: GameLogoId | null, format: string, round: number, total: number): Speech[] {
  // The last planned round is "final"; one more past it says its number.
  const label = round === total ? 'rodada final' : `rodada ${round}`
  const cheer = game ? GAMES[game].cheer : [{ text: 'Boa partida!' }]
  return [...title(game, format), { text: `: ${label}! ` }, ...cheer]
}

export function checkinOpenSpeech(game: GameLogoId | null, format: string, startTime: string, withQr: boolean): Speech[] {
  const of = game ? [{ text: ' de ' }, { text: GAMES[game].name, en: true }] : []
  return [
    { text: 'Check-in', en: true },
    { text: ' aberto para o ' },
    formatSpeech(format),
    ...of,
    { text: `, às ${timeAloud(startTime)}! Façam o ` },
    { text: 'check-in', en: true },
    ...(withQr ? [{ text: ' pelo ' }, { text: 'QR code', en: true }, { text: ' na TV ou no balcão.' }] : [{ text: ' no balcão.' }])
  ]
}

export function checkinClosedSpeech(game: GameLogoId | null, format: string): Speech[] {
  const of = game ? [{ text: ' de ' }, { text: GAMES[game].name, en: true }] : []
  return [{ text: 'Check-in', en: true }, { text: ' encerrado para o ' }, formatSpeech(format), ...of, { text: '. O torneio vai começar!' }]
}

export function reportSpeech(game: GameLogoId | null): Speech[] {
  return [...(game ? [{ text: GAMES[game].name, en: true }] : [{ text: 'Atenção' }]), { text: ', fim do tempo! Reportem os resultados.' }]
}

/** The words, as they read. */
export function speechText(speech: Speech[]): string {
  return speech.map((p) => p.text).join('')
}

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** SSML for Windows' voices: Daniel for Portuguese, the English voice for the English parts. */
export function speechSsml(speech: Speech[]): string {
  const body = speech.map((p) => (p.en ? `<voice name="${EN_VOICE}">${escapeXml(p.text)}</voice>` : escapeXml(p.text))).join('')
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR"><voice name="${PT_VOICE}">${body}</voice></speak>`
}

export type AnnouncementKind = 'round' | 'checkinOpen' | 'checkinClosed' | 'report'

/** Something worth announcing that is true now; each is said once, when it first becomes true. */
export interface AnnouncementFact {
  key: string
  kind: AnnouncementKind
  /** The championship it is about (it plays where that championship's alarm plays); null = the panel only. */
  championshipId: string | null
  speech: Speech[]
  /** Say it after this alarm moment has finished sounding (`<id>:timeUp|final`). */
  afterAlarm?: string
  volume: number
}

/**
 * Everything announceable right now. A window says the ones it had not seen before: a round once
 * started, check-in open, check-in closed (start time reached), and time over (report).
 */
export function announcementFacts(state: AppState, now: number): AnnouncementFact[] {
  const facts: AnnouncementFact[] = []
  for (const c of state.championships) {
    if (c.ended) continue
    const game = gameOf(c)
    if (c.timer.status !== 'ready') {
      facts.push({ key: `round:${c.id}:${c.round}`, kind: 'round', championshipId: c.id, speech: roundSpeech(game, c.name, c.round, c.totalRounds), volume: c.volume })
    }
    const phase = alarmPhase(c, now)
    // Time is over: overtime ended, or the round time with no overtime to play (none, or 0 min).
    const realOvertime = c.timer.overtimeEnabled && c.timer.overtimeDurationMs > 0
    const over = phase === 'final' || (phase === 'timeUp' && !realOvertime)
    if (over) {
      facts.push({ key: `report:${c.id}:${c.round}`, kind: 'report', championshipId: c.id, speech: reportSpeech(game), afterAlarm: `${c.id}:${phase}`, volume: c.volume })
    }
  }
  for (const entry of todayBoard(state, now)) {
    if (entry.manual || entry.status !== 'checkin') continue
    const preset = state.presets.find((p) => p.id === entry.event.presetId)
    const game = preset ? gameOf(preset) : null
    const championshipId = entry.championship?.id ?? null
    const volume = entry.championship?.volume ?? 1
    facts.push({
      key: `checkinOpen:${entry.key}`,
      kind: 'checkinOpen',
      championshipId,
      speech: checkinOpenSpeech(game, entry.event.name, entry.event.startTime, checkinLink(state, entry) !== null),
      volume
    })
    if (now >= entry.startAt) {
      facts.push({ key: `checkinClosed:${entry.key}`, kind: 'checkinClosed', championshipId, speech: checkinClosedSpeech(game, entry.event.name), volume })
    }
  }
  return facts
}

/** Rounds whose sentence is made ahead for each championship, at least (or up to its planned total). */
const ROUNDS_AHEAD = 10

/**
 * The sentences worth making before they are needed, so they are said the moment it happens:
 * each championship's rounds (1 to 10, or its planned total) and its "report the results", and
 * today's check-ins. Each SSML once.
 */
export function speechesAhead(state: AppState, now: number): string[] {
  const out = new Set<string>()
  for (const c of state.championships) {
    if (c.ended) continue
    const game = gameOf(c)
    for (let round = 1; round <= Math.max(ROUNDS_AHEAD, c.totalRounds); round++) {
      out.add(speechSsml(roundSpeech(game, c.name, round, c.totalRounds)))
    }
    out.add(speechSsml(reportSpeech(game)))
  }
  for (const entry of todayBoard(state, now)) {
    if (entry.manual) continue
    const preset = state.presets.find((p) => p.id === entry.event.presetId)
    const game = preset ? gameOf(preset) : null
    out.add(speechSsml(checkinOpenSpeech(game, entry.event.name, entry.event.startTime, checkinLink(state, entry) !== null)))
    out.add(speechSsml(checkinClosedSpeech(game, entry.event.name)))
  }
  return [...out]
}
