import type { BuiltinSoundId, SoundRef } from '@shared/model'
import { mediaSrc } from '../media'

export const BUILTIN_SOUNDS: { id: BuiltinSoundId; label: string }[] = [
  { id: 'classic', label: 'Alarme clássico' },
  { id: 'beep', label: 'Bipe' },
  { id: 'bell', label: 'Sino' },
  { id: 'siren', label: 'Sirene' }
]

const SAMPLE_RATE = 44100
const LOOP_SECONDS = 1.6

export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true) // fmt chunk size
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // byte rate
  view.setUint16(32, 2, true) // block align
  view.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => {
    const clipped = Math.max(-1, Math.min(1, s))
    view.setInt16(44 + i * 2, clipped < 0 ? clipped * 32768 : clipped * 32767, true)
  })
  return bytes
}

export function synthesize(id: Exclude<BuiltinSoundId, 'classic'>): Float32Array {
  const out = new Float32Array(Math.round(SAMPLE_RATE * LOOP_SECONDS))
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE
    out[i] = sampleAt(id, t)
  }
  return out
}

function sampleAt(id: Exclude<BuiltinSoundId, 'classic'>, t: number): number {
  const tau = 2 * Math.PI
  if (id === 'beep') {
    // Four short 1046.5 Hz beeps (the old site's fallback), then silence.
    const slot = Math.floor(t / 0.12)
    const within = t - slot * 0.12
    if (slot > 3 || within > 0.08) return 0
    const envelope = Math.min(1, within / 0.01, (0.08 - within) / 0.02)
    return 0.8 * envelope * Math.sin(tau * 1046.5 * t)
  }
  if (id === 'bell') {
    // Two bell strikes with a decaying partial series.
    const strike = t < 0.8 ? t : t - 0.8
    const decay = Math.exp(-strike * 4.5)
    const tone = Math.sin(tau * 880 * strike) + 0.5 * Math.sin(tau * 1760 * strike) + 0.25 * Math.sin(tau * 2640 * strike)
    return (0.8 * decay * tone) / 1.75
  }
  // Siren: frequency f(t) = 925 - 275·cos(2πt/L) sweeps 650→1200→650 Hz once per loop;
  // the phase is its integral so the sweep stays click-free.
  const phase = tau * (925 * t - 275 * (LOOP_SECONDS / tau) * Math.sin((tau * t) / LOOP_SECONDS))
  return 0.7 * Math.tanh(2.2 * Math.sin(phase))
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

const cache = new Map<BuiltinSoundId, string>()

export function soundUrl(sound: SoundRef): string {
  if (sound.kind === 'file') return mediaSrc(sound.file)
  if (sound.id === 'classic') return './sounds/alarm.mp3'
  let url = cache.get(sound.id)
  if (!url) {
    url = `data:audio/wav;base64,${toBase64(encodeWav(synthesize(sound.id), SAMPLE_RATE))}`
    cache.set(sound.id, url)
  }
  return url
}
