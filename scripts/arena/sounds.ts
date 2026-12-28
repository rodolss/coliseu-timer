/*
 * The sounds of the draw at the Coliseum, made here from sines and noise: drums, horns, swords and
 * the crowd. Nothing to download, nothing with an owner. Written as files, because making them in the
 * program would hold the TV for a moment right when the winner is told:
 *
 *   node scripts/arena/sounds.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { encodeWav } from '../../src/renderer/src/audio/wav.ts'

const SAMPLE_RATE = 44100

const TAU = 2 * Math.PI

/** Noise that is the same every time. */
function noiseSource(seed: number): () => number {
  let s = seed | 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 2 ** 31 - 1
  }
}

/** Keeps only what is around one pitch. */
function band(freq: number, q: number): (x: number) => number {
  const w = (TAU * freq) / SAMPLE_RATE
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  const b = alpha / a0
  const a1 = (-2 * Math.cos(w)) / a0
  const a2 = (1 - alpha) / a0
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  return (x) => {
    const y = b * x - b * x2 - a1 * y1 - a2 * y2
    ;[x2, x1, y2, y1] = [x1, x, y1, y]
    return y
  }
}

const seconds = (s: number) => new Float32Array(Math.round(s * SAMPLE_RATE))

/** Adds a sound to the mix, starting at a time; `at` gives its value at each second of its own. */
function mix(out: Float32Array, start: number, length: number, at: (t: number) => number): void {
  const from = Math.round(start * SAMPLE_RATE)
  const n = Math.min(out.length - from, Math.round(length * SAMPLE_RATE))
  for (let i = 0; i < n; i++) out[from + i]! += at(i / SAMPLE_RATE)
}

/** A big war drum: the pitch falls as it is hit. */
function drum(out: Float32Array, start: number, loud: number, pitch = 62): void {
  const noise = noiseSource(Math.round(start * 1000) + 7)
  const skin = band(180, 0.8)
  mix(out, start, 0.7, (t) => {
    const phase = TAU * (pitch * t + (pitch * 0.9 * (1 - Math.exp(-t * 28))) / 28)
    return loud * (Math.sin(phase) * Math.exp(-t * 7) + 1.6 * skin(noise()) * Math.exp(-t * 32)) * Math.min(1, t * 900)
  })
}

/** A Roman horn: many overtones that open as it is blown. */
function horn(out: Float32Array, start: number, length: number, freq: number, loud: number): void {
  mix(out, start, length + 0.25, (t) => {
    const env = Math.min(1, t / 0.06) * (t > length ? Math.max(0, 1 - (t - length) / 0.25) : 1)
    const open = 0.5 + 0.5 * Math.min(1, t / 0.18)
    const vibrato = t > 0.3 ? 0.004 * Math.sin(TAU * 5.2 * t) : 0
    let v = 0
    for (let k = 1; k <= 9; k++) v += (Math.sin(TAU * freq * k * t + vibrato * freq * k * 0.2) * Math.pow(open, k * 0.6)) / Math.pow(k, 1.15)
    return loud * env * v * 0.5
  })
}

/** Blade on blade: overtones that do not fit together, each fading at its own pace. */
function sword(out: Float32Array, start: number, freq: number, loud: number): void {
  const noise = noiseSource(Math.round(freq))
  const edge = band(5200, 1.2)
  const partials = [1, 1.483, 1.932, 2.546, 3.17, 4.07]
  mix(out, start, 1, (t) => {
    let v = 0
    for (const [i, p] of partials.entries()) v += (Math.sin(TAU * freq * p * t + i) * Math.exp(-t * (5 + i * 3.2))) / (1 + i * 0.45)
    return loud * (0.42 * v + 2.2 * edge(noise()) * Math.exp(-t * 55)) * Math.min(1, t * 2500)
  })
}

/** The stands: many voices at once, louder or softer as `env` says. */
function crowd(out: Float32Array, start: number, length: number, loud: number, env: (t: number) => number, seed = 5): void {
  const noise = noiseSource(seed)
  const voices = [band(420, 2.2), band(760, 2.6), band(1180, 3), band(2300, 2)]
  const level = [1, 0.95, 0.6, 0.22]
  mix(out, start, length, (t) => {
    const x = noise()
    let v = 0
    // Each group of voices comes and goes by itself.
    for (const [i, f] of voices.entries()) v += f(x) * level[i]! * (0.75 + 0.25 * Math.sin(TAU * (1.3 + i * 0.83) * t + i * 2))
    return loud * env(t) * v * 2
  })
}

const swell = (rise: number, length: number) => (t: number) => Math.min(1, t / rise) * Math.max(0, 1 - Math.max(0, t - rise) / (length - rise)) ** 1.6

const MAKE: Record<string, () => Float32Array> = {
  // Everyone walks in to the drums, and the stands fill.
  march() {
    const out = seconds(5)
    crowd(out, 0, 5, 0.35, (t) => Math.min(1, t / 3) * Math.min(1, (5 - t) / 0.6))
    for (let i = 0; i < 9; i++) drum(out, i * 0.52, i % 2 === 0 ? 0.8 : 0.45, i % 2 === 0 ? 58 : 78)
    return out
  },
  // The camera rises over the wall.
  horns() {
    const out = seconds(3.4)
    crowd(out, 0, 3.4, 0.6, swell(1.8, 3.4), 11)
    for (const [at, length, freq] of [[0, 0.35, 196], [0.42, 0.35, 196], [0.84, 1.5, 293.66]] as const) {
      horn(out, at, length, freq, 0.36)
      horn(out, at, length, freq * 0.5, 0.26)
    }
    drum(out, 0.84, 0.8)
    return out
  },
  // Someone is out: a fall, and the stands react.
  out() {
    const out = seconds(2.2)
    drum(out, 0, 0.9, 50)
    crowd(out, 0.08, 2.1, 0.95, swell(0.35, 2.1), 23)
    return out
  },
  // One left: the drums roll until the name.
  drums() {
    const out = seconds(3)
    for (let t = 0, i = 0; t < 2.85; t += 0.085, i++) drum(out, t, 0.16 + 0.4 * (t / 3) ** 1.5, i % 2 ? 92 : 84)
    return out
  },
  winner() {
    const out = seconds(6.5)
    crowd(out, 0, 6.5, 1.05, swell(0.5, 6.5), 31)
    drum(out, 0, 1)
    drum(out, 0.72, 0.9)
    const notes = [[0, 0.16, 392], [0.2, 0.16, 392], [0.4, 0.22, 392], [0.72, 2.1, 523.25]] as const
    for (const [at, length, freq] of notes) for (const [ratio, loud] of [[1, 0.3], [0.75, 0.2], [0.5, 0.22]] as const) horn(out, at, length, freq * ratio, loud)
    horn(out, 0.72, 2.1, 659.25, 0.2)
    return out
  }
}

/** Three blows, never quite the same ones. */
function clash(n: number): Float32Array {
  const out = seconds(1.9)
  const tones = [1480, 1720, 1310, 1960, 1590]
  for (const [i, at] of [0, 0.3 + (n % 3) * 0.05, 0.74].entries()) sword(out, at, tones[(n * 2 + i) % tones.length]!, i === 2 ? 0.62 : 0.45)
  return out
}

/** Wind, water or sand: noise around a pitch that slides from one to another. */
function rush(out: Float32Array, start: number, length: number, from: number, to: number, loud: number, env: (t: number) => number, seed: number): void {
  const noise = noiseSource(seed)
  // The band moves in steps, too small to be heard as such.
  let [f, at] = [band(from, 1.1), -1]
  mix(out, start, length, (t) => {
    const step = Math.floor((t / length) * 24)
    if (step !== at) [f, at] = [band(from * (to / from) ** (step / 24), 1.1), step]
    return loud * env(t) * f(noise()) * 2.4
  })
}

/** Wood that breaks: short cracks, one on top of the other. */
function crack(out: Float32Array, start: number, loud: number, seed: number): void {
  const noise = noiseSource(seed)
  const wood = [band(640, 3), band(1350, 4), band(2700, 3)]
  for (const [i, at] of [0, 0.045, 0.11, 0.2].entries())
    mix(out, start + at, 0.3, (t) => {
      const x = noise()
      return (loud / (1 + i * 0.5)) * wood.reduce((v, f) => v + f(x), 0) * 2.2 * Math.exp(-t * (26 + i * 9)) * Math.min(1, t * 3000)
    })
}

/** Ships: a burning shot leaves, crosses, and hits wood or water. */
function shot(n: number): Float32Array {
  const out = seconds(2)
  drum(out, 0, 0.7, 74 + n * 6)
  rush(out, 0.03, 0.55, 1900, 700, 0.7, swell(0.12, 0.55), 40 + n)
  if (n % 2 === 0) crack(out, 0.55, 0.9, 60 + n)
  rush(out, 0.55, 1.3, 1500 + n * 150, 420, n % 2 ? 1 : 0.5, swell(0.05, 1.3), 80 + n)
  return out
}

/** Chariots: hooves at a gallop, and wheel against wheel. */
function wheels(n: number): Float32Array {
  const out = seconds(2)
  const noise = noiseSource(90 + n)
  const hoof = band(310 + n * 20, 1.6)
  for (let t = 0, i = 0; t < 1.8; i++) {
    mix(out, t, 0.12, (u) => 1.5 * hoof(noise()) * Math.exp(-u * 48) * Math.min(1, u * 1500) * (0.7 + 0.3 * Math.sin(i)))
    t += [0.075, 0.075, 0.13][i % 3]!
  }
  sword(out, 0.35, 720 + n * 90, 0.3)
  crack(out, 0.37, 0.7, 100 + n)
  sword(out, 1.02 + (n % 3) * 0.06, 860 - n * 60, 0.24)
  return out
}

Object.assign(MAKE, {
  // A ship breaks and goes under.
  sink() {
    const out = seconds(3)
    drum(out, 0, 1, 44)
    crack(out, 0.02, 1, 7)
    crack(out, 0.5, 0.6, 8)
    rush(out, 0.1, 2.6, 1600, 210, 1.1, swell(0.35, 2.6), 9)
    // Bubbles.
    for (let i = 0; i < 14; i++) {
      const freq = 260 + ((i * 97) % 340)
      mix(out, 1 + i * 0.11, 0.1, (t) => 0.2 * Math.sin(TAU * freq * (1 + t * 5) * t) * Math.sin((Math.PI * t) / 0.1))
    }
    crowd(out, 0.2, 2.6, 0.7, swell(0.5, 2.6), 23)
    return out
  },
  // A chariot turns over.
  crash() {
    const out = seconds(2.6)
    drum(out, 0, 1, 52)
    for (const [i, at] of [0, 0.34, 0.62, 0.95].entries()) {
      crack(out, at, 1 - i * 0.2, 30 + i)
      drum(out, at + 0.02, 0.6 - i * 0.12, 66)
    }
    rush(out, 0.05, 1.6, 900, 260, 0.6, swell(0.2, 1.6), 37)
    crowd(out, 0.1, 2.4, 0.95, swell(0.4, 2.4), 24)
    return out
  }
} satisfies typeof MAKE)

/** How many different duels are heard (DrawSounds.ts knows it too). */
const CLASHES = 5

/** As loud as it can be without breaking up, with soft ends. */
function finish(out: Float32Array): Float32Array {
  let peak = 0
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.tanh(out[i]!)
    peak = Math.max(peak, Math.abs(out[i]!))
  }
  const fade = Math.round(0.03 * SAMPLE_RATE)
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! / peak) * 0.9 * Math.min(1, (out.length - 1 - i) / fade)
  return out
}

const folder = new URL('../../src/renderer/src/assets/arena/sounds/', import.meta.url)
mkdirSync(folder, { recursive: true })
for (let n = 0; n < CLASHES; n++) MAKE[`clash${n}`] = () => clash(n)
for (let n = 0; n < 3; n++) {
  MAKE[`shot${n}`] = () => shot(n)
  MAKE[`wheels${n}`] = () => wheels(n)
}
for (const [name, make] of Object.entries(MAKE)) {
  const samples = finish(make())
  writeFileSync(new URL(`${name}.wav`, folder), encodeWav(samples, SAMPLE_RATE))
  console.log(name, `${(samples.length / SAMPLE_RATE).toFixed(1)} s`)
}
