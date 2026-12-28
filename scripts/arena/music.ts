/*
 * The music of the fight at the Coliseum: an original tune, fast and in a minor key, with the synths
 * of the racing games of the nineties. Written here note by note, so nobody else owns it:
 *
 *   node scripts/arena/music.ts
 *
 * It loops: what still rings at the end is heard over the beginning.
 */
import { writeFileSync } from 'node:fs'
import { encodeWav } from '../../src/renderer/src/audio/wav.ts'

/** Halved when written: the highs of an old console, and half the file. */
const RATE = 44100
const BPM = 162
const STEP = 60 / BPM / 4
const TAU = 2 * Math.PI

const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const
const pitch = (name: string): number => {
  const [, letter, mark, octave] = /^([A-G])([#b]?)(\d)$/.exec(name)!
  return 440 * 2 ** ((NOTES[letter as keyof typeof NOTES] + (mark === '#' ? 1 : mark === 'b' ? -1 : 0) + 12 * (Number(octave) + 1) - 69) / 12)
}

/** Each chord: its bass and the notes the arpeggio runs over. */
const CHORDS: Record<string, [string, string[]]> = {
  Dm: ['D2', ['D4', 'F4', 'A4', 'D5']],
  F: ['F2', ['C4', 'F4', 'A4', 'C5']],
  Bb: ['Bb1', ['D4', 'F4', 'Bb4', 'D5']],
  C: ['C2', ['C4', 'E4', 'G4', 'C5']],
  Gm: ['G1', ['D4', 'G4', 'Bb4', 'D5']],
  A: ['A1', ['C#4', 'E4', 'A4', 'C#5']]
}

/** A bar for each line: its chord and sixteen steps; "-" holds the note, "." is silence. */
const TUNE: Record<string, [chord: string, line: string][]> = {
  // The charge.
  A: [
    ['Dm', 'D5 - A4 D5 - F5 - E5 D5 - A4 - D5 - E5 -'],
    ['Dm', 'F5 - - E5 - D5 - C5 D5 - - - A4 - . .'],
    ['Bb', 'Bb4 - F4 Bb4 - D5 - C5 Bb4 - F4 - Bb4 - D5 -'],
    ['C', 'E5 - - D5 - C5 - D5 E5 - - - G5 - . .'],
    ['Dm', 'A5 - F5 A5 - G5 - F5 E5 - D5 - F5 - E5 -'],
    ['F', 'C5 - - F5 - A5 - G5 F5 - - - C5 - . .'],
    ['Gm', 'Bb5 - A5 G5 - D5 - G5 A5 - G5 - F5 - D5 -'],
    ['A', 'E5 - - C#5 - E5 - G5 A5 - - - - - . .']
  ],
  // Over the wall: longer notes, higher.
  B: [
    ['Bb', 'D5 - - - F5 - - - Bb5 - - A5 - - F5 -'],
    ['C', 'G5 - - - E5 - - - C5 - D5 - E5 - G5 -'],
    ['Dm', 'F5 - - - A5 - - - D6 - - C6 - - A5 -'],
    ['Dm', 'D6 - C6 - A5 - F5 - A5 - - - - - . .'],
    ['Bb', 'D6 - - - Bb5 - - - F5 - - G5 - - Bb5 -'],
    ['C', 'C6 - - - G5 - - - E5 - G5 - C6 - D6 -'],
    ['F', 'C6 - - A5 - - F5 - A5 - - G5 - - F5 -'],
    ['A', 'E5 - A5 - C#6 - - - E6 - - - C#6 - A5 -']
  ],
  // Blade on blade: short and restless.
  C: [
    ['Gm', 'G5 G5 . G5 . Bb5 . A5 G5 . D5 . G5 . A5 .'],
    ['Dm', 'F5 F5 . F5 . A5 . G5 F5 . D5 . F5 . A5 .'],
    ['Gm', 'G5 G5 . G5 . Bb5 . D6 C6 . Bb5 . A5 . G5 .'],
    ['A', 'A5 - - - C#6 - - - E6 - - - - - . .'],
    ['Bb', 'D6 - Bb5 . F5 - Bb5 . D6 - C6 . Bb5 - F5 .'],
    ['C', 'E6 - C6 . G5 - C6 . E6 - D6 . C6 - G5 .'],
    ['Dm', 'F6 - E6 D6 - A5 - D6 F6 - E6 D6 - A5 - D6'],
    ['A', 'C#6 - A5 - E5 - A5 - C#6 E6 C#6 A5 E5 A5 C#6 E6']
  ]
}
const SONG = ['A', 'B', 'A', 'C'].flatMap((part) => TUNE[part]!)

const total = Math.round(SONG.length * 16 * STEP * RATE)
const out = new Float32Array(total)

/** Adds a sound; past the end it goes on at the beginning. */
function mix(start: number, length: number, at: (t: number) => number): void {
  const from = Math.round(start * RATE)
  const n = Math.round(length * RATE)
  for (let i = 0; i < n; i++) out[(from + i) % total]! += at(i / RATE)
}

/** Harmonics of a pulse as wide as `width`, up to where the old console's highs ended. */
function pulse(freq: number, width: number): (t: number) => number {
  const parts: [number, number][] = []
  for (let k = 1; k * freq < 9_000 && k <= 24; k++) parts.push([TAU * freq * k, (2 / (Math.PI * k)) * Math.sin(Math.PI * k * width) * Math.exp(-k * 0.045)])
  return (t) => {
    let v = 0
    for (const [w, a] of parts) v += a * Math.cos(w * t)
    return v
  }
}

function lead(start: number, length: number, freq: number, loud: number): void {
  const [a, b] = [pulse(freq * 1.003, 0.28), pulse(freq * 0.997, 0.42)]
  mix(start, length + 0.06, (t) => {
    const env = Math.min(1, t / 0.006) * (0.72 + 0.28 * Math.exp(-t * 9)) * (t > length ? Math.max(0, 1 - (t - length) / 0.06) : 1)
    // The vibrato of held notes.
    const bent = t + (t > 0.16 ? 0.00007 * Math.sin(TAU * 6 * t) * Math.min(1, (t - 0.16) * 8) : 0)
    return loud * env * (a(bent) + b(bent))
  })
}

function bass(start: number, freq: number, loud: number): void {
  const tone = pulse(freq, 0.5)
  mix(start, 0.15, (t) => loud * (tone(t) + 0.7 * Math.sin(TAU * freq * t)) * Math.min(1, t / 0.004) * Math.exp(-t * 9) * Math.min(1, (0.15 - t) / 0.02))
}

function noiseSource(seed: number): () => number {
  let s = seed | 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 2 ** 31 - 1
  }
}

const kick = (start: number, loud = 1) => mix(start, 0.22, (t) => loud * 0.95 * Math.sin(TAU * (46 * t + (120 * (1 - Math.exp(-t * 42))) / 42)) * Math.exp(-t * 13))
const tom = (start: number, freq: number, loud: number) => mix(start, 0.3, (t) => loud * Math.sin(TAU * (freq * t + (freq * (1 - Math.exp(-t * 20))) / 30)) * Math.exp(-t * 9))
function snare(start: number, loud: number): void {
  const noise = noiseSource(Math.round(start * 997) + 3)
  mix(start, 0.18, (t) => loud * (0.62 * noise() * Math.exp(-t * 24) + 0.5 * Math.sin(TAU * 190 * t) * Math.exp(-t * 30)))
}
function hat(start: number, loud: number, open: boolean): void {
  const noise = noiseSource(Math.round(start * 1009) + 11)
  let before = 0
  mix(start, open ? 0.14 : 0.05, (t) => {
    const x = noise()
    const high = x - before
    before = x
    return loud * high * Math.exp(-t * (open ? 22 : 75))
  })
}

SONG.forEach(([chord, line], bar) => {
  const at = bar * 16 * STEP
  const [root, notes] = CHORDS[chord]!
  const part = Math.floor(bar / 8)
  const steps = line.split(' ')
  if (steps.length !== 16) throw new Error(`Compasso ${bar + 1}: ${steps.length} passos`)
  const last = bar % 8 === 7
  steps.forEach((name, i) => {
    if (name === '-' || name === '.') return
    let held = 1
    while (steps[i + held] === '-') held++
    const [start, length] = [at + i * STEP, held * STEP * 0.92]
    lead(start, length, pitch(name), 0.2)
    // An echo, three steps behind.
    lead(start + 3 * STEP, length, pitch(name), 0.055)
    // The second time around, someone sings along a octave below.
    if (part >= 2) lead(start, length, pitch(name) / 2, 0.09)
  })
  // A gallop in octaves.
  for (let i = 0; i < 16; i++) if (i % 4 !== 1) bass(at + i * STEP, pitch(root) * (i % 4 === 3 ? 2 : 1), i % 4 === 0 ? 0.42 : 0.31)
  // The arpeggio, up and down.
  const run = [0, 1, 2, 3, 2, 1, 2, 3]
  for (let i = 0; i < 16; i++) {
    const tone = pulse(pitch(notes[run[i % 8]!]!) * (part % 2 ? 2 : 1), 0.18)
    mix(at + i * STEP, 0.1, (t) => 0.075 * tone(t) * Math.min(1, t / 0.003) * Math.exp(-t * 22) * Math.min(1, (0.1 - t) / 0.01))
  }
  // Brass on the first beat of every other bar.
  if (bar % 2 === 0) for (const n of notes.slice(0, 3)) lead(at, STEP * 2.6, pitch(n), 0.055)
  for (let i = 0; i < 16; i++) {
    const t = at + i * STEP
    if (i % 4 === 0 || (part === 3 && i % 4 === 2) || i === 10) kick(t, i === 10 ? 0.7 : 1)
    if (last && i >= 8) tom(t, [210, 190, 165, 150, 130, 115, 100, 88][i - 8]!, 0.55)
    else {
      if (i % 8 === 4) snare(t, 0.62)
      if (i === 15 && bar % 4 === 1) snare(t, 0.32)
      hat(t, i % 4 === 2 ? 0.2 : 0.11, i % 4 === 2)
    }
  }
})

const half = new Float32Array(Math.floor(total / 2))
let peak = 0
for (let i = 0; i < half.length; i++) {
  half[i] = Math.tanh((out[2 * i]! + out[2 * i + 1]!) * 0.62)
  peak = Math.max(peak, Math.abs(half[i]!))
}
for (let i = 0; i < half.length; i++) half[i] = (half[i]! / peak) * 0.9
writeFileSync(new URL('../../src/renderer/src/assets/arena/sounds/music.wav', import.meta.url), encodeWav(half, RATE / 2))
// How it came out, for who cannot listen: the loudness overall, and how the end meets the beginning.
const rms = Math.sqrt(half.reduce((a, v) => a + v * v, 0) / half.length)
console.log(`${(half.length / (RATE / 2)).toFixed(2)} s, ${(20 * Math.log10(rms)).toFixed(1)} dB, emenda ${Math.abs(half[0]! - half.at(-1)!).toFixed(3)}`)
for (const [chord, line] of SONG) {
  const allowed = CHORDS[chord]![1].map((n) => n.replace(/\d/, ''))
  const strong = line.split(' ')[0]!.replace(/\d/, '')
  if (!allowed.includes(strong)) console.log('fora do acorde:', chord, line)
}
