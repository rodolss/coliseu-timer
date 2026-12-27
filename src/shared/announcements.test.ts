import { describe, expect, test } from 'vitest'
import { championshipInputFromPreset } from './commands'
import { applyClosing as applyCommand } from './test-start'
import type { AppState } from './model'
import { announcementFacts, checkinClosedSpeech, checkinOpenSpeech, reportSpeech, roundSpeech, speechesAhead, speechSsml, speechText } from './announcements'
import { defaultState } from './persistence'
import { openCheckins } from './schedule'
import { tickState } from './tick'

let n = 0
const newId = () => `id${++n}`
const MIN = 60_000
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime()

describe('what is said, per game', () => {
  test('a round starting: the game and format in English, the rest in Portuguese, a line of its own per game', () => {
    const s = roundSpeech('one-piece', 'Standard', 3, 5)
    expect(speechText(s)).toBe('One Piece Standard: rodada 3! Zarpando!')
    expect(s.filter((p) => p.en).map((p) => p.text)).toEqual(['One Piece', 'Standard'])
    expect(speechText(roundSpeech('yu-gi-oh', 'Advanced', 2, 4))).toBe("Yu-Gi-Oh! Advanced: rodada 2! It's time to duel!")
    expect(speechText(roundSpeech('magic', 'Commander', 2, 4))).toBe('Magic Commander: rodada 2! Boa partida!')
    expect(speechText(roundSpeech('magic', 'Commander', 4, 4))).toBe('Magic Commander: rodada final! Boa partida!')
    // One more round past the planned ones: its number, not "final" again.
    expect(speechText(roundSpeech('magic', 'Commander', 5, 4))).toBe('Magic Commander: rodada 5! Boa partida!')
  })

  test('check-in open and closed', () => {
    expect(speechText(checkinOpenSpeech('magic', 'Commander', '20:00', true))).toBe(
      'Check-in aberto para o Commander de Magic, às 20 horas! Façam o check-in pelo QR code na TV ou no balcão.'
    )
    expect(speechText(checkinOpenSpeech('pokemon', 'Standard', '19:30', false))).toBe(
      'Check-in aberto para o Standard de Pokémon, às 19 e 30! Façam o check-in no balcão.'
    )
    expect(speechText(checkinClosedSpeech('lorcana', 'Standard'))).toBe('Check-in encerrado para o Standard de Lorcana. O torneio vai começar!')
  })

  test('time is over: report the results', () => {
    expect(speechText(reportSpeech('flesh-and-blood'))).toBe('Flesh and Blood, fim do tempo! Reportem os resultados.')
  })

  test('a game without a logo says its format only, in Portuguese when it is not English', () => {
    expect(speechText(roundSpeech(null, 'Liga da casa', 1, 3))).toBe('Liga da casa: rodada 1! Boa partida!')
    expect(roundSpeech(null, 'Liga da casa', 1, 3).some((p) => p.en)).toBe(false)
  })

  test('SSML: Portuguese with Daniel, the English parts with an English voice', () => {
    const ssml = speechSsml(roundSpeech('one-piece', 'Standard', 3, 5))
    expect(ssml).toContain('<voice name="Microsoft Daniel">')
    expect(ssml).toContain('<voice name="Microsoft Mark">One Piece</voice>')
    expect(ssml).toContain('rodada 3! Zarpando!')
  })

  test('SSML escapes what could break it', () => {
    expect(speechSsml([{ text: 'A & B <c>' }])).toContain('A &amp; B &lt;c&gt;')
  })
})

describe('when it is said', () => {
  function withChampionship(over: Record<string, unknown> = {}): AppState {
    const base = defaultState(newId)
    const p = base.presets.find((x) => x.name === 'ONE PIECE')!
    return applyCommand(base, { type: 'championship/create', input: { ...championshipInputFromPreset(p), name: 'Standard', ...over } }, 0, newId)
  }
  const kinds = (s: AppState, now: number) => announcementFacts(s, now).map((f) => f.kind)

  test('a round is announced once it is started, once per round', () => {
    let s = withChampionship({ durationMs: 50 * MIN })
    const id = s.championships[0]!.id
    expect(kinds(s, 0)).toEqual([])
    s = applyCommand(s, { type: 'timer/toggle', id }, 1000, newId)
    const facts = announcementFacts(s, 2000)
    expect(facts.map((f) => [f.kind, f.key, f.championshipId])).toEqual([['round', `round:${id}:1`, id]])
    s = applyCommand(s, { type: 'championship/nextRound', id }, 3000, newId)
    expect(kinds(s, 4000)).toEqual([]) // round 2 waits for its start
  })

  test('time over: the report, after the alarm of that moment', () => {
    let s = withChampionship({ durationMs: MIN, overtimeEnabled: true, overtimeDurationMs: MIN })
    const id = s.championships[0]!.id
    s = applyCommand(s, { type: 'timer/toggle', id }, 0, newId)
    expect(announcementFacts(s, 90_000).some((f) => f.kind === 'report')).toBe(false) // in overtime
    const report = announcementFacts(tickState(s, 2 * MIN + 1000), 2 * MIN + 1000).find((f) => f.kind === 'report')!
    expect(report.afterAlarm).toBe(`${id}:final`)
  })

  test('with no overtime limit, the report comes when the round time is up', () => {
    let s = withChampionship({ durationMs: MIN, overtimeEnabled: false })
    const id = s.championships[0]!.id
    s = applyCommand(s, { type: 'timer/toggle', id }, 0, newId)
    expect(announcementFacts(s, MIN + 1000).find((f) => f.kind === 'report')?.afterAlarm).toBe(`${id}:timeUp`)
  })

  test('calendar check-in opens and closes', () => {
    const base = defaultState(newId)
    const magic = base.presets.find((p) => p.name === 'MAGIC')!
    let s = applyCommand(
      base,
      { type: 'schedule/add', event: { presetId: magic.id, name: 'Commander', date: '2026-11-27', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null } },
      0,
      newId
    )
    expect(kinds(s, at(27, 18))).toEqual([])
    s = openCheckins(s, at(27, 18, 30), newId)
    expect(kinds(s, at(27, 18, 31))).toEqual(['checkinOpen'])
    expect(kinds(s, at(27, 19, 1)).sort()).toEqual(['checkinClosed', 'checkinOpen'])
  })
})

test('the sentences to make ahead: rounds 1 to 10 (or the planned total) and the report, per championship', () => {
  const base = defaultState(newId)
  const p = base.presets.find((x) => x.name === 'MAGIC')!
  let s = applyCommand(base, { type: 'championship/create', input: { ...championshipInputFromPreset(p), name: 'Commander', totalRounds: 4 } }, 0, newId)
  s = applyCommand(s, { type: 'championship/create', input: { ...championshipInputFromPreset(p), name: 'Modern', totalRounds: 12 } }, 0, newId)
  const ahead = speechesAhead(s, 0)
  const commander = ahead.filter((x) => x.includes('Commander') && x.includes('rodada'))
  expect(commander).toHaveLength(10)
  expect(ahead.filter((x) => x.includes('Modern') && x.includes('rodada'))).toHaveLength(12)
  expect(ahead.some((x) => x.includes('Reportem os resultados.'))).toBe(true)
  expect(new Set(ahead).size).toBe(ahead.length) // each once
})
