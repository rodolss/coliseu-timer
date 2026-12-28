import { expect, test } from 'vitest'
import { INTRO_MS, newDraw, outAt } from '@shared/draw'
import { FLOOR, project, seatAt } from './arena-camera'
import { LOST_MS, type Show, ShowMotion } from './arena-shows'

const NOW = 1_790_000_000_000
const make = (show: Show, n: number, seconds: number) => {
  const ids = Array.from({ length: n }, (_, i) => `p${String(i).padStart(3, '0')}`)
  const draw = newDraw(ids, ids[Math.floor(n / 3)]!, seconds * 1000, NOW)
  return { draw, ids, motion: new ShowMotion(draw, show, ids) }
}
const SHOWS: Show[] = ['naval', 'race']

test('what the program draws falls where Blender drew it', () => {
  // Written by coliseu.py, naval-still.
  for (const [x, y, z, sx, sy] of [[0, 0, 0, 800, 489.1], [5, 0, 0, 1365.3, 489.1], [-3, 3, 0.5, 496.9, 225.9], [2, -3, 1, 1082.6, 719.3], [0, 5.5, 2, 800, -45.3]] as const) {
    const p = project(x, y, z)
    expect(p.x).toBeCloseTo(sx, 0)
    expect(p.y).toBeCloseTo(sy, 0)
  }
})

test.each(SHOWS.flatMap((s) => [[s, 2, 30], [s, 14, 30], [s, 14, 600], [s, 60, 60], [s, 108, 300]] as const))('%s with %i in %i s: everyone stays on the sand, with no jumps', (show, n, seconds) => {
  const { draw, ids, motion } = make(show, n, seconds)
  const end = NOW + draw.lengthMs + 5000
  // A stretch at the start, one in the middle and the end.
  for (const from of [NOW + INTRO_MS, NOW + draw.lengthMs / 2, end - 11_000]) {
    let before = new Map<string, { x: number; y: number }>()
    for (let t = from; t < Math.min(end, from + 9000); t += 50) {
      const places = new Map(ids.flatMap((id) => { const c = motion.craftAt(id, t); return c ? [[id, c] as const] : [] }))
      for (const [id, c] of places) {
        expect(Math.hypot(c.x / FLOOR.a, c.y / FLOOR.b)).toBeLessThan(0.97)
        expect(Number.isFinite(c.heading)).toBe(true)
        const was = before.get(id)
        if (was) expect(Math.hypot(c.x - was.x, c.y - was.y)).toBeLessThan(0.75)
      }
      before = places
    }
  }
})

test.each(SHOWS)('%s: whoever leaves goes down, then is gone; the winner is alone at the end', (show) => {
  const { draw, ids, motion } = make(show, 8, 40)
  const at = outAt(draw, 2)
  const id = draw.out[2]!
  expect(motion.craftAt(id, at - 100)!.lost).toBe(0)
  expect(motion.craftAt(id, at + 500)!.lost).toBeGreaterThan(0)
  expect(motion.craftAt(id, at + LOST_MS[show])).toBeNull()
  const over = NOW + draw.lengthMs + 1000
  expect(ids.filter((p) => motion.craftAt(p, over))).toEqual([draw.winner])
  expect(motion.craftAt(draw.winner, over)).toMatchObject({ winner: true })
})

test('the chariots go round the middle, never through it', () => {
  const { draw, ids, motion } = make('race', 14, 40)
  for (let t = NOW + INTRO_MS; t < NOW + draw.lengthMs + 4000; t += 40)
    for (const id of ids) {
      const c = motion.craftAt(id, t)
      if (c && Math.abs(c.x) < 2.4) expect(Math.abs(c.y)).toBeGreaterThan(0.4)
    }
})

test('two ships fire at each other, and only while both sail', () => {
  const { draw, motion } = make('naval', 10, 60)
  const shots = [0, 1, 2, 3, 4].flatMap((n) => motion.shots(n))
  expect(shots.length).toBeGreaterThan(10)
  for (const s of shots) for (const id of [s.from, s.to]) expect(motion.craftAt(id, s.at + s.ms)!.lost).toBe(0)
  expect(make('race', 10, 60).motion.shots(0)).toEqual([])
  expect(draw.out).toHaveLength(9)
})

test('each one out has a seat of its own, in view', () => {
  for (const total of [5, 24, 60, 107]) {
    const seats = Array.from({ length: total }, (_, n) => seatAt(n, total))
    expect(new Set(seats.map((s) => `${s.x.toFixed(2)} ${s.y.toFixed(2)}`)).size).toBe(total)
  }
})
