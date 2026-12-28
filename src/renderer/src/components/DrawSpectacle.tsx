import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { fightAt, FINALE_MS, FLIGHT_AT_MS, INTRO_MS, isFighting, outAt, type Draw } from '@shared/draw'
import chariotsUrl from '../assets/arena/chariots.webp'
import fightersUrl from '../assets/arena/fighters.webp'
import navalFlightUrl from '../assets/arena/naval-flight.webm'
import navalLoopUrl from '../assets/arena/naval.webm'
import navalUrl from '../assets/arena/naval.webp'
import pixelUrl from '../assets/arena/pixel.webm'
import raceFlightUrl from '../assets/arena/race-flight.webm'
import raceLoopUrl from '../assets/arena/race.webm'
import raceUrl from '../assets/arena/race.webp'
import shipsUrl from '../assets/arena/ships.webp'
import spinaUrl from '../assets/arena/spina.webp'
import '../styles/draw.css'
import { FLIGHT_MS, flightAt, project, SEA, seatAt } from './arena-camera'
import { type Burst, type BurstKind, FxPlayer, PIXEL } from './arena-fx'
import { isLight, useLight } from './arena-pace'
import { type Craft, FRONT, LOST_MS, type Show, ShowMotion } from './arena-shows'
import { Entrance, entranceBursts } from './DrawArena'
import { DrawHud, Light, shortNames } from './DrawHud'

const PICTURES: Record<Show, { still: string; flight: string; loop: string; crafts: string }> = {
  naval: { still: navalUrl, flight: navalFlightUrl, loop: navalLoopUrl, crafts: shipsUrl },
  race: { still: raceUrl, flight: raceFlightUrl, loop: raceLoopUrl, crafts: chariotsUrl }
}

/** ships.webp and chariots.webp (scripts/arena/racers.py): a column for each heading, three steps for each of the eight. */
const HEADINGS = 24
const STEPS = 3
const SKINS = 8
/** A cell is this many times as wide as its craft is long; where in it the craft stands. */
const CELL: Record<Show, number> = { naval: 80 / 60, race: 80 / 48 }
const MIDDLE = [0.44, 0.6] as const
const STEP_MS: Record<Show, number> = { naval: 260, race: 85 }
/** The fighters' picture: 38 frames across, the last but two cheering. */
const CHEER = 32
const FRAMES = 38
/** With more than this on the sand, only the duel's names are written. */
const MAX_NAMES = 26
const MAX_SEATED_NAMES = 24

export const headingColumn = (heading: number): number => ((Math.round((heading + 90) / (360 / HEADINGS)) % HEADINGS) + HEADINGS) % HEADINGS

/** A picture opened away from the page's own work, before it is needed: opening the big ones while they are drawn would stop everything for a moment. */
class Sheet {
  bitmap: ImageBitmap | null = null
  private closed = false

  constructor(src: string) {
    const i = new Image()
    i.src = src
    void i
      .decode()
      .then(() => createImageBitmap(i))
      .then((b) => (this.closed ? b.close() : (this.bitmap = b)))
      .catch(() => undefined)
  }

  /** They are big: given back at once, not when the browser remembers to. */
  close(): void {
    this.closed = true
    this.bitmap?.close()
    this.bitmap = null
  }
}

/** The light mode draws on a canvas this wide; otherwise as wide as a Full HD TV. */
const LIGHT_WIDTH = 1280
const FULL_WIDTH = 1920

/** Everything that moves on the sand or the water, drawn picture by picture from the draw and the time. */
class Player {
  private frame = 0
  private last = 0
  private odd = false
  private readonly crafts: Sheet
  private readonly spina: Sheet | null
  private readonly people = new Sheet(fightersUrl)
  /** The written names, each drawn once. */
  private readonly labels = new Map<string, HTMLCanvasElement>()
  private readonly g: CanvasRenderingContext2D | null
  private readonly font: string
  private readonly trail = new Map<string, number>()

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly fx: FxPlayer,
    private readonly motion: ShowMotion,
    private readonly names: Map<string, string>
  ) {
    this.g = canvas.getContext('2d')
    this.crafts = new Sheet(PICTURES[motion.show].crafts)
    this.spina = motion.show === 'race' ? new Sheet(spinaUrl) : null
    this.font = getComputedStyle(canvas).fontFamily
    this.last = Date.now()
    this.frame = requestAnimationFrame(this.draw)
  }

  stop(): void {
    cancelAnimationFrame(this.frame)
    for (const s of [this.crafts, this.spina, this.people]) s?.close()
  }

  private get floor(): number {
    return this.motion.show === 'naval' ? SEA : 0
  }

  private burst(kind: BurstKind, x: number, y: number, z: number, size: number, at = 0, dir = 1): Burst {
    const p = project(x, y, z + this.floor)
    return { kind, at, x: p.x, y: p.y, size: (size * p.scale) / 100, dir, seed: Math.floor(this.last / 7) % 100_000 }
  }

  /** What happened since the last picture. */
  private effects(from: number, now: number, seen: Craft[]): void {
    const { motion } = this
    const { draw, show } = motion
    const due = (at: number) => at > from && at <= now
    const bursts: Burst[] = []
    draw.out.forEach((id, n) => {
      const at = outAt(draw, n)
      if (!due(at)) return
      const c = motion.craftAt(id, at)
      if (!c) return
      const size = Math.max(0.8, c.long * 0.9)
      bursts.push(this.burst('boom', c.x, c.y, 0.2, size * 0.62), this.burst('debris', c.x, c.y, 0.2, size))
      if (show === 'naval') for (const [k, late] of [500, 1100, 1700].entries()) bursts.push({ ...this.burst('splash', c.x + (k - 1) * 0.25 * c.long, c.y, 0, size * 0.8, late), seed: n * 10 + k })
      else {
        const down = motion.craftAt(id, at + LOST_MS.race * 0.6)
        if (down) bursts.push(this.burst('land', down.x, down.y, 0, size * 1.4, LOST_MS.race * 0.6))
      }
    })
    const beat = motion.beatAt(now)
    if (show === 'naval') {
      for (const s of [...(beat > 0 ? motion.shots(beat - 1) : []), ...motion.shots(beat)]) {
        if (due(s.at)) {
          const c = motion.craftAt(s.from, s.at)
          if (c) bursts.push(this.burst('dust', c.x, c.y, 0.3, c.long * 0.9))
        }
        if (due(s.at + s.ms)) {
          const c = motion.craftAt(s.to, s.at + s.ms)
          if (c) bursts.push(s.hits ? this.burst('hit', c.x, c.y, 0.25, c.long) : this.burst('splash', c.x + 0.45 * c.long, c.y - 0.3 * c.long, 0, c.long * 0.75))
        }
      }
    } else {
      // Wheel against wheel.
      const pair = seen.filter((c) => c.duel)
      const [a, b] = pair
      if (a && b && now < motion.aloneAt && Math.floor(now / 760) !== Math.floor(from / 760)) bursts.push(this.burst(Math.floor(now / 760) % 3 ? 'hit' : 'clang', (a.x + b.x) / 2, (a.y + b.y) / 2, 0.15, 0.9))
    }
    if (due(motion.aloneAt + 2300)) for (const k of [0, 1, 2]) bursts.push(this.burst('gold', (k - 1) * 0.9, FRONT[show].y, 0.9, 1.6, k * 500))
    // Foam or dust behind each one; in a crowd, less from each.
    const every = (show === 'naval' ? 190 : 210) * Math.max(1, seen.length / 16)
    for (const c of seen) {
      if (c.lost > 0 || (c.winner && now > motion.aloneAt + 2000) || now - (this.trail.get(c.id) ?? 0) < every) continue
      this.trail.set(c.id, now)
      const back = ((c.heading + 180) * Math.PI) / 180
      bursts.push({ ...this.burst(show === 'naval' ? 'wake' : 'dust', c.x + Math.cos(back) * c.long * 0.45, c.y + Math.sin(back) * c.long * 0.45, 0, c.long * (show === 'naval' ? 0.9 : 0.5), 0, Math.cos(back) < 0 ? 1 : -1), seed: (c.index * 131 + Math.floor(now / 50)) % 99_991 })
    }
    this.fx.add(bursts)
  }

  private craft(g: CanvasRenderingContext2D, c: Craft, k: number, now: number): void {
    const { show } = this.motion
    const bob = show === 'naval' && !c.lost ? 0.03 * Math.sin(now / 420 + c.index * 1.7) : 0
    const p = project(c.x, c.y, this.floor + c.z + bob, k)
    const size = c.long * CELL[show] * p.scale
    const sheet = this.crafts.bitmap!
    const cell = sheet.width / HEADINGS
    const still = c.winner && now > this.motion.aloneAt + 2600 && show === 'race'
    const step = still ? 0 : Math.floor(now / STEP_MS[show] + c.index) % STEPS
    const [sx, sy] = [headingColumn(c.heading) * cell, ((c.index % SKINS) * STEPS + step) * cell]
    // Nearly all of them: nothing to turn, to cut or to put back.
    if (!c.lost) {
      g.drawImage(sheet, sx, sy, cell, cell, p.x - size * MIDDLE[0], p.y - size * MIDDLE[1], size, size)
      return
    }
    g.save()
    g.translate(p.x, p.y)
    {
      if (show === 'naval') {
        // It leans and goes under: nothing shows below the water.
        g.globalAlpha *= Math.min(1, (1 - c.lost) * 5)
        g.beginPath()
        g.rect(-size, -size * 1.4, size * 2, size * (1.4 + 0.2 * (1 - c.lost)))
        g.clip()
        g.translate(0, size * 0.62 * c.lost ** 1.5)
        g.rotate((c.index % 2 ? 1 : -1) * 0.75 * Math.min(1, c.lost * 1.4))
      } else {
        g.globalAlpha *= Math.min(1, (1 - c.lost) * 3)
        g.rotate((c.index % 2 ? 1 : -1) * Math.sin(Math.min(1, c.lost * 1.7) * Math.PI) * 0.9)
      }
    }
    g.drawImage(sheet, sx, sy, cell, cell, -size * MIDDLE[0], -size * MIDDLE[1], size, size)
    g.restore()
  }

  private name(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, red: boolean): void {
    const key = `${text}|${size}|${red}`
    let label = this.labels.get(key)
    // Twice the size it is seen at, so that it stays sharp when the camera comes closer.
    const k = 2
    if (!label) {
      label = document.createElement('canvas')
      const w = label.getContext('2d')!
      const font = `700 ${size * k}px ${this.font}`
      w.font = font
      label.width = Math.ceil(w.measureText(text).width + size * k * 0.55)
      label.height = Math.ceil(size * k * 1.3)
      w.font = font
      w.textAlign = 'center'
      w.fillStyle = red ? '#e10613' : 'rgba(20, 6, 2, 0.72)'
      w.beginPath()
      w.roundRect(0, 0, label.width, label.height, size * k * 0.25)
      w.fill()
      w.fillStyle = '#fff'
      w.fillText(text, label.width / 2, size * k * 0.98)
      this.labels.set(key, label)
    }
    g.imageSmoothingEnabled = true
    g.drawImage(label, x - label.width / k / 2, y - label.height / k, label.width / k, label.height / k)
    g.imageSmoothingEnabled = false
  }

  private readonly draw = (): void => {
    this.frame = requestAnimationFrame(this.draw)
    const g = this.g
    if (!g || !this.crafts.bitmap) return
    // The light mode draws every other picture.
    this.odd = !this.odd
    const light = isLight(this.canvas)
    if (this.odd && light) return
    const wide = light ? LIGHT_WIDTH : FULL_WIDTH
    if (this.canvas.width !== wide) {
      this.canvas.width = wide
      this.canvas.height = (wide * 9) / 16
    }
    const now = Date.now()
    const { motion } = this
    const { draw, everyone } = motion
    const k = flightAt(now - draw.at)
    const from = this.last
    this.last = now
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (k < 0.78) return
    g.setTransform(this.canvas.width / 1600, 0, 0, this.canvas.height / 900, 0, 0)
    g.imageSmoothingEnabled = false
    const shown = Math.min(1, (k - 0.78) / 0.18)
    g.globalAlpha = shown
    const seen = everyone.flatMap((id) => motion.craftAt(id, now) ?? [])
    const alive = seen.filter((c) => c.lost === 0).length
    const over = !isFighting(draw, now)

    // Those who are out, in the stands.
    const gone = draw.out.filter((_, n) => now >= outAt(draw, n) + LOST_MS[motion.show])
    const people = this.people.bitmap
    const cell = people ? people.height / SKINS : 0
    gone.forEach((id, n) => {
      const seat = seatAt(n, draw.out.length)
      const p = project(seat.x, seat.y, seat.z)
      const size = p.scale * (draw.out.length <= 24 ? 0.98 : 0.72)
      const i = everyone.indexOf(id)
      if (people) g.drawImage(people, (CHEER + (Math.floor(now / 170 + i) % 4)) * (people.width / FRAMES), (i % SKINS) * cell, cell, cell, p.x - size / 2, p.y - size * 0.875, size, size)
      if (!over && draw.out.length <= MAX_SEATED_NAMES) this.name(g, this.names.get(id) ?? '', p.x, p.y - size * 0.78, 15, false)
    })

    // From the far side to the near one, the middle of the track among them.
    seen.sort((a, b) => b.y - a.y)
    let wall = this.spina?.bitmap
    const middle = () => {
      if (wall && k === 1) g.drawImage(wall, 0, 0, 1600, 900)
      wall = undefined
    }
    for (const c of seen) {
      if (c.y < 0) middle()
      this.craft(g, c, k, now)
    }
    middle()
    if (!over)
      for (const c of [...seen].sort((a, b) => Number(a.duel) - Number(b.duel))) {
        if (!c.duel && !c.lost && alive > MAX_NAMES) continue
        if (c.winner && now > motion.aloneAt) continue
        const p = project(c.x, c.y, this.floor + c.z, k)
        g.globalAlpha = shown * Math.min(1, (1 - c.lost) * 2)
        this.name(g, this.names.get(c.id) ?? '', p.x, p.y - c.long * p.scale * (motion.show === 'naval' ? 0.62 : 0.5), c.duel ? 25 : alive <= 14 ? 20 : 16, c.duel || c.lost > 0)
      }

    // The burning shots.
    if (motion.show === 'naval') {
      const beat = motion.beatAt(now)
      for (const s of [...(beat > 0 ? motion.shots(beat - 1) : []), ...motion.shots(beat)]) {
        const f = (now - s.at) / s.ms
        if (f < 0 || f > 1) continue
        const [a, b] = [motion.craftAt(s.from, now), motion.craftAt(s.to, now)]
        if (!a || !b) continue
        for (let i = 5; i >= 0; i--) {
          const at = f - i * 0.045
          if (at < 0) continue
          const p = project(a.x + (b.x - a.x) * at, a.y + (b.y - a.y) * at, this.floor + 0.35 + Math.sin(at * Math.PI) * 0.9)
          const size = Math.round((0.13 - i * 0.015) * p.scale * Math.max(0.6, a.long))
          g.fillStyle = i === 0 ? '#fff3c4' : i < 3 ? '#ffb02e' : '#ff5a1f'
          g.fillRect(p.x - size / 2, p.y - size / 2, size, size)
        }
      }
    }
    // Opened in the middle, or the window was asleep: from here on.
    if (k === 1 && now - from < 1000) this.effects(from, now, seen)
  }
}

interface Props {
  draw: Draw
  nameOf: Map<string, string>
  now: number
}

/** A moment of the draw that comes by itself, on time: ticks come only four times a second. */
function useReached(elapsed: number, at: number): boolean {
  const [reached, setReached] = useState(elapsed >= at)
  useEffect(() => {
    if (reached) return
    const timer = setTimeout(() => setReached(true), at - elapsed)
    return () => clearTimeout(timer)
  }, [reached, elapsed, at])
  return reached
}

/** A video of the scenery, ready from the start and played from when its time comes. */
function Scene({ src, from, playing, loop = false }: { src: string; from: number; playing: boolean; loop?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video || !playing) return
    if (from > 300) video.currentTime = from / 1000
    void video.play()?.catch(() => undefined)
  }, [playing, from])
  return <video ref={ref} className="arena__picture arena__scene" style={{ visibility: playing ? 'visible' : 'hidden' }} src={src} loop={loop} muted playsInline preload="auto" />
}

/**
 * The draw as a sea battle in the flooded Coliseum, or as a chariot race: pixel art on 3D models, with
 * the light and the depth of a miniature. The scenery and the crafts come from Blender; where each one
 * is comes from the draw and the time (arena-shows.ts).
 */
export function DrawSpectacle({ draw, nameOf, now }: Props) {
  const light = useLight()
  const show: Show = draw.kind === 'race' ? 'race' : 'naval'
  const pictures = PICTURES[show]
  const [elapsed] = useState(() => Math.max(0, now - draw.at))
  const flying = useReached(elapsed, FLIGHT_AT_MS)
  const above = useReached(elapsed, FLIGHT_AT_MS + FLIGHT_MS)
  const since = now - draw.at
  const { beat, gone, duel } = fightAt(draw, now)
  const alone = gone === draw.out.length && since >= draw.lengthMs - FINALE_MS
  const everyone = [...draw.out, draw.winner].filter((id) => nameOf.has(id)).sort()
  const names = shortNames(nameOf, everyone)

  const camera = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const sparks = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    // No drawing where the tests run.
    if (!canvas.current?.animate || !sparks.current || !camera.current) return
    const fx = new FxPlayer(sparks.current, camera.current)
    fx.add(entranceBursts(everyone.length, elapsed))
    const player = new Player(canvas.current, fx, new ShowMotion(draw, show, everyone), names)
    return () => {
      player.stop()
      fx.stop()
    }
    // Again only if it is told early: the rest of a draw never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw.at, draw.lengthMs])

  return (
    <div className={`arena arena--${show}${isFighting(draw, now) ? '' : ' arena--over'}${light ? ' arena--light' : ''}`} style={{ '--elapsed': `${elapsed}ms` } as CSSProperties} data-testid={`draw-${show}`}>
      <div ref={camera} className="arena__camera">
        <div className={`arena__stage${alone ? ' arena__stage--close' : above ? ' arena__stage--drift' : ''}`}>
          <img className="arena__picture" src={pictures.still} alt="" />
          {!light && <Scene src={pictures.loop} from={0} playing={above} loop />}
          {!above && <Scene src={pictures.flight} from={elapsed - FLIGHT_AT_MS} playing={flying} />}
          {!flying && <Scene src={pixelUrl} from={elapsed} playing />}
          {since < INTRO_MS && !above && <Entrance names={everyone.map((id) => names.get(id)!)} />}
          <canvas ref={canvas} className="arena__crafts" width={1920} height={1080} aria-hidden="true" />
          <Light />
          <canvas ref={sparks} className="arena__fx" width={1600 / PIXEL} height={900 / PIXEL} aria-hidden="true" />
        </div>
      </div>
      <DrawHud draw={draw} nameOf={nameOf} names={names} now={now} alive={everyone.length - gone} left={draw.out.slice(0, gone)} duel={above ? duel : null} beat={beat} />
    </div>
  )
}
