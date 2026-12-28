import { useEffect, useRef } from 'react'
import { drawCues, drawOnTv, FINALE_MS, INTRO_MS, type Draw, type DrawCue, type DrawKind, type DrawSound } from '@shared/draw'
import type { Championship } from '@shared/model'
import type { AudioLike } from './AlarmPlayer'

/** Made by scripts/arena/sounds.ts. */
const files = import.meta.glob<string>('../assets/arena/sounds/*.wav', { eager: true, query: '?url', import: 'default' })
/** How many different duels there are. */
const CLASHES = 5

/** The ships and the chariots meet, and leave, with sounds of their own. */
const OWN: Partial<Record<DrawKind, { clash: string; out: string }>> = { naval: { clash: 'shot', out: 'sink' }, race: { clash: 'wheels', out: 'crash' } }
const OWN_CLASHES = 3

export const drawSoundUrl = (sound: DrawSound, n: number, kind: DrawKind = 'battle'): string => {
  const own = OWN[kind]
  const name = sound === 'clash' ? (own ? `${own.clash}${n % OWN_CLASHES}` : `clash${n % CLASHES}`) : sound === 'out' && own ? own.out : sound
  return files[`../assets/arena/sounds/${name}.wav`]!
}

/** A tick comes every 250 ms: what falls before the next one is set now, to sound on time. */
const AHEAD_MS = 400
/** Seen later than this (the window opened in the middle), the draw is joined from where it is. */
const JUST_STARTED_MS = 1_500
/** A break's draw stays behind the conversation; a short one is what everyone is watching. */
const LONG_MS = 120_000

const LOUD: Record<DrawSound, number> = { march: 0.6, horns: 0.75, clash: 0.45, out: 0.7, drums: 0.8, winner: 1 }

const loudness = (d: Draw, cue: DrawCue) => LOUD[cue.sound] * (d.lengthMs >= LONG_MS && (cue.sound === 'clash' || cue.sound === 'out') ? 0.5 : 1)

/** The fight's music, under everything else (scripts/arena/music.ts): how long it is before it starts over. */
export const MUSIC_MS = 47_407
const MUSIC_LOUD = 0.42
export const musicUrl = (): string => files['../assets/arena/sounds/music.wav']!

/** How loud the music is: it comes in with the fight, and goes down for the drums that announce the end. */
export function musicLevel(d: Draw, now: number): number {
  const [start, end] = [d.at + INTRO_MS, d.at + d.lengthMs]
  if (d.out.length === 0 || now < start || now >= end) return 0
  return MUSIC_LOUD * (d.lengthMs >= LONG_MS ? 0.55 : 1) * Math.min(1, (now - start) / 1000 + 0.3, (end - now) / FINALE_MS + 0.1)
}

/** Plays the draw's sounds on one audio output, each at its time. */
export class DrawSoundPlayer {
  private deviceId = ''
  private volume = 1
  /** Until when each draw's sounds are already set, by when it was drawn. */
  private until = new Map<number, number>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private playing = new Map<AudioLike, number>()
  private music: { at: number; el: AudioLike } | null = null

  constructor(private readonly createAudio: () => AudioLike = () => new Audio()) {}

  setDevice(deviceId: string): void {
    this.deviceId = deviceId
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume))
    for (const [el, loud] of this.playing) el.volume = loud * this.volume
  }

  tick(draws: Draw[], now: number): void {
    const going = new Set(draws.map((d) => d.at))
    // Taken off, or replaced: silence at once.
    if ([...this.until.keys()].some((at) => !going.has(at))) this.stop()
    for (const at of this.until.keys()) if (!going.has(at)) this.until.delete(at)
    this.playMusic(draws.find((d) => musicLevel(d, now) > 0), now)
    for (const d of draws) {
      const from = this.until.get(d.at) ?? (now - d.at <= JUST_STARTED_MS ? d.at : now)
      const to = now + AHEAD_MS
      if (to <= from) continue
      this.until.set(d.at, to)
      for (const cue of drawCues(d, from, to)) {
        const timer = setTimeout(() => {
          this.timers.delete(timer)
          void this.play(cue, loudness(d, cue), d.kind)
        }, Math.max(0, cue.at - now))
        this.timers.add(timer)
      }
    }
  }

  stop(): void {
    this.music = null
    for (const t of this.timers) clearTimeout(t)
    this.timers.clear()
    for (const el of this.playing.keys()) el.pause()
    this.playing.clear()
  }

  /** One music at a time, however many draws; opened in the middle, it goes on from where it would be. */
  private playMusic(d: Draw | undefined, now: number): void {
    if (this.music && this.music.at !== d?.at) {
      this.music.el.pause()
      this.playing.delete(this.music.el)
      this.music = null
    }
    if (!d || (this.volume === 0 && !this.music)) return
    const loud = musicLevel(d, now)
    if (this.music) {
      this.playing.set(this.music.el, loud)
      this.music.el.volume = loud * this.volume
      return
    }
    const el = this.createAudio()
    el.loop = true
    this.music = { at: d.at, el }
    void this.start(el, musicUrl(), loud, ((now - d.at - INTRO_MS) % MUSIC_MS) / 1000)
  }

  private async play(cue: DrawCue, loud: number, kind?: DrawKind): Promise<void> {
    if (this.volume === 0) return
    await this.start(this.createAudio(), drawSoundUrl(cue.sound, cue.n, kind), loud)
  }

  private async start(el: AudioLike, src: string, loud: number, from = 0): Promise<void> {
    el.src = src
    if (from > 0.5) el.currentTime = from
    el.volume = loud * this.volume
    this.playing.set(el, loud)
    const done = () => void this.playing.delete(el)
    el.onended = done
    el.onerror = done
    if (this.deviceId && el.setSinkId) await el.setSinkId(this.deviceId).catch(() => undefined)
    // Stopped while the output was being chosen.
    if (this.playing.has(el)) await el.play().catch(done)
  }
}

/** The sounds of the draws going on among these championships, on this output. */
export function useDrawSounds(championships: Championship[], now: number, deviceId: string, volume: number): void {
  const ref = useRef<DrawSoundPlayer | null>(null)
  if (!ref.current) ref.current = new DrawSoundPlayer()
  const player = ref.current
  useEffect(() => player.setDevice(deviceId), [player, deviceId])
  useEffect(() => player.setVolume(volume), [player, volume])
  useEffect(() => player.tick(championships.flatMap((c) => drawOnTv(c, now) ?? []), now), [player, championships, now])
  useEffect(() => () => player.stop(), [player])
}
