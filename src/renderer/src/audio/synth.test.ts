import { expect, test } from 'vitest'
import { BUILTIN_SOUNDS, soundUrl, synthesize } from './synth'
import { encodeWav } from './wav'

const ascii = (bytes: Uint8Array, start: number, length: number): string =>
  String.fromCharCode(...bytes.slice(start, start + length))

test('encodeWav writes a 16-bit mono PCM WAV header', () => {
  const wav = encodeWav(new Float32Array(10), 44100)
  expect(wav.length).toBe(44 + 20)
  expect(ascii(wav, 0, 4)).toBe('RIFF')
  expect(ascii(wav, 8, 4)).toBe('WAVE')
  const view = new DataView(wav.buffer)
  expect(view.getUint32(24, true)).toBe(44100)
  expect(view.getUint16(22, true)).toBe(1)
  expect(view.getUint16(34, true)).toBe(16)
  expect(view.getUint32(40, true)).toBe(20)
})

test('encodeWav clips samples to the 16-bit range', () => {
  const wav = encodeWav(Float32Array.from([2, -2]), 8000)
  const view = new DataView(wav.buffer)
  expect(view.getInt16(44, true)).toBe(32767)
  expect(view.getInt16(46, true)).toBe(-32768)
})

test.each(['beep', 'bell', 'siren'] as const)('synthesize(%s) is a 1.6 s loop within [-1, 1]', (id) => {
  const samples = synthesize(id)
  expect(samples.length).toBe(70560)
  const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  expect(peak).toBeGreaterThan(0.1)
  expect(peak).toBeLessThanOrEqual(1)
})

test('soundUrl resolves each kind of sound', () => {
  expect(soundUrl({ kind: 'builtin', id: 'classic' })).toBe('./sounds/alarm.mp3')
  expect(soundUrl({ kind: 'builtin', id: 'beep' })).toMatch(/^data:audio\/wav;base64,UklGR/)
  expect(soundUrl({ kind: 'file', file: 'abc.mp3', label: 'meu som.mp3' })).toBe('coliseu-media://media/abc.mp3')
})

test('the built-in list labels every sound in Portuguese', () => {
  expect(BUILTIN_SOUNDS).toEqual([
    { id: 'classic', label: 'Alarme clássico' },
    { id: 'beep', label: 'Bipe' },
    { id: 'bell', label: 'Sino' },
    { id: 'siren', label: 'Sirene' }
  ])
})
