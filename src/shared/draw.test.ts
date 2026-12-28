import { describe, expect, test } from 'vitest'
import { applyCommand, championshipInputFromPreset, type Command } from './commands'
import { drawCues, drawOnTv, drawPool, fightAt, FINALE_MS, INTRO_MS, isFighting, MAX_DRAW_MS, MIN_DRAW_MS, newDraw, outAt, pickOne } from './draw'
import type { AppState } from './model'
import { defaultState, parseState } from './persistence'

const NOW = 1_000_000
const MIN = 60_000
let seq = 0
const newId = () => `x${++seq}`
const run = (s: AppState, cmd: Command, now = NOW) => applyCommand(s, cmd, now, newId)

/** A tournament under way with three players. */
function playing(startedAt: number | null = NOW): AppState {
  const base = defaultState(newId)
  const s = run(base, { type: 'championship/create', input: championshipInputFromPreset(base.presets[0]!) })
  const listed = run(s, { type: 'roster/add', id: s.championships[0]!.id, people: ['Ana', 'Bruno', 'Caio'].map((name) => ({ name })) })
  return { ...listed, championships: listed.championships.map((c) => ({ ...c, startedAt })) }
}
const only = (s: AppState) => s.championships[0]!
const ids = (s: AppState) => s.rosters[0]!.entries.map((e) => e.playerId)
const start = (s: AppState, n: number, lengthMs = MIN, now = NOW) => run(s, { type: 'draw/start', id: only(s).id, winner: ids(s)[n]!, lengthMs }, now)

describe('a draw among the players', () => {
  test('tells the winner after the time chosen, and stays on the TVs a little longer', () => {
    const s = playing()
    const next = start(s, 1, 30 * MIN)
    const draw = drawOnTv(only(next), NOW)!
    expect(draw).toMatchObject({ winner: ids(s)[1], at: NOW, lengthMs: 30 * MIN })
    expect([...draw.out].sort()).toEqual([ids(s)[0], ids(s)[2]].sort())
    expect(isFighting(draw, NOW + 30 * MIN - 1)).toBe(true)
    expect(isFighting(draw, NOW + 30 * MIN)).toBe(false)
    expect(drawOnTv(only(next), NOW + 31 * MIN - 1)).not.toBeNull()
    expect(drawOnTv(only(next), NOW + 31 * MIN)).toBeNull()
    // The next one starts with the same time.
    expect(next.settings.drawMs).toBe(30 * MIN)
  })

  test('the time has limits', () => {
    expect(newDraw(['a', 'b'], 'a', 1, NOW).lengthMs).toBe(MIN_DRAW_MS)
    expect(newDraw(['a', 'b'], 'a', 1e12, NOW).lengthMs).toBe(MAX_DRAW_MS)
  })

  test('whoever was drawn is not drawn again, until everyone goes back in', () => {
    const s = playing()
    const [ana, bruno, caio] = ids(s) as [string, string, string]
    const one = start(s, 1)
    expect(drawPool(only(one), one.rosters[0])).toEqual([ana, caio])
    // Nor is there another while this one goes on.
    expect(start(one, 0).championships).toEqual(one.championships)
    expect(start(one, 1, MIN, NOW + 2 * MIN).championships).toEqual(one.championships)
    expect(only(start(one, 0, MIN, NOW + 2 * MIN)).drawn).toEqual([bruno, ana])
    expect(drawPool(only(run(one, { type: 'draw/reset', id: only(s).id })), one.rosters[0])).toEqual([ana, bruno, caio])
  })

  test('only after the tournament starts, and only someone on its list', () => {
    expect(only(start(playing(null), 0)).draw).toBeUndefined()
    const s = playing()
    expect(only(run(s, { type: 'draw/start', id: only(s).id, winner: 'outro', lengthMs: MIN })).draw).toBeUndefined()
  })

  test('cancelled before the winner is told, it never happened; after that it just leaves the TVs', () => {
    const s = playing()
    const next = start(s, 0)
    const cancelled = only(run(next, { type: 'draw/stop', id: only(s).id }, NOW + 5))
    expect(cancelled.draw).toBeUndefined()
    expect(cancelled.drawn).toEqual([])
    const after = only(run(next, { type: 'draw/stop', id: only(s).id }, NOW + MIN))
    expect(drawOnTv(after, NOW + MIN)).toBeNull()
    expect(after.drawn).toEqual([ids(s)[0]])
  })

  test('can be told sooner, when the break ends early', () => {
    const next = start(playing(), 0, 30 * MIN)
    const now = NOW + 10 * MIN
    const draw = only(run(next, { type: 'draw/finish', id: only(next).id }, now)).draw!
    expect(draw.lengthMs).toBe(10 * MIN + 6000)
    expect(isFighting(draw, now)).toBe(true)
    // With only seconds left there is nothing to hurry.
    expect(only(run(next, { type: 'draw/finish', id: only(next).id }, NOW + 30 * MIN - 1000)).draw).toEqual(only(next).draw)
  })

  test('goes on after the program restarts', () => {
    const next = start(playing(), 0, 10 * MIN)
    const loaded = parseState(JSON.parse(JSON.stringify(next)), NOW, newId)
    expect(only(loaded).draw).toEqual(only(next).draw)
    expect(only(loaded).drawn).toEqual(only(next).drawn)
    expect(loaded.settings.drawMs).toBe(10 * MIN)
  })

  test('gives everyone the same chance', () => {
    expect(pickOne([], () => 0)).toBeNull()
    expect([0, 1, 2, 3].map((n) => pickOne(['a', 'b', 'c'], () => n))).toEqual(['a', 'b', 'c', 'a'])
    // 2^32 - 1 is past the last multiple of 3: it would favour "a", so another number is taken.
    const numbers = [2 ** 32 - 1, 2]
    expect(pickOne(['a', 'b', 'c'], () => numbers.shift()!)).toBe('c')
  })
})

describe('the fight', () => {
  const pool = Array.from({ length: 14 }, (_, i) => `p${i}`)

  test('they leave one by one, evenly, the last just before the winner is told', () => {
    const d = newDraw(pool, 'p3', 30 * MIN, NOW)
    expect(outAt(d, 12)).toBeCloseTo(NOW + 30 * MIN - FINALE_MS)
    expect(fightAt(d, NOW).gone).toBe(0)
    d.out.forEach((_, i) => {
      expect(fightAt(d, outAt(d, i) - 1).gone).toBe(i)
      expect(fightAt(d, outAt(d, i) + 1).gone).toBe(i + 1)
    })
    // In a long break there is always a duel going on, about every six seconds another.
    expect(fightAt(d, NOW + INTRO_MS + 60_000).beat).toBeGreaterThanOrEqual(9)
  })

  test('whoever leaves was in the middle right before, and nobody fights after leaving', () => {
    for (const lengthMs of [30_000, 5 * MIN]) {
      const d = newDraw(pool, 'p3', lengthMs, NOW)
      d.out.forEach((id, i) => expect(fightAt(d, outAt(d, i) - 1).duel).toContain(id))
      for (let t = NOW + INTRO_MS; t < NOW + lengthMs - FINALE_MS - 1; t += 700) {
        const f = fightAt(d, t)
        expect(new Set(f.duel).size).toBe(2)
        for (const id of f.duel!) expect(d.out.slice(0, f.gone)).not.toContain(id)
      }
    }
  })

  test('with a crowd and little time, all fight at once', () => {
    const d = newDraw(Array.from({ length: 108 }, (_, i) => `p${i}`), 'p3', 30_000, NOW)
    expect(fightAt(d, NOW + 15_000).duel).toBeNull()
    expect(fightAt(d, NOW + 15_000).gone).toBeGreaterThan(20)
  })

  test('one player alone wins without a fight', () => {
    expect(fightAt(newDraw(['a'], 'a', 30_000, NOW), NOW + 20_000)).toEqual({ beat: -1, gone: 0, duel: null })
  })
})

describe('the sounds of the fight', () => {
  const pool = Array.from({ length: 14 }, (_, i) => `p${i}`)
  /** Everything heard, asked for in small steps as the program does. */
  const heard = (d: ReturnType<typeof newDraw>, step = 250) => {
    const all = []
    for (let t = d.at; t < d.until; t += step) all.push(...drawCues(d, t, t + step))
    return all
  }
  const count = (list: { sound: string }[], sound: string) => list.filter((c) => c.sound === sound).length

  test('the entrance, the horns, each one leaving, the drums and the winner, each at its time and once', () => {
    const d = newDraw(pool, 'p3', 5 * MIN, NOW)
    const all = heard(d)
    expect(all.filter((c) => c.sound === 'out').map((c) => c.at)).toEqual(d.out.map((_, i) => outAt(d, i)))
    for (const once of ['march', 'horns', 'drums', 'winner']) expect(count(all, once)).toBe(1)
    expect(all.at(-1)).toMatchObject({ sound: 'winner', at: NOW + 5 * MIN })
    // A duel about every six seconds, and never one after the last left.
    expect(count(all, 'clash')).toBeGreaterThan(35)
    expect(count(all, 'clash')).toBeLessThan(60)
    expect(Math.max(...all.filter((c) => c.sound === 'clash').map((c) => c.at))).toBeLessThan(outAt(d, 12))
  })

  test('with a crowd leaving together, not one sound over the other', () => {
    const d = newDraw(Array.from({ length: 108 }, (_, i) => `p${i}`), 'p3', 20_000, NOW)
    expect(count(drawCues(d, NOW + 10_000, NOW + 10_400), 'out')).toBe(1)
  })

  test('one player alone: no fight to hear', () => {
    expect(heard(newDraw(['a'], 'a', 20_000, NOW)).map((c) => c.sound)).toEqual(['march', 'horns', 'drums', 'winner'])
  })
})

test('how the draw looks is kept with it and for the next one; an unknown look is the battle', () => {
  const s = defaultState(newId)
  expect(s.settings.drawKind).toBe('battle')
  expect(newDraw(['a', 'b'], 'a', MIN, NOW)).not.toHaveProperty('kind')
  const d = newDraw(['a', 'b'], 'a', MIN, NOW, 'race')
  expect(d.kind).toBe('race')
  // The same ones leave, in the same order, whatever it looks like.
  expect(d.out).toEqual(newDraw(['a', 'b'], 'a', MIN, NOW).out)
  const back = parseState({ ...s, settings: { ...s.settings, drawKind: 'naval' } }, NOW, newId)
  expect(back.settings.drawKind).toBe('naval')
  expect(parseState({ ...s, settings: { ...s.settings, drawKind: 'chess' } }, NOW, newId).settings.drawKind).toBe('battle')
})
