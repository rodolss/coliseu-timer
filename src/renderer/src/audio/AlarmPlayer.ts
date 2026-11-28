import type { SoundRef } from '@shared/model'
import { soundUrl } from './synth'

/** The slice of HTMLAudioElement the player uses (lets tests pass a fake). */
export interface AudioLike {
  src: string
  loop: boolean
  volume: number
  currentTime: number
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
      const el = this.createAudio()
      el.src = src
      el.loop = true
      el.volume = alarm.volume
      this.route(el, this.deviceId)
      this.playing.set(alarm.id, { el, key })
      this.start(el)
    }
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

  private start(el: AudioLike): void {
    el.play().then(
      () => this.onBlocked(false),
      () => this.onBlocked(true)
    )
  }
}
