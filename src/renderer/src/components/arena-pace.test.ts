import { expect, test } from 'vitest'
import { Pace } from './arena-pace'

/** Pictures every `ms` for `long`; the moment it gives up, or null. */
const play = (pace: Pace, ms: number, long: number, from = 0): number | null => {
  for (let t = from; t < from + long; t += ms) if (pace.tick(t)) return t - from
  return null
}

test('a computer that keeps up is left alone', () => {
  expect(play(new Pace(), 1000 / 60, 60_000)).toBeNull()
  expect(play(new Pace(), 1000 / 50, 60_000)).toBeNull()
})

test('a slow one is found out in about three seconds', () => {
  expect(play(new Pace(), 1000 / 25, 10_000)).toBeLessThan(3500)
})

test('one hiccup, or a window that was covered, is not a slow computer', () => {
  const pace = new Pace()
  expect(play(pace, 1000 / 60, 3000)).toBeNull()
  expect(play(pace, 60, 1000, 3000)).toBeNull()
  expect(play(pace, 1000 / 60, 5000, 4000)).toBeNull()
  // Covered: one picture every two seconds.
  expect(play(new Pace(), 2000, 60_000)).toBeNull()
})
