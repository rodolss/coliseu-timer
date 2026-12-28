import { expect, test } from 'vitest'
import { DUELS, FRAMES, frameKeys, pathKeys, THROWN, TRICKS, TRIUMPH, type Move } from './arena-moves'

const all: [string, Move][] = [...DUELS.flatMap(([a, b], i) => [[`duelo ${i} a`, a], [`duelo ${i} b`, b]] as [string, Move][]), ...TRICKS.map((m, i) => [`truque ${i}`, m] as [string, Move]), ['eliminado', THROWN], ['vencedor', TRIUMPH]]

test.each(all)('%s starts and ends standing in place, in order', (_, m) => {
  for (const [at, x, y, turned] of [m.path[0]!, m.path.at(-1)!]) {
    expect([0, 1]).toContain(at)
    expect([x, y, !!turned]).toEqual([0, 0, false])
  }
  for (const keys of [frameKeys(m), pathKeys(m)]) {
    const offsets = keys.map((k) => k.offset as number)
    expect(offsets[0]).toBe(0)
    expect(offsets.at(-1)).toBe(1)
    expect([...offsets].sort((a, b) => a - b)).toEqual(offsets)
  }
})

test('only pictures that exist are shown', () => {
  for (const [, m] of all)
    for (const k of frameKeys(m)) {
      const frame = (parseFloat(k.backgroundPositionX as string) / 100) * (FRAMES - 1)
      expect(Math.abs(frame - Math.round(frame))).toBeLessThan(0.01)
      expect(Math.round(frame)).toBeGreaterThanOrEqual(0)
      expect(Math.round(frame)).toBeLessThan(FRAMES)
    }
})
