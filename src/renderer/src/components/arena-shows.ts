import { beatMs, FINALE_MS, fightAt, INTRO_MS, noise, outAt, type Draw } from '@shared/draw'
import { FLOOR } from './arena-camera'

/**
 * The ships and the chariots: where each one is at any moment, from the draw and the time alone, so
 * that every TV shows the same and one opened in the middle joins in. In Blender's units.
 */
export type Show = 'naval' | 'race'

export interface Craft {
  id: string
  /** Among everyone, always the same: which of the eight it is. */
  index: number
  x: number
  y: number
  /** Off the ground, as it is thrown. */
  z: number
  /** Degrees, from the right, turning to the far side. */
  heading: number
  /** From bow to stern. */
  long: number
  /** Going down or crashing: from 0 to 1. */
  lost: number
  /** One of the two everyone looks at. */
  duel: boolean
  winner: boolean
}

export interface Shot {
  from: string
  to: string
  /** Epoch ms. */
  at: number
  ms: number
  /** Or it falls in the water beside it. */
  hits: boolean
}

/** How long one takes to go under, or to stop tumbling; then it is in the stands. */
export const LOST_MS: Record<Show, number> = { naval: 2600, race: 1700 }
/** The one who is left comes to the front: how long it takes, and where to, above the name that is told. */
const FRONT_MS = 2600
export const FRONT: Record<Show, { y: number; long: number }> = { naval: { y: 0.3, long: 3.1 }, race: { y: -0.6, long: 2.7 } }
const TURN = 2 * Math.PI
/** Radians each second: a lap of the track, and of the sea. */
const RACE_SPEED = 0.62
const SEA_SPEED = 0.15

const ease = (f: number) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f))

export const craftLong = (show: Show, inside: number): number =>
  show === 'race' ? (inside <= 14 ? 1.3 : inside <= 40 ? 1.05 : inside <= 70 ? 0.85 : 0.72) : inside <= 8 ? 1.8 : inside <= 14 ? 1.45 : inside <= 34 ? 0.95 : inside <= 64 ? 0.72 : 0.5

/** Rings the ships sail on, the outer one first: across and in depth. */
const RINGS: Record<number, [number, number][]> = {
  1: [[4.3, 2.95]],
  2: [[4.55, 3.15], [3.1, 2]],
  3: [[4.65, 3.3], [3.6, 2.45], [2.55, 1.6]]
}

interface Slot {
  lane: number
  /** Where along the ring or the track, in radians, from whoever leads. */
  along: number
  duel: number
}

interface Beat {
  slots: Map<string, Slot>
  lanes: number
  long: number
}

export class ShowMotion {
  private readonly step: number
  private readonly beats = new Map<number, Beat>()
  private readonly index: Map<string, number>
  /** When only one is left. */
  readonly aloneAt: number

  constructor(
    readonly draw: Draw,
    readonly show: Show,
    /** Everyone, in an order that says nothing of who leaves first. */
    readonly everyone: string[]
  ) {
    this.step = beatMs(draw)
    this.index = new Map(everyone.map((id, i) => [id, i]))
    this.aloneAt = draw.at + draw.lengthMs - FINALE_MS
  }

  beatAt(now: number): number {
    return Math.max(0, Math.floor((Math.min(now, this.aloneAt - 1) - this.draw.at - INTRO_MS) / this.step + 1e-9))
  }

  beatStart(beat: number): number {
    return this.draw.at + INTRO_MS + beat * this.step
  }

  /** Who goes where in a beat. */
  private beat(n: number): Beat {
    const known = this.beats.get(n)
    if (known) return known
    const { gone, duel } = fightAt(this.draw, Math.min(this.beatStart(n) + 1, this.aloneAt - 1))
    const inside = this.everyone.filter((id) => id === this.draw.winner || this.draw.out.indexOf(id) >= gone)
    const others = inside.filter((id) => !duel?.includes(id))
    const long = craftLong(this.show, inside.length)
    const slots = new Map<string, Slot>()
    let lanes = 1
    if (this.show === 'naval') {
      const rings = RINGS[others.length <= 12 ? 1 : others.length <= 32 ? 2 : 3]!
      lanes = rings.length
      const around = rings.map(([a, b]) => Math.hypot(a, b))
      const total = around.reduce((x, y) => x + y, 0)
      // As many on each ring as fit it.
      let from = 0
      rings.forEach((_, lane) => {
        const until = lane === lanes - 1 ? others.length : from + Math.round((others.length * around[lane]!) / total)
        const those = others.slice(from, until)
        those.forEach((id, i) => slots.set(id, { lane, along: (i / those.length) * TURN + lane * 0.5, duel: -1 }))
        from = until
      })
      duel?.forEach((id, side) => slots.set(id, { lane: 0, along: side * Math.PI, duel: side }))
    } else {
      lanes = inside.length <= 14 ? 3 : inside.length <= 40 ? 4 : 5
      // Overtaking: each one a little ahead or behind its usual place, different at each beat.
      const seed = this.draw.at % 100_000
      const key = (id: string) => this.index.get(id)! + noise(seed + n, this.index.get(id)! + 50) * lanes * 2.5
      const order = [...others].sort((a, b) => key(a) - key(b))
      // The two side by side, halfway from where they were.
      const pairAt = duel ? Math.floor(order.filter((id) => key(id) < (key(duel[0]) + key(duel[1])) / 2).length / lanes) : -1
      const rows: string[][] = []
      while (order.length > 0 || (duel && rows.length <= pairAt)) {
        rows.push(rows.length === pairAt ? [duel![0], duel![1]] : order.splice(0, lanes))
      }
      const apart = Math.min((long * 2.3) / 3.1, (TURN * (rows.length <= 6 ? 0.86 : 0.98)) / rows.length)
      rows.forEach((row, r) => row.forEach((id, i) => slots.set(id, { lane: r === pairAt ? i : (i + r) % lanes, along: -r * apart - (r === pairAt ? 0 : (i % 2) * apart * 0.35), duel: r === pairAt ? i : -1 })))
    }
    const made = { slots, lanes, long }
    this.beats.set(n, made)
    if (this.beats.size > 6) this.beats.delete(this.beats.keys().next().value!)
    return made
  }

  /** Where a slot of a beat is at a moment. */
  private spot(b: Beat, slot: Slot, index: number, now: number): [number, number] {
    const t = (now - this.draw.at) / 1000
    if (this.show === 'naval') {
      if (slot.duel >= 0) {
        const r = b.long * 0.55 + 0.15
        const turn = t * 0.42 + slot.along
        return [Math.cos(turn) * r * 1.25, Math.sin(turn) * r]
      }
      const [a, d] = RINGS[b.lanes]![slot.lane]!
      const turn = t * SEA_SPEED * (1 + slot.lane * 0.25) + slot.along
      return [Math.cos(turn) * a, Math.sin(turn) * d]
    }
    // The two of the duel push each other.
    const push = slot.duel >= 0 ? 0.13 * Math.sin(t * 4.2) + (slot.duel === 0 ? 0.12 : -0.12) : 0.07 * Math.sin(t * 1.3 + index)
    const lane = (slot.lane + push) / Math.max(1, b.lanes - 1)
    const turn = t * RACE_SPEED + slot.along + 0.03 * Math.sin(t * 0.9 + index * 2)
    return [Math.cos(turn) * (3.3 + 1.55 * lane), Math.sin(turn) * (1.3 + 2 * lane)]
  }

  private place(id: string, now: number): { x: number; y: number; long: number; duel: boolean } {
    const n = this.beatAt(now)
    const index = this.index.get(id)!
    const b = this.beat(n)
    // Whoever leaves in the middle of a quick beat still has its place in it.
    const slot = b.slots.get(id) ?? { lane: 0, along: 0, duel: -1 }
    const [x, y] = this.spot(b, slot, index, now)
    const before = n > 0 ? this.beat(n - 1) : null
    const was = before?.slots.get(id)
    const f = ease((now - this.beatStart(n)) / Math.min(2600, this.step * (this.show === 'race' ? 0.9 : 0.6)))
    if (!before || !was || f >= 1) return { x, y, long: b.long, duel: slot.duel >= 0 }
    const long = before.long + (b.long - before.long) * f
    if (this.show === 'race') {
      // Along the track, never across the middle of it.
      const mixed = { lane: was.lane + (slot.lane - was.lane) * f, along: was.along + (slot.along - was.along) * f, duel: -1 }
      const [rx, ry] = this.spot({ ...b, lanes: 2 }, { ...mixed, lane: was.lane / Math.max(1, before.lanes - 1) + (slot.lane / Math.max(1, b.lanes - 1) - was.lane / Math.max(1, before.lanes - 1)) * f }, index, now)
      return { x: rx, y: ry, long, duel: slot.duel >= 0 }
    }
    const [ox, oy] = this.spot(before, was, index, now)
    return { x: ox + (x - ox) * f, y: oy + (y - oy) * f, long, duel: slot.duel >= 0 }
  }

  private headingOf(id: string, now: number): number {
    const [a, b] = [this.place(id, now), this.place(id, now + 80)]
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  }

  /** One of them at a moment, or null when it is already in the stands. */
  craftAt(id: string, now: number): Craft | null {
    const index = this.index.get(id)!
    const winner = id === this.draw.winner
    const base = { id, index, z: 0, lost: 0, winner }
    if (winner && now >= this.aloneAt) {
      const at = this.aloneAt - 1
      const from = this.place(id, at)
      const f = ease((now - at) / FRONT_MS)
      const heading = this.headingOf(id, at - 80)
      // Then it turns slowly, to be seen from every side.
      const s = (now - at) / 1000
      const { y, long } = FRONT[this.show]
      // Around the end of the middle wall, not through it.
      const round = this.show === 'race' && from.y > 0 ? Math.sin(f * Math.PI) * 3.9 * (from.x < 0 ? -1 : 1) : 0
      return { ...base, x: from.x * (1 - f) + round, y: from.y + (y - from.y) * f, heading: heading + s * 34, long: from.long + (long - from.long) * f, duel: false }
    }
    const n = this.draw.out.indexOf(id)
    const left = n >= 0 ? outAt(this.draw, n) : Infinity
    if (now < left) {
      const p = this.place(id, now)
      return { ...base, x: p.x, y: p.y, long: p.long, duel: p.duel, heading: this.headingOf(id, now) }
    }
    const lost = (now - left) / LOST_MS[this.show]
    if (lost >= 1) return null
    // From where it was, it goes on a little, slower and slower.
    const p = this.place(id, left - 90)
    const q = this.place(id, left - 10)
    const slide = (this.show === 'race' ? 9 : 4) * (1 - (1 - lost) ** 2)
    let [x, y] = [q.x + (q.x - p.x) * slide, q.y + (q.y - p.y) * slide]
    const out = Math.hypot(x / FLOOR.a, y / FLOOR.b)
    if (out > 0.93) [x, y] = [(x / out) * 0.93, (y / out) * 0.93]
    const heading = this.headingOf(id, left - 90)
    const spin = this.show === 'race' ? 620 * (1 - (1 - lost) ** 2) : 35 * lost
    return { ...base, x, y, z: this.show === 'race' ? 0.9 * Math.max(0, Math.sin(Math.min(1, lost * 1.7) * Math.PI)) : 0, heading: heading + spin, long: q.long, duel: false, lost }
  }

  /** The burning shots of a beat: the two in the middle at each other, some of the others at a neighbour. */
  shots(n: number): Shot[] {
    if (this.show !== 'naval') return []
    const start = this.beatStart(n)
    const end = Math.min(start + this.step, this.aloneAt)
    const seed = (this.draw.at % 100_000) + n * 17
    const b = this.beat(n)
    const pair = [...b.slots].filter(([, s]) => s.duel >= 0).sort((x, y) => x[1].duel - y[1].duel).map(([id]) => id)
    const shots: Shot[] = []
    const add = (from: string, to: string, at: number, ms: number, hits: boolean) => {
      // Nobody shoots, or is shot at, after leaving.
      const last = (id: string) => (id === this.draw.winner ? Infinity : outAt(this.draw, this.draw.out.indexOf(id)))
      if (at + ms < end && at + ms < Math.min(last(from), last(to))) shots.push({ from, to, at, ms, hits })
    }
    if (pair.length === 2) for (let k = 0, at = start + Math.min(1300, this.step * 0.3); at < end; k++, at += 620) add(pair[k % 2]!, pair[(k + 1) % 2]!, at, 520, noise(seed, k) < 0.55)
    const others = [...b.slots.keys()].filter((id) => !pair.includes(id))
    for (let k = 0; others.length > 1 && k < Math.min(8, Math.ceil(others.length / 4)); k++) {
      const i = Math.floor(noise(seed, 100 + k) * others.length)
      add(others[i]!, others[(i + 1) % others.length]!, start + noise(seed, 200 + k) * this.step, 700, noise(seed, 300 + k) < 0.25)
    }
    return shots
  }
}
