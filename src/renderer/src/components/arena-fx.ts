import { noise } from '@shared/draw'
import type { Move } from './arena-moves'
import { isLight } from './arena-pace'

/**
 * The effects of the draw's fight: dust at the feet, sparks where weapons meet, smoke behind whoever
 * is thrown out. They come from the moves themselves, so each falls on its blow. A burst is drawn
 * from its age alone: nothing is kept between frames.
 */
export type BurstKind = 'dust' | 'land' | 'swirl' | 'boom' | 'clang' | 'hit' | 'slash' | 'gold' | 'gust' | 'splash' | 'wake' | 'debris'

export interface Burst {
  kind: BurstKind
  /** ms from when the bursts were handed over. */
  at: number
  /** In the scene's units (1600 x 900). */
  x: number
  y: number
  size: number
  /** 1 to the right, -1 to the left: where it is blown or struck. */
  dir: number
  seed: number
}

const LIFE: Record<BurstKind, number> = { dust: 700, land: 650, swirl: 750, boom: 1300, clang: 520, hit: 420, slash: 230, gold: 1500, gust: 2600, splash: 900, wake: 1300, debris: 1500 }
export const lifeOf = (b: Burst): number => LIFE[b.kind]

/** Where a fighter stands and how its moves are played. */
export interface Stage {
  x: number
  y: number
  size: number
  /** Seen mirrored: it faces left. */
  left: boolean
  ms: number
  delay: number
  times: number
  seed: number
}

/** The width of a fighter's picture, in the scene's units, at size 1. */
const WIDTH = 170
/** Higher than this (in % of the picture), it left the ground. */
const JUMP = 20

function posture(m: Move, at: number): { x: number; y: number; turned: boolean } {
  const i = Math.max(0, m.path.findLastIndex((s) => s[0] <= at))
  const [a, b] = [m.path[i]!, m.path[Math.min(i + 1, m.path.length - 1)]!]
  const f = b[0] > a[0] ? (at - a[0]) / (b[0] - a[0]) : 0
  return { x: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f, turned: !!a[3] }
}

/** When each time a clip is shown begins and ends. */
const spans = (m: Move, clip: string): [number, number][] =>
  m.shots.flatMap(([at, name, times = 1], i) => {
    if (name !== clip) return []
    const end = m.shots[i + 1]?.[0] ?? 1
    const n = Math.max(1, Math.round(Math.abs(times)))
    return Array.from({ length: n }, (_, k): [number, number] => [at + ((end - at) * k) / n, at + ((end - at) * (k + 1)) / n])
  })

function placer(m: Move, s: Stage) {
  const unit = (WIDTH * s.size) / 100
  return (kind: BurstKind, at: number, up: number, ahead = 0, size = 1): Burst => {
    const p = posture(m, at)
    const dir = (s.left ? -1 : 1) * (p.turned ? -1 : 1)
    return { kind, at: s.delay + at * s.ms, x: s.x + (s.left ? -1 : 1) * p.x * unit + dir * ahead * unit, y: s.y - (p.y + up) * unit, size: s.size * size, dir, seed: s.seed + Math.round(at * 1000) }
  }
}

const again = (list: Burst[], s: Stage): Burst[] => Array.from({ length: s.times }, (_, k) => list.map((b) => ({ ...b, at: b.at + k * s.ms, seed: b.seed + k * 77 }))).flat()

/** What a move raises by itself: dust where it leaves the ground, lands, slides or spins, and the trace of each blow. */
export function moveBursts(m: Move, s: Stage): Burst[] {
  const put = placer(m, s)
  const list: Burst[] = []
  m.path.forEach(([at, x, y], i) => {
    const [before, next] = [m.path[i - 1], m.path[i + 1]]
    if (y === 0 && before && before[2] >= JUMP) list.push(put('land', at, 0))
    if (y === 0 && next && next[2] >= JUMP) list.push(put('dust', at, 0))
    if (next && y < JUMP && next[2] < JUMP && Math.abs(next[1] - x) >= 10) {
      const steps = Math.min(6, Math.ceil(Math.abs(next[1] - x) / 18))
      for (let k = 0; k < steps; k++) list.push(put('dust', at + ((next[0] - at) * k) / steps, 0, -8, 0.8))
    }
  })
  for (const [from] of spans(m, 'spin')) list.push(put('swirl', from, 0))
  for (const [from, to] of spans(m, 'strike')) list.push(put('slash', from + (to - from) * 0.4, 36, 12))
  return again(list, s)
}

/** Where the two of a duel hurt each other: blades that meet, and blows that get through. */
export function duelBursts([a, b]: readonly [Move, Move], [sa, sb]: readonly [Stage, Stage]): Burst[] {
  const list: Burst[] = []
  for (const [from, to] of spans(a, 'strike'))
    for (const [f2, t2] of spans(b, 'strike')) {
      const [start, end] = [Math.max(from, f2), Math.min(to, t2)]
      if (end - start < 0.04) continue
      const [p, q] = [placer(a, sa)('clang', (start + end) / 2, 40), placer(b, sb)('clang', (start + end) / 2, 40)]
      list.push({ ...p, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
    }
  // A blow the other neither strikes back nor falls to is stopped by the guard.
  for (const [m, other, s] of [[a, b, sb], [b, a, sa]] as const)
    for (const [from, to] of spans(m, 'strike'))
      if (![...spans(other, 'strike'), ...spans(other, 'hit')].some(([f, t]) => Math.min(to, t) - Math.max(from, f) >= 0.02)) list.push(placer(other, s)('hit', (from + to) / 2, 40, 14))
  for (const [m, s] of [[a, sa], [b, sb]] as const) for (const [from] of spans(m, 'hit')) list.push(placer(m, s)('hit', from + 0.01, 38, 16))
  return again(list, sa)
}

/** The slowing down of the fighters' run, near enough. */
const eased = (t: number): number => t * t * (3 - 2 * t)

/** Dust behind someone who runs from one place to another. */
export function runBursts(from: { x: number; y: number }, to: { x: number; y: number }, ms: number, size: number, seed: number): Burst[] {
  const far = Math.hypot(to.x - from.x, to.y - from.y)
  if (far < 24) return []
  const steps = Math.min(9, Math.max(2, Math.round(far / 26)))
  return Array.from({ length: steps }, (_, k) => {
    const t = (k + 0.5) / steps
    return { kind: 'dust' as const, at: t * ms * 0.85, x: from.x + (to.x - from.x) * eased(t), y: from.y + (to.y - from.y) * eased(t), size: size * 0.85, dir: Math.sign(to.x - from.x) || 1, seed: seed + k }
  })
}

/** Out: the blow, smoke all along the flight, and the landing in the stands. */
export function thrownBursts(from: { x: number; y: number }, to: { x: number; y: number; size: number }, seed: number): Burst[] {
  const FLY = 1_500
  const trail = Array.from({ length: 16 }, (_, k): Burst => {
    const t = (k + 1) / 17
    // The hop of .fighter--flying: 230 units up, a little before half way.
    const up = 230 * Math.sin(Math.PI * Math.min(1, t < 0.45 ? t / 0.9 : 0.5 + (t - 0.45) / 1.1))
    return { kind: 'dust', at: t * FLY, x: from.x + (to.x - from.x) * eased(t), y: from.y + (to.y - from.y) * eased(t) - up - 30, size: 1.3 - t * 0.6, dir: Math.sign(to.x - from.x) || 1, seed: seed + k }
  })
  return [{ kind: 'boom', at: 0, x: from.x, y: from.y, size: 1.5, dir: 1, seed }, ...trail, { kind: 'land', at: FLY, x: to.x, y: to.y, size: Math.max(0.7, to.size), dir: 1, seed: seed + 50 }]
}

/* ---------------------------------------------------------------- Drawing, in big pixels like the fighters' skins */

/** Scene units to each pixel of the canvas. */
export const PIXEL = 2

const SAND_TONES = ['#b08a62', '#cda97c', '#e2c79d'] as const
const discs = new Map<string, HTMLCanvasElement>()

/** A round of whole pixels, lit from above. */
function disc(r: number): HTMLCanvasElement {
  const key = String(r)
  const kept = discs.get(key)
  if (kept) return kept
  const c = document.createElement('canvas')
  c.width = c.height = r * 2 + 1
  const g = c.getContext('2d')!
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r + r * 0.6) continue
      const light = (-y * 0.9 - x * 0.45) / Math.max(1, r)
      g.fillStyle = SAND_TONES[light > 0.35 ? 2 : light > -0.45 ? 1 : 0]!
      g.fillRect(x + r, y + r, 1, 1)
    }
  discs.set(key, c)
  return c
}

function smoke(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) {
  const whole = Math.round(r)
  if (whole < 1 || alpha <= 0) return
  // In steps, as old games faded.
  g.globalAlpha = Math.ceil(alpha * 8) / 8
  g.drawImage(disc(whole), Math.round(x) - whole, Math.round(y) - whole)
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, side: number, color: string) {
  g.fillStyle = color
  g.fillRect(Math.round(x - side / 2), Math.round(y - side / 2), side, side)
}

/** Sparks thrown all around, falling, each with its tail. */
function sparks(g: CanvasRenderingContext2D, b: Burst, p: number, count: number, reach: number, colors: readonly string[], up = 0) {
  g.globalAlpha = p > 0.75 ? 0.6 : 1
  for (let i = 0; i < count; i++) {
    const turn = noise(b.seed, i) * Math.PI * 2
    const far = reach * b.size * (0.4 + noise(b.seed + 1, i) * 0.8)
    for (let tail = 0; tail < 4; tail++) {
      const t = p - tail * 0.035
      if (t < 0) break
      const out = 1 - (1 - t) ** 2
      const side = Math.max(1, Math.round((3 - tail * 0.7) * (1 - p * 0.6) * Math.min(1.6, b.size)))
      dot(g, b.x / PIXEL + Math.cos(turn) * far * out, b.y / PIXEL + (Math.sin(turn) * 0.8 - up) * far * out + t * t * reach * b.size * (0.7 + up), side, colors[tail === 0 ? 0 : 1 + (i % (colors.length - 1))]!)
    }
  }
}

/** The flash of a blow: four long points and four short. */
function star(g: CanvasRenderingContext2D, b: Burst, p: number, reach: number, color: string) {
  if (p > 0.35) return
  const grow = Math.sin((p / 0.35) * Math.PI)
  g.globalAlpha = 1
  for (let i = 0; i < 8; i++) {
    const turn = (i * Math.PI) / 4 + noise(b.seed, 90) * 0.8
    const long = reach * b.size * grow * (i % 2 ? 0.5 : 1)
    for (let d = 0; d < long; d++) dot(g, b.x / PIXEL + Math.cos(turn) * d, b.y / PIXEL + Math.sin(turn) * d, Math.max(1, Math.round((1 - d / long) * 5 * Math.min(1.6, b.size))), d < long * 0.6 ? '#ffffff' : color)
  }
}

function ring(g: CanvasRenderingContext2D, b: Burst, p: number, reach: number, color: string, flat = 1) {
  g.globalAlpha = Math.ceil((1 - p) * 4) / 5
  const r = reach * b.size * (1 - (1 - p) ** 2)
  const n = Math.max(12, Math.round(r * 3))
  for (let i = 0; i < n; i++) dot(g, b.x / PIXEL + Math.cos((i / n) * Math.PI * 2) * r, b.y / PIXEL + Math.sin((i / n) * Math.PI * 2) * r * flat, p < 0.4 ? 2 : 1, color)
}

/** Draws a burst at an age, in ms. */
export function drawBurst(g: CanvasRenderingContext2D, b: Burst, age: number): void {
  const p = age / lifeOf(b)
  if (p < 0 || p >= 1) return
  const [x, y] = [b.x / PIXEL, b.y / PIXEL]
  const out = 1 - (1 - p) ** 2
  switch (b.kind) {
    case 'dust':
      // A small cloud that opens and thins out.
      for (let i = 0; i < 6; i++)
        smoke(g, x - b.dir * (out * (5 + noise(b.seed, i) * 17) - 3) * b.size, y - (out * noise(b.seed, i + 9) * 14 - noise(b.seed, i + 3) * 3) * b.size, (3 + noise(b.seed, i + 5) * 3 + out * 5) * b.size, 0.5 * (1 - p) ** 1.3)
      break
    case 'land':
      for (let i = 0; i < 16; i++) {
        const side = i % 2 ? 1 : -1
        smoke(g, x + side * out * (8 + noise(b.seed, i) * 34) * b.size, y - out * noise(b.seed, i + 20) * 10 * b.size, (4 + noise(b.seed, i + 40) * 4 + out * 4) * b.size, 0.65 * (1 - p) ** 1.2)
      }
      ring(g, b, p, 42, '#f3ddb8', 0.32)
      break
    case 'swirl':
      for (let i = 0; i < 10; i++) {
        const turn = (i / 10) * Math.PI * 2 + p * 5 * b.dir
        smoke(g, x + Math.cos(turn) * (16 + out * 18) * b.size, y + Math.sin(turn) * (5 + out * 6) * b.size - out * 5, (3 + noise(b.seed, i) * 3 + out * 3) * b.size, 0.5 * (1 - p))
      }
      break
    case 'boom':
      star(g, b, p * 1.6, 60, '#ffb347')
      for (let i = 0; i < 26; i++) {
        const turn = noise(b.seed, i) * Math.PI * 2
        const far = out * (14 + noise(b.seed, i + 30) * 52) * b.size
        smoke(g, x + Math.cos(turn) * far, y + Math.sin(turn) * far * 0.55 - out * 22 * noise(b.seed, i + 90), (6 + noise(b.seed, i + 60) * 7 + out * 5) * b.size, 0.8 * (1 - p) ** 1.1)
      }
      sparks(g, b, p, 16, 80, ['#fff6d8', '#ffc24d', '#ff7a2b'])
      ring(g, b, p, 85, '#ffe9c4', 0.5)
      break
    case 'clang':
      star(g, b, p, 34, '#ffe08a')
      ring(g, b, p, 30, '#fff3c4')
      sparks(g, b, p, 22, 46, ['#ffffff', '#ffe08a', '#ffb02e', '#8fd3ff'])
      break
    case 'hit':
      star(g, b, p, 24, '#ff9d42')
      sparks(g, b, p, 12, 32, ['#fff6d8', '#ffc24d', '#ff5a36'])
      break
    case 'slash':
      // A crescent that runs ahead of the blade.
      g.globalAlpha = 1
      for (let i = 0; i < 26; i++) {
        const along = p * 1.5 - i * 0.03
        if (along < 0 || along > 1) continue
        const turn = -1.5 + along * 2.4
        const r = 30 * b.size
        dot(g, x + b.dir * Math.cos(turn) * r, y + Math.sin(turn) * r, Math.max(1, Math.round((1 - i / 26) * 5 * Math.min(1.5, b.size))), i < 6 ? '#ffffff' : i < 15 ? '#fff0c2' : '#ffc76b')
      }
      break
    case 'splash':
      // A column of water that opens and falls back, and the ring it leaves.
      for (let i = 0; i < 26; i++) {
        const turn = noise(b.seed, i) * Math.PI * 2
        const far = p * (6 + noise(b.seed, i + 30) * 26) * b.size
        const rise = Math.sin(Math.min(1, p * 1.15) * Math.PI) * (12 + noise(b.seed, i + 60) * 40) * b.size
        g.globalAlpha = Math.min(1, 1.6 * (1 - p))
        dot(g, x + Math.cos(turn) * far, y + Math.sin(turn) * far * 0.6 - rise, i % 3 ? 2 : 3, ['#ffffff', '#c9f2ea', '#5cc0b8'][i % 3]!)
      }
      ring(g, b, p, 34, '#e4fbf4', 0.6)
      break
    case 'wake':
      // Foam behind a ship, opening to both sides.
      for (let i = 0; i < 5; i++) {
        g.globalAlpha = 0.55 * (1 - p) ** 1.2
        dot(g, x + (noise(b.seed, i) - 0.5) * (6 + out * 22) * b.size, y + (noise(b.seed, i + 9) - 0.5) * (4 + out * 14) * b.size, noise(b.seed, i + 20) < 0.5 ? 1 : 2, '#dff7ef')
      }
      break
    case 'debris':
      // Planks thrown all around, that bounce once.
      for (let i = 0; i < 16; i++) {
        const turn = noise(b.seed, i) * Math.PI * 2
        const far = out * (16 + noise(b.seed, i + 30) * 44) * b.size
        const rise = Math.abs(Math.cos(p * Math.PI * 1.5)) * (1 - p) * (10 + noise(b.seed, i + 60) * 34) * b.size * (p < 0.04 ? p / 0.04 : 1)
        const [px, py] = [x + Math.cos(turn) * far, y + Math.sin(turn) * far * 0.6 - rise]
        g.globalAlpha = Math.min(1, 3 * (1 - p))
        const flat = Math.sin(p * 22 + i) > 0
        dot(g, px, py, 2, i % 3 ? '#7a4a26' : '#c8a060')
        dot(g, px + (flat ? 2 : 0), py + (flat ? 0 : 2), 2, i % 3 ? '#9a6434' : '#e8b83a')
      }
      break
    case 'gust':
      // Wind: long curls of sand, and leaves that tumble along.
      for (let k = 0; k < 4; k++) {
        const y0 = y + (noise(b.seed, k) - 0.5) * 130
        const head = -60 + p * 1.25 * (920 + noise(b.seed, k + 9) * 200) - k * 40
        const long = 70 + noise(b.seed, k + 5) * 80
        for (let i = 0; i < long; i += 2) {
          g.globalAlpha = 0.34 * Math.sin((i / long) * Math.PI) * Math.sin(Math.min(1, p * 1.1) * Math.PI)
          dot(g, head - i, y0 + Math.sin((head - i) / 46 + k) * 9, k % 2 ? 1 : 2, '#ffe9c4')
        }
      }
      for (let i = 0; i < 9; i++) {
        g.globalAlpha = 0.9
        const lx = -40 + (p * 1.4 - noise(b.seed, i + 20) * 0.35) * 960
        const ly = y + (noise(b.seed, i + 30) - 0.5) * 190 + Math.sin(p * 9 + i) * 16
        dot(g, lx, ly, 2, i % 3 ? '#5d7a2c' : '#a9792f')
        if (Math.sin(p * 40 + i * 2) > 0) dot(g, lx + 2, ly - 1, 2, i % 3 ? '#7f9a3d' : '#c89642')
      }
      break
    case 'gold':
      sparks(g, b, p, 34, 62, ['#fff8d6', '#facc15', '#ffb02e'], 0.9)
      break
  }
}

/** How hard a burst hits the camera, 0 to 1. */
export const HIT: Partial<Record<BurstKind, number>> = { boom: 1, clang: 0.5, hit: 0.3 }
const KICK_MS = 650

export interface Camera {
  /** In parts of the picture's width. */
  x: number
  y: number
  /** Degrees. */
  turn: number
  zoom: number
}

/** The camera under the blows of the moment: it jumps closer, trembles, and settles. Never shows past the picture's edge. */
export function cameraAt(live: readonly (Burst & { start: number })[], now: number): Camera {
  let force = 0
  for (const b of live) {
    const age = now - b.start
    if (age < 0 || age > KICK_MS) continue
    // Someone big coming down is felt too.
    const hard = b.kind === 'land' && b.size > 1.8 ? 0.8 : (HIT[b.kind] ?? 0)
    force += hard * (1 - age / KICK_MS) ** 2
  }
  force = Math.min(1, force)
  const t = now / 1000
  return {
    x: 0.0085 * force * Math.sin(t * 91) * Math.cos(t * 37),
    y: 0.0085 * force * Math.sin(t * 77 + 1),
    turn: 0.9 * force * Math.sin(t * 58 + 2),
    zoom: 1 + 0.05 * force
  }
}

/** Plays bursts on a canvas; at rest it costs nothing. */
export class FxPlayer {
  private live: (Burst & { start: number })[] = []
  private frame = 0
  private odd = false
  private readonly g: CanvasRenderingContext2D | null

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** What holds the picture: it is what trembles. */
    private readonly camera: HTMLElement
  ) {
    this.g = canvas.getContext('2d')
  }

  add(bursts: Burst[]): void {
    const now = performance.now()
    // The light mode keeps the blows and drops the dust.
    const lite = isLight(this.canvas)
    for (const b of bursts) if (b.at >= 0 && !(lite && (b.kind === 'dust' || b.kind === 'swirl' || b.kind === 'gust' || b.kind === 'wake'))) this.live.push({ ...b, start: now + b.at })
    if (!this.frame && this.live.length > 0) this.frame = requestAnimationFrame(this.draw)
  }

  stop(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.live = []
  }

  private readonly draw = (): void => {
    const g = this.g
    if (!g) return
    // The light mode draws every other picture.
    this.odd = !this.odd
    if (this.odd && this.live.length > 0 && isLight(this.canvas)) {
      this.frame = requestAnimationFrame(this.draw)
      return
    }
    const now = performance.now()
    g.globalAlpha = 1
    g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.live = this.live.filter((b) => now - b.start < lifeOf(b))
    for (const b of this.live) {
      const age = now - b.start
      if (age < 0) continue
      drawBurst(g, b, age)
    }
    const c = cameraAt(this.live, now)
    this.camera.style.transform = c.zoom > 1.0005 ? `translate(${(c.x * 100).toFixed(3)}%, ${(c.y * 100).toFixed(3)}%) rotate(${c.turn.toFixed(3)}deg) scale(${c.zoom.toFixed(4)})` : ''
    this.frame = this.live.length > 0 ? requestAnimationFrame(this.draw) : 0
  }
}
