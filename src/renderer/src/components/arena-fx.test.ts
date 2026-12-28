import { expect, test, vi } from 'vitest'
import { type Burst, cameraAt, drawBurst, duelBursts, lifeOf, moveBursts, runBursts, type Stage, thrownBursts } from './arena-fx'
import { DUELS, TRICKS, TRIUMPH } from './arena-moves'

const stage = (extra: Partial<Stage> = {}): Stage => ({ x: 800, y: 500, size: 1, left: false, ms: 3000, delay: 500, times: 1, seed: 7, ...extra })
const pair = (times = 1) => [stage({ x: 740, times }), stage({ x: 860, left: true, times })] as const

test.each(DUELS.map((d, i) => [i, d] as const))('duel %i: blows are seen, between the two and while it lasts', (_, duel) => {
  const list = duelBursts(duel, pair())
  expect(list.length).toBeGreaterThanOrEqual(2)
  for (const b of list) {
    expect(b.at).toBeGreaterThanOrEqual(500)
    expect(b.at).toBeLessThan(3500)
    expect(b.x).toBeGreaterThan(450)
    expect(b.x).toBeLessThan(1150)
    expect(b.y).toBeLessThan(500)
  }
})

test('blades that strike at once meet half way, in the air', () => {
  const clang = duelBursts(DUELS[4]!, pair()).find((b) => b.kind === 'clang')!
  expect(clang.x).toBeCloseTo(800, -1)
  expect(clang.y).toBeLessThan(400)
})

test('a duel fought twice strikes twice', () => {
  expect(duelBursts(DUELS[0]!, pair(2))).toHaveLength(duelBursts(DUELS[0]!, pair()).length * 2)
})

test('a flip raises dust when it leaves the ground and when it lands, at the feet', () => {
  const list = moveBursts(TRICKS[0]!, stage())
  expect(list.map((b) => b.kind)).toEqual(['dust', 'land'])
  expect(list.every((b) => b.y === 500)).toBe(true)
  expect(moveBursts(TRIUMPH, stage()).map((b) => b.kind)).toEqual(expect.arrayContaining(['land', 'swirl', 'slash']))
})

test('a run leaves dust from one place to the other; standing still, none', () => {
  const list = runBursts({ x: 100, y: 100 }, { x: 300, y: 100 }, 1500, 1, 1)
  expect(list.every((b) => b.x >= 100 && b.x <= 300 && b.dir === 1)).toBe(true)
  expect(runBursts({ x: 100, y: 100 }, { x: 105, y: 100 }, 1500, 1, 1)).toEqual([])
})

test('the camera trembles at a blow, closer so that no edge shows, and settles', () => {
  const at = (kind: Burst['kind'], age: number, copies = 1) => cameraAt(Array.from({ length: copies }, () => ({ kind, at: 0, x: 0, y: 0, size: 1, dir: 1, seed: 1, start: 0 })), age)
  expect(at('boom', 60).zoom).toBeGreaterThan(at('hit', 60).zoom)
  expect(at('dust', 60).zoom).toBe(1)
  const rest = at('boom', 700)
  expect([rest.x, rest.y, rest.turn].every((v) => Math.abs(v) === 0)).toBe(true)
  expect(rest.zoom).toBe(1)
  for (let t = 0; t < 650; t += 7) {
    // The hardest there is: a picture 16 by 9, turned and moved, still covers its frame.
    const { x, y, turn, zoom } = at('boom', t, 5)
    const a = Math.abs((turn * Math.PI) / 180)
    expect((zoom - 1) / 2).toBeGreaterThanOrEqual(Math.abs(x) + a * 0.5 * (9 / 16) - 1e-9)
    expect(((zoom - 1) / 2) * (9 / 16)).toBeGreaterThanOrEqual(Math.abs(y) * (9 / 16) + a * 0.5 - 1e-9)
  }
})

test('every effect starts, ends, and never draws after that', () => {
  const g = { fillRect: vi.fn(), drawImage: vi.fn(), globalAlpha: 1, fillStyle: '' }
  const make = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn() } as never)
  const drawn = () => g.fillRect.mock.calls.length + g.drawImage.mock.calls.length
  const all: Burst[] = [...thrownBursts({ x: 800, y: 500 }, { x: 200, y: 200, size: 0.5 }, 3), ...moveBursts(TRIUMPH, stage()), ...DUELS.flatMap((d) => duelBursts(d, pair())), { ...runBursts({ x: 0, y: 0 }, { x: 90, y: 0 }, 1, 1, 1)[0]!, kind: 'gold' }, { kind: 'gust', at: 0, x: 0, y: 400, size: 1, dir: 1, seed: 1 }, ...(['splash', 'wake', 'debris'] as const).map((kind) => ({ kind, at: 0, x: 300, y: 400, size: 1, dir: 1, seed: 1 }))]
  expect(new Set(all.map((b) => b.kind)).size).toBe(12)
  for (const b of all) {
    const before = drawn()
    drawBurst(g as never, b, lifeOf(b) * 0.2)
    expect(drawn()).toBeGreaterThan(before)
    const after = drawn()
    drawBurst(g as never, b, lifeOf(b))
    drawBurst(g as never, b, -1)
    expect(drawn()).toBe(after)
  }
  make.mockRestore()
})
