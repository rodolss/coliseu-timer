import { describe, expect, test } from 'vitest'
import { FORMAT_RULES, ruleFor } from './format-rules'
import { effectiveRule, OFFICIAL_FORMATS } from './game-formats'
import { applyCommand } from './commands'
import { eventChampionshipInput } from './schedule'
import type { GameLogoId } from './game-logos'
import { defaultState, parseState } from './persistence'

let n = 0
const newId = () => `id${++n}`

describe('round rules of every official format', () => {
  test('every official format of every game has a rule', () => {
    for (const [game, formats] of Object.entries(OFFICIAL_FORMATS) as [GameLogoId, string[]][]) {
      for (const format of formats) expect(FORMAT_RULES[game][format], `${game} ${format}`).toBeDefined()
    }
  })

  test.each([
    ['magic', 'Standard', 50, 10, 'TEMPO! 5 TURNOS EXTRAS'],
    ['magic', 'Commander', 90, null, ''],
    ['pokemon', 'Standard', 50, 6, 'TEMPO! 3 TURNOS EXTRAS'],
    ['pokemon', 'Pré-release', 30, 6, 'TEMPO! 3 TURNOS EXTRAS'],
    ['one-piece', 'Standard', 35, 5, 'TEMPO! 3 TURNOS EXTRAS'],
    ['riftbound', 'Standard', 60, 6, 'TEMPO! 3 TURNOS EXTRAS'],
    ['yu-gi-oh', 'Advanced', 50, null, ''],
    ['lorcana', 'Standard', 50, 10, 'TEMPO! 5 TURNOS EXTRAS'],
    ['flesh-and-blood', 'Classic Constructed', 55, 3, 'TEMPO! 1 TURNO EXTRA'],
    ['flesh-and-blood', 'Blitz', 35, 3, 'TEMPO! 1 TURNO EXTRA'],
    ['star-wars-unlimited', 'Premier', 55, 5, 'TEMPO! TERMINEM O ROUND + 1 FASE DE AÇÃO'],
    ['star-wars-unlimited', 'Sealed', 25, 5, 'TEMPO! TERMINEM O ROUND + 1 FASE DE AÇÃO']
  ] as const)('%s %s: %i min, extra %s', (game, format, minutes, overtimeMinutes, endMessage) => {
    expect(ruleFor(game, format)).toEqual({ minutes, overtimeMinutes, endMessage })
  })

  test('formats you created have no rule (the preset values stay)', () => {
    expect(ruleFor('magic', 'Cube')).toBeNull()
    expect(ruleFor(null, 'Standard')).toBeNull()
  })
})

describe('presets follow the main format of each game', () => {
  test('a new install', () => {
    const p = Object.fromEntries(defaultState(newId).presets.map((x) => [x.name, x]))
    expect(p['MAGIC']).toMatchObject({ durationMs: 50 * 60000, overtimeEnabled: true, overtimeDurationMs: 10 * 60000, endMessage: 'TEMPO! 5 TURNOS EXTRAS' })
    expect(p['ONE PIECE']).toMatchObject({ durationMs: 35 * 60000, overtimeDurationMs: 5 * 60000, endMessage: 'TEMPO! 3 TURNOS EXTRAS' })
    expect(p['YU-GI-OH!']).toMatchObject({ durationMs: 50 * 60000, overtimeEnabled: false })
    expect(p['FLESH AND BLOOD']).toMatchObject({ durationMs: 55 * 60000, overtimeDurationMs: 3 * 60000 })
    expect(p['STAR WARS: UNLIMITED']).toMatchObject({ durationMs: 55 * 60000, overtimeDurationMs: 5 * 60000 })
    expect(defaultState(newId).settings.presetRulesVersion).toBe(2)
  })

  test('presets saved before are corrected once; renamed or new presets are left alone', () => {
    const old = JSON.parse(JSON.stringify(defaultState(newId)))
    old.settings.presetRulesVersion = 0
    old.presets[0].durationMs = 3000000
    old.presets[0].overtimeDurationMs = 300000
    old.presets[0].endMessage = 'TEMPO! 5 turnos extras'
    old.presets[2].name = 'ONE PIECE CASA'
    old.presets[2].durationMs = 99 * 60000
    const s = parseState(old, 0, newId)
    expect(s.presets[0]).toMatchObject({ durationMs: 50 * 60000, overtimeDurationMs: 10 * 60000, endMessage: 'TEMPO! 5 TURNOS EXTRAS' })
    expect(s.presets[2]!.durationMs).toBe(99 * 60000)
    expect(s.settings.presetRulesVersion).toBe(2)
  })
})

describe("the store's own times per format", () => {
  test('a changed official format wins over the official times, and goes back to them on reset', () => {
    let s = defaultState(newId)
    expect(effectiveRule(s, 'magic', 'Commander')).toMatchObject({ minutes: 90, overtimeMinutes: null })
    s = applyCommand(s, { type: 'format/setRule', game: 'magic', name: 'Commander', rule: { minutes: 120, overtimeMinutes: null, endMessage: '' } }, 0, newId)
    expect(effectiveRule(s, 'magic', 'Commander')).toMatchObject({ minutes: 120 })
    s = applyCommand(s, { type: 'format/resetRule', game: 'magic', name: 'Commander' }, 0, newId)
    expect(effectiveRule(s, 'magic', 'Commander')).toMatchObject({ minutes: 90 })
  })

  test('a format the store created has no times until it sets them; removing it drops them', () => {
    let s = defaultState(newId)
    s = applyCommand(s, { type: 'format/add', game: 'magic', name: 'Cube' }, 0, newId)
    expect(effectiveRule(s, 'magic', 'Cube')).toBeNull()
    s = applyCommand(s, { type: 'format/setRule', game: 'magic', name: 'Cube', rule: { minutes: 60, overtimeMinutes: 10, endMessage: 'TEMPO!' } }, 0, newId)
    expect(effectiveRule(s, 'magic', 'Cube')).toEqual({ minutes: 60, overtimeMinutes: 10, endMessage: 'TEMPO!' })
    s = applyCommand(s, { type: 'format/remove', game: 'magic', name: 'Cube' }, 0, newId)
    expect(effectiveRule(s, 'magic', 'Cube')).toBeNull()
  })

  test('nonsense times are refused, and the times survive a restart', () => {
    let s = defaultState(newId)
    const bad = applyCommand(s, { type: 'format/setRule', game: 'magic', name: 'Modern', rule: { minutes: 0, overtimeMinutes: null, endMessage: '' } }, 0, newId)
    expect(bad).toBe(s)
    s = applyCommand(s, { type: 'format/setRule', game: 'pokemon', name: 'Standard', rule: { minutes: 45, overtimeMinutes: 6, endMessage: 'TEMPO!' } }, 0, newId)
    expect(effectiveRule(parseState(JSON.parse(JSON.stringify(s)), 0, newId), 'pokemon', 'Standard')).toMatchObject({ minutes: 45 })
  })

  test("a calendar tournament takes the store's times for its format", () => {
    let s = defaultState(newId)
    s = applyCommand(s, { type: 'format/setRule', game: 'magic', name: 'Commander', rule: { minutes: 120, overtimeMinutes: null, endMessage: '' } }, 0, newId)
    const magic = s.presets.find((p) => p.name === 'MAGIC')!
    const event = { id: 'e', presetId: magic.id, name: 'Commander', date: '2026-12-05', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }
    expect(eventChampionshipInput(magic, event, s).durationMs).toBe(120 * 60000)
  })
})
