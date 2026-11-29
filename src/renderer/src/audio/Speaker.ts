import { useEffect, useRef } from 'react'
import { api } from '../api'
import { mediaSrc } from '../media'
import type { AudioLike } from './AlarmPlayer'

/**
 * Plays spoken announcements one after another on an audio output: asks the main process for the
 * sentence's sound (made with Windows' voices, then kept), then plays it to the end before the
 * next one.
 */
export class Speaker {
  private queue: Promise<void> = Promise.resolve()
  private deviceId = ''

  constructor(
    private readonly speak: (ssml: string) => Promise<string | null> = (ssml) => api().speak(ssml),
    private readonly createAudio: () => AudioLike = () => new Audio()
  ) {}

  setDevice(deviceId: string): void {
    this.deviceId = deviceId
  }

  say(ssml: string, volume: number): void {
    this.queue = this.queue.then(() => this.play(ssml, volume)).catch(() => undefined)
  }

  private async play(ssml: string, volume: number): Promise<void> {
    const file = await this.speak(ssml)
    if (!file) return
    const el = this.createAudio()
    el.src = mediaSrc(file)
    el.volume = Math.max(0, Math.min(1, volume))
    if (this.deviceId && el.setSinkId) await el.setSinkId(this.deviceId).catch(() => undefined)
    await new Promise<void>((resolve) => {
      el.onended = () => resolve()
      el.onerror = () => resolve()
      el.play().catch(() => resolve())
    })
  }
}

/** A speaker for this window, on the given audio output. */
export function useSpeaker(deviceId: string): Speaker {
  const speaker = useRef<Speaker | null>(null)
  if (!speaker.current) speaker.current = new Speaker()
  useEffect(() => speaker.current!.setDevice(deviceId), [deviceId])
  return speaker.current
}
