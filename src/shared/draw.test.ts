import { describe, expect, test } from 'vitest'
import { applyCommand } from './commands'
import { ARENA_MS, DRAW_ON_TV_MS, drawOnTv, drawPool, isFighting, pickOne } from './draw'
import type { AppState } from './model'
import { defaultState, parseState } from './persistence'

const NOW = 1_000_000
let seq = 0
const newId = () => `x${++seq}`

/** A tournament under way with three players. */
function playing(startedAt: number | null = NOW): AppState {
  const base = defaultState(newId)
  const { id: presetId, ...input } = base.presets[0]!
  const s = applyCommand(base, { type: 'championship/create', input: { ...input, presetId, round: 1 } as never }, NOW, newId)
  const id = s.championships[0]!.id
  const listed = applyCommand(s, { type: 'roster/add', id, people: ['Ana', 'Bruno', 'Caio'].map((name) => ({ name, phone: '', alias: '' })) as never }, NOW, newId)
  return { ...listed, championships: listed.championships.map((c) => ({ ...c, startedAt })) }
}
const only = (s: AppState) => s.championships[0]!
const ids = (s: AppState) => s.rosters[0]!.entries.map((e) => e.playerId)

describe('a draw among the players', () => {
  test('puts the winner on the TVs for a while, the arena first', () => {
    const s = playing()
    const next = applyCommand(s, { type: 'draw/start', id: only(s).id, winner: ids(s)[1]! }, NOW, newId)
    const draw = drawOnTv(only(next), NOW)!
    expect(draw).toEqual({ winner: ids(s)[1], at: NOW, until: NOW + DRAW_ON_TV_MS })
    expect(isFighting(draw, NOW + ARENA_MS - 1)).toBe(true)
    expect(isFighting(draw, NOW + ARENA_MS)).toBe(false)
    expect(drawOnTv(only(next), NOW + DRAW_ON_TV_MS)).toBeNull()
  })

  test('whoever was drawn is not drawn again, until everyone goes back in', () => {
    const s = playing()
    const id = only(s).id
    const [ana, bruno, caio] = ids(s) as [string, string, string]
    const one = applyCommand(s, { type: 'draw/start', id, winner: bruno }, NOW, newId)
    expect(drawPool(only(one), one.rosters[0])).toEqual([ana, caio])
    expect(applyCommand(one, { type: 'draw/start', id, winner: bruno }, NOW + 1, newId).championships).toEqual(one.championships)
    const reset = applyCommand(one, { type: 'draw/reset', id }, NOW, newId)
    expect(drawPool(only(reset), reset.rosters[0])).toEqual([ana, bruno, caio])
  })

  test('only after the tournament starts, and only someone on its list', () => {
    const early = playing(null)
    expect(only(applyCommand(early, { type: 'draw/start', id: only(early).id, winner: ids(early)[0]! }, NOW, newId)).draw).toBeUndefined()
    const s = playing()
    expect(only(applyCommand(s, { type: 'draw/start', id: only(s).id, winner: 'outro' }, NOW, newId)).draw).toBeUndefined()
  })

  test('can leave the TVs before its time, and is kept when the program restarts', () => {
    const s = playing()
    const id = only(s).id
    const next = applyCommand(s, { type: 'draw/start', id, winner: ids(s)[0]! }, NOW, newId)
    expect(drawOnTv(only(applyCommand(next, { type: 'draw/stop', id }, NOW + 5, newId)), NOW + 5)).toBeNull()
    const loaded = only(parseState(JSON.parse(JSON.stringify(next)), NOW, newId))
    expect(loaded.draw).toEqual(only(next).draw)
    expect(loaded.drawn).toEqual([ids(s)[0]])
  })

  test('gives everyone the same chance', () => {
    expect(pickOne([], () => 0)).toBeNull()
    expect([0, 1, 2, 3].map((n) => pickOne(['a', 'b', 'c'], () => n))).toEqual(['a', 'b', 'c', 'a'])
    // 2^32 - 1 is past the last multiple of 3: it would favour "a", so another number is taken.
    const numbers = [2 ** 32 - 1, 2]
    expect(pickOne(['a', 'b', 'c'], () => numbers.shift()!)).toBe('c')
  })
})
