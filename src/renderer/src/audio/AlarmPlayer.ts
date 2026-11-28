import type { SoundRef } from '@shared/model'
import { soundUrl } from './synth'

/** Used whenever a chosen sound cannot play: a time-up must never be silent. */
const FALLBACK_URL = soundUrl({ kind: 'builtin', id: 'classic' })

/** The slice of HTMLAudioElement the player uses (lets tests pass a fake). */
export interface AudioLike {
  src: string
  loop: boolean
  volume: number
  currentTime: number
  onerror: ((...args: any[]) => unknown) | null
  play(): Promise<void>
  pause(): void
  setSinkId?(deviceId: string): Promise<void>
}

export interface ActiveAlarm {
  id: string
  sound: SoundRef
  volume: number
}

interface Playing {
  el: AudioLike
  key: string
}

/** Keeps one looping audio element per active alarm, on the chosen output device. */
export class AlarmPlayer {
  private playing = new Map<string, Playing>()
  private previewEl: AudioLike | null = null
  private deviceId = ''

  constructor(
    private readonly createAudio: () => AudioLike = () => new Audio(),
    private readonly onBlocked: (blocked: boolean) => void = () => undefined
  ) {}

  setDevice(deviceId: string): void {
    if (deviceId === this.deviceId) return
    this.deviceId = deviceId
    for (const { el } of this.playing.values()) this.route(el, deviceId)
  }

  sync(active: ActiveAlarm[]): void {
    const wanted = new Set(active.map((a) => a.id))
    for (const [id, { el }] of this.playing) {
      if (!wanted.has(id)) {
        el.pause()
        this.playing.delete(id)
      }
    }
    for (const alarm of active) {
      const src = soundUrl(alarm.sound)
      const key = `${src}|${alarm.volume}`
      const current = this.playing.get(alarm.id)
      if (current?.key === key) continue
      if (current) current.el.pause()
      this.playing.set(alarm.id, { el: this.loop(alarm.id, src, alarm.volume), key })
    }
  }

  private loop(id: string, src: string, volume: number): AudioLike {
    const el = this.createAudio()
    el.src = src
    el.loop = true
    el.volume = volume
    el.onerror = () => this.fallBack(id, el, volume)
    this.route(el, this.deviceId)
    this.start(el, () => this.fallBack(id, el, volume))
    return el
  }

  /** Replaces a sound that failed to load or play with the classic alarm, keeping its sync key. */
  private fallBack(id: string, failed: AudioLike, volume: number): void {
    const entry = this.playing.get(id)
    if (!entry || entry.el !== failed || failed.src === FALLBACK_URL) return
    failed.onerror = null
    failed.pause()
    this.playing.set(id, { el: this.loop(id, FALLBACK_URL, volume), key: entry.key })
  }

  /** Retry after the operator interacted with the page (autoplay unlock). */
  retry(): void {
    for (const { el } of this.playing.values()) this.start(el)
  }

  preview(sound: SoundRef, volume: number, deviceId: string): void {
    this.previewEl?.pause()
    const el = this.createAudio()
    el.src = soundUrl(sound)
    el.loop = false
    el.volume = volume
    this.route(el, deviceId)
    this.previewEl = el
    this.start(el)
  }

  stopPreview(): void {
    this.previewEl?.pause()
    this.previewEl = null
  }

  dispose(): void {
    for (const { el } of this.playing.values()) el.pause()
    this.playing.clear()
    this.stopPreview()
  }

  private route(el: AudioLike, deviceId: string): void {
    if (deviceId && el.setSinkId) el.setSinkId(deviceId).catch(() => undefined)
  }

  /** NotAllowedError means autoplay was blocked (a click unlocks it); anything else means the sound itself failed. */
  private start(el: AudioLike, onFailure: () => void = () => undefined): void {
    el.play().then(
      () => this.onBlocked(false),
      (error: unknown) => {
        if ((error as { name?: string } | null)?.name === 'NotAllowedError') this.onBlocked(true)
        else onFailure()
      }
    )
  }
}
