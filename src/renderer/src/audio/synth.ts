import type { BuiltinSoundId, SoundRef } from '@shared/model'
import { mediaSrc } from '../media'
import { encodeWav } from './wav'

export const BUILTIN_SOUNDS: { id: BuiltinSoundId; label: string }[] = [
  { id: 'classic', label: 'Alarme clássico' },
  { id: 'beep', label: 'Bipe' },
  { id: 'bell', label: 'Sino' },
  { id: 'siren', label: 'Sirene' }
]

const SAMPLE_RATE = 44100
const LOOP_SECONDS = 1.6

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
