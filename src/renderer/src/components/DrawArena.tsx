import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { beatMs, FINALE_MS, fightAt, FLIGHT_AT_MS, INTRO_MS, isFighting, noise, outAt, type Draw } from '@shared/draw'
import { formatTime } from '@shared/format'
import flightUrl from '../assets/arena/flight.webm'
import frontUrl from '../assets/arena/front.webp'
import topUrl from '../assets/arena/top.webp'
import windUrl from '../assets/arena/top.webm'
import '../styles/draw.css'
import { type Burst, duelBursts, FxPlayer, moveBursts, PIXEL, runBursts, type Stage, thrownBursts } from './arena-fx'
import { GATE, ROWS, SAND } from './arena-places'
import { DUELS, frameKeys, pathKeys, SKINS, THROWN, TRICKS, TRIUMPH, type Move } from './arena-moves'

interface Props {
  draw: Draw
  /** The players' names, by id. */
  nameOf: Map<string, string>
  now: number
}

/** The camera leaves the front once everyone is in, and gets above the sand. */
const FLIGHT_AT = FLIGHT_AT_MS
const FLIGHT_MS = 2_600
/** More than this walking in would be a blur. */
const MAX_WALKERS = 24
/** With more than this fighting, names would cover each other: only the duel's and those out are written. */
const MAX_NAMES = 26
const FEED = 6
/** In crowded stands only the last ones out keep their names. */
const MAX_SEATED_NAMES = 44
const LAST_SEATED_NAMES = 12

/** In a crowd only some show off: the TV has to keep up. */
const MAX_TRICKS = 14
/** The time to take the new place, before each duel. */
const RUN_MS = 1_400
/** The run of .fighter from one place to another. */
const MOVE_MS = 1_500
/** The one who is left waits for the camera; then goes over the same moves. The effects follow this many times. */
const TRIUMPH_MS = 5_200
const TRIUMPH_DELAY = 1_300
const TRIUMPH_TIMES = 10

const css = (vars: Record<string, string | number>) => vars as CSSProperties

/** First names, with the next initial where two would read the same. */
function shortNames(nameOf: Map<string, string>, ids: string[]): Map<string, string> {
  const first = (id: string) => (nameOf.get(id) ?? '').split(' ')[0]!
  const count = new Map<string, number>()
  for (const id of ids) count.set(first(id), (count.get(first(id)) ?? 0) + 1)
  return new Map(
    ids.map((id) => {
      const next = (nameOf.get(id) ?? '').split(' ')[1]
      return [id, `${first(id).slice(0, 12)}${next && count.get(first(id))! > 1 ? ` ${next[0]}.` : ''}`]
    })
  )
}

/** A seat of its own for each one out, around the stands, on as many rows as they need. */
function seat(n: number, total: number): { x: number; y: number; size: number } {
  const rows = total <= 18 ? [1] : total <= 44 ? [0, 2] : [0, 1, 2, 3]
  const each = Math.ceil(total / rows.length)
  const row = n % rows.length
  const places = ROWS[rows[row]!]!
  // From the far side, which everyone sees best; rows half a seat apart.
  const at = (((Math.floor(n / rows.length) + (row % 2) / 2) / each + 0.5) % 1) * places.length
  const [a, b] = [places[Math.floor(at)]!, places[(Math.floor(at) + 1) % places.length]!]
  const f = at % 1
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, size: total <= 18 ? 0.72 : total <= 44 ? 0.56 : 0.42 }
}

/** Around the sand while two others duel in the middle, or all over it; another place at each beat. */
function stand(n: number, total: number, beat: number, seed: number, ringed: boolean): { x: number; y: number } {
  const round = ((n + noise(seed + beat, n) * 0.5) / Math.max(1, total) + beat * 0.03) % 1
  // Nobody right in front of the duel: from its lower right, over the top, to its lower left.
  const turn = (ringed ? 0.36 + round * 0.78 : round) * 2 * Math.PI
  const from = ringed ? (total > 16 ? 0.62 : 0.86) : 0.12
  const r = from + (1 - from) * noise(seed + n, beat)
  return { x: SAND.x + Math.cos(turn) * SAND.rx * 1.08 * r, y: SAND.y + 34 + Math.sin(turn) * SAND.ry * r }
}

const fighterSize = (alive: number) => (alive <= 8 ? 0.95 : alive <= 18 ? 0.78 : alive <= 44 ? 0.56 : 0.42)

/** The weapons that fly over the fight, side by side in items.webp. */
const ITEMS = 6

const WEAPON_MS = 1_700

/** Where and when (after the beat begins) the two weapons of a beat hit each other in the air. */
function weaponsMeet(beat: number, seed: number, beatLength: number) {
  return { x: 800 + (noise(seed + beat, 7) - 0.5) * 520, y: 150 + noise(seed + beat, 8) * 150, delay: noise(seed + beat, 11) * Math.max(0, Math.min(3000, beatLength - WEAPON_MS - 400)) }
}

/** Two weapons fly in from the sides, meet, and are thrown back spinning. */
const Weapon = memo(({ beat, seed, side, beatLength }: { beat: number; seed: number; side: 0 | 1; beatLength: number }) => {
  const to = side === 0 ? -1 : 1
  const { x, y, delay } = weaponsMeet(beat, seed, beatLength)
  return (
    <div
      className="arena__weapon"
      style={css({ backgroundPositionX: `${(Math.floor(noise(seed + beat, 13 + side) * ITEMS) / (ITEMS - 1)) * 100}%`, '--from': 800 + to * 1000, '--start': y + (noise(beat, 9 + side) - 0.3) * 320, '--x': x + to * 58, '--y': y, '--back': x + to * (560 + noise(beat, 15 + side) * 500), '--turn': `${to * -900}deg`, animationDelay: `${delay}ms` })}
    />
  )
})
Weapon.displayName = 'Weapon'

export interface Act {
  move: Move
  ms: number
  delay?: number
  times?: number
}

/** One of the eight, doing something for a while (once for each `actKey`), then standing. */
function Sprite({ skin, act, actKey }: { skin: number; act?: Act; actKey: string }) {
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = body.current
    // No animations where the tests run.
    if (!el?.animate || !act) return
    const timing = { duration: act.ms, delay: act.delay ?? 0, iterations: act.times ?? 1 }
    const going = [el.animate(pathKeys(act.move), timing), el.firstElementChild!.animate(frameKeys(act.move), timing)]
    return () => going.forEach((a) => a.cancel())
    // The key says when there is something new to do; the rest is worked out again at every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actKey])
  return (
    <div ref={body} className="sprite">
      <div className="sprite__picture" style={{ backgroundPositionY: `${(skin / (SKINS - 1)) * 100}%`, animationDelay: `${skin * -170}ms` }} />
    </div>
  )
}

/** The entrance and the camera's flight to above the sand, one video, played from wherever the draw is. */
function Flight({ elapsed }: { elapsed: number }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (elapsed > 300) video.currentTime = elapsed / 1000
    void video.play()?.catch(() => undefined)
  }, [elapsed])
  return <video ref={ref} className="arena__picture" src={flightUrl} poster={frontUrl} muted playsInline preload="auto" />
}

/** When each one starts walking in, and how long it takes to the gate. */
const walkAt = (i: number, walkers: number) => 200 + (i * 2700) / Math.max(1, walkers)
const WALK_MS = 1_900 * 0.8

/** Dust behind the feet of those who walk in. */
function entranceBursts(players: number, elapsed: number): Burst[] {
  const walkers = Math.min(players, MAX_WALKERS)
  return Array.from({ length: walkers }, (_, i) => {
    const from = i % 2 === 0 ? -1000 : 1000
    return Array.from({ length: 13 }, (_, k): Burst => ({ kind: 'dust', at: walkAt(i, walkers) - elapsed + (k / 13) * WALK_MS, x: GATE[0] + from * (1 - k / 13), y: GATE[1] + 26 + (i % 4) * 14, size: 0.9, dir: -Math.sign(from), seed: i * 100 + k }))
  }).flat()
}

/** The same picture from above with the wind in the trees; the light mode keeps the still one. */
function Wind() {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => void ref.current?.play()?.catch(() => undefined), [])
  return <video ref={ref} className="arena__picture arena__wind" src={windUrl} loop muted playsInline preload="auto" />
}

const BIRDS = 5
/** Vultures going round over the fight, with their shadows. */
const Vultures = memo(() => (
  <div className="arena__birds" aria-hidden="true">
    {Array.from({ length: BIRDS }, (_, i) => (
      <div key={i} className="bird" style={css({ '--rx': 470 + (i % 3) * 95, '--ry': 250 + (i % 3) * 55, '--round': `${17 + (i % 3) * 5}s`, '--bird': `${-i * 4.3}s`, '--size': 0.7 + (i % 2) * 0.2 })}>
        <i className="bird__shadow" />
        <i className="bird__picture" />
      </div>
    ))}
  </div>
))
Vultures.displayName = 'Vultures'

/** Shafts of the low sun through the dust, and the specks that shine in them. */
const Light = memo(() => (
  <>
    <div className="arena__light arena__light--ground" aria-hidden="true">
      <div className="arena__rays" />
    </div>
    <div className="arena__light" aria-hidden="true">
      <div className="arena__rays arena__rays--late" />
      {Array.from({ length: 18 }, (_, i) => (
      <i key={i} style={{ left: `${8 + noise(i, 51) * 80}%`, top: `${10 + noise(i, 52) * 70}%`, animationDelay: `${-noise(i, 53) * 9}s`, animationDuration: `${7 + noise(i, 54) * 6}s` }} />
      ))}
    </div>
  </>
))
Light.displayName = 'Light'

const gust = (at: number, y: number, seed: number): Burst => ({ kind: 'gust', at, x: 0, y, size: 1, dir: 1, seed })

/** Everyone walking to the gate from both sides, seen from the front. */
const Entrance = memo(({ names }: { names: string[] }) => {
  const step = Math.max(1, names.length / MAX_WALKERS)
  const walkers = Array.from({ length: Math.min(names.length, MAX_WALKERS) }, (_, i) => names[Math.floor(i * step)]!)
  return (
    <div className="arena__entrance">
      {walkers.map((name, i) => {
        const left = i % 2 === 0
        return (
          <div key={i} className="arena__walk" style={css({ '--from': left ? -1000 : 1000, '--x': GATE[0], '--y': GATE[1] + 26 + (i % 4) * 14, '--size': 0.8, '--d': `${walkAt(i, walkers.length)}ms`, zIndex: i % 4 })}>
            <span className={`fighter__name${i % 4 < 2 ? '' : ' fighter__name--high'}`}>{name}</span>
            <div className={`fighter__body fighter__body--running${left ? '' : ' fighter__body--left'}`}>
              <div className="fighter__turn">
                <Sprite skin={i % SKINS} actKey="walk" />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
})
Entrance.displayName = 'Entrance'

/**
 * A draw among the players, as a fight at the Coliseum that lasts as long as the break: everyone walks
 * in, the camera rises over the sand, they duel, whoever is out goes to the stands, and one is left.
 * Everything comes from the draw and the time, so every TV shows the same, whenever it is opened.
 */
export function DrawArena({ draw, nameOf, now }: Props) {
  // Taken once: from here on the entrance and the flight run by themselves.
  const [elapsed] = useState(() => Math.max(0, now - draw.at))
  const since = now - draw.at
  const over = !isFighting(draw, now)
  const above = since >= FLIGHT_AT + FLIGHT_MS
  const { beat, gone, duel } = fightAt(draw, now)
  const alone = gone === draw.out.length && since >= draw.lengthMs - FINALE_MS
  // In an order that says nothing of who leaves first.
  const everyone = [...draw.out, draw.winner].filter((id) => nameOf.has(id)).sort()
  const names = shortNames(nameOf, everyone)
  const inside = everyone.filter((id) => id === draw.winner || draw.out.indexOf(id) >= gone)
  const left = draw.out.slice(0, gone)
  const winner = nameOf.get(draw.winner) ?? ''

  const seed = draw.at % 100_000
  const beatLength = beatMs(draw)
  /** What each one does in this beat: the duel fills it whole; a trick comes at some moment of it. */
  const act = (id: string): { key: string; act?: Act } => {
    const n = inside.indexOf(id)
    if (n < 0) return { key: 'out', act: { move: THROWN, ms: 1400 } }
    if (alone) return { key: 'won', act: { move: TRIUMPH, ms: TRIUMPH_MS, delay: TRIUMPH_DELAY, times: Infinity } }
    if (beat < 0) return { key: 'still' }
    const side = duel?.indexOf(id) ?? -1
    if (side >= 0) {
      const time = Math.max(700, beatLength - RUN_MS - 100)
      const times = Math.max(1, Math.round(time / 3400))
      return { key: `b${beat}`, act: { move: DUELS[Math.floor(noise(seed + beat, 31) * DUELS.length)]![side]!, ms: time / times, times, delay: Math.min(RUN_MS, beatLength / 3) } }
    }
    if (noise(seed + beat, 200 + n) > Math.min(0.6, MAX_TRICKS / inside.length)) return { key: 'still' }
    const wait = RUN_MS + noise(seed + beat, 400 + n) * Math.max(0, beatLength - RUN_MS - 1200)
    return { key: `b${beat}`, act: { move: TRICKS[Math.floor(noise(seed + beat, 300 + n) * TRICKS.length)]!, ms: 1100, delay: wait } }
  }

  const place = (id: string) => {
    const n = left.indexOf(id)
    if (n >= 0) return { ...seat(n, draw.out.length), out: true }
    const size = fighterSize(inside.length)
    if (alone && id === draw.winner) return { x: SAND.x, y: SAND.y + 120, size: 2.5, out: false }
    const side = duel?.indexOf(id) ?? -1
    if (side >= 0) return { x: SAND.x + (side === 0 ? -1 : 1) * 62 * Math.max(0.8, size * 1.4), y: SAND.y + 62, size: Math.max(0.8, size * 1.45), out: false }
    return { ...stand(inside.indexOf(id), inside.length, beat, seed, duel !== null), size, out: false }
  }

  // The effects: dust and sparks, handed over when something new begins, along with the moves they come from.
  const camera = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const fx = useRef<FxPlayer | null>(null)
  const last = useRef<{ beat: number; gone: number; alone: boolean; places: Map<string, { x: number; y: number }> } | null>(null)
  useEffect(() => {
    // No drawing where the tests run, nor for who asked for less movement.
    if (!canvas.current?.animate || !camera.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const player = new FxPlayer(canvas.current, camera.current)
    fx.current = player
    player.add([...entranceBursts(everyone.length, elapsed), ...[600, 3000].map((at, i) => gust(at - elapsed, 560 + i * 90, i))])
    return () => {
      player.stop()
      fx.current = null
    }
    // Once: the entrance runs by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!above) return
    const before = last.current
    const places = new Map(everyone.map((id) => [id, place(id)]))
    last.current = { beat, gone, alone, places }
    // Opened in the middle: from the next beat on.
    if (!fx.current || !before) return
    const bursts: Burst[] = []
    const stageOf = (id: string, a: Act): Stage => {
      const p = places.get(id)!
      return { x: p.x, y: p.y, size: p.size, left: duel?.[1] === id || (!duel?.includes(id) && p.x > SAND.x), ms: a.ms, delay: a.delay ?? 0, times: Math.min(a.times ?? 1, TRIUMPH_TIMES), seed: seed + beat * 31 + everyone.indexOf(id) * 7 }
    }
    everyone.forEach((id, i) => {
      const [from, to] = [before.places.get(id), places.get(id)!]
      if (!from) return
      const n = left.indexOf(id)
      if (n >= before.gone) bursts.push(...thrownBursts(from, to, seed + n))
      else if (n < 0 && inside.length <= MAX_NAMES) bursts.push(...runBursts(from, to, MOVE_MS, to.size, seed + beat * 13 + i * 97))
    })
    if (alone && !before.alone) {
      const s = { ...stageOf(draw.winner, { move: TRIUMPH, ms: TRIUMPH_MS, delay: TRIUMPH_DELAY, times: Infinity }), left: false }
      const steps = moveBursts(TRIUMPH, s)
      bursts.push(...steps, ...steps.filter((b) => b.kind === 'land').map((b) => ({ ...b, kind: 'gold' as const, y: b.y - 120 })))
    }
    if (beat !== before.beat && beat >= 0 && !alone) {
      const acts = new Map(inside.map((id) => [id, act(id).act]))
      for (const [id, a] of acts) if (a) bursts.push(...moveBursts(a.move, stageOf(id, a)))
      const [a, b] = [duel && acts.get(duel[0]), duel && acts.get(duel[1])]
      if (duel && a && b) bursts.push(...duelBursts([a.move, b.move], [stageOf(duel[0], a), stageOf(duel[1], b)]))
      if (noise(seed + beat, 61) < 0.7) bursts.push(gust(noise(seed + beat, 62) * 1500, 120 + noise(seed + beat, 63) * 660, seed + beat))
      // The light mode has no flying weapons.
      if (!document.documentElement.classList.contains('lite')) {
        const meet = weaponsMeet(beat, seed, beatLength)
        bursts.push({ kind: 'clang', at: meet.delay + WEAPON_MS * 0.45, x: meet.x, y: meet.y, size: 2, dir: 1, seed: seed + beat })
      }
    }
    fx.current.add(bursts)
    // Only when something new begins; the places follow from these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [above, beat, gone, alone])

  return (
    <div className={`arena${over ? ' arena--over' : ''}`} style={css({ '--elapsed': `${elapsed}ms` })} data-testid="draw-arena">
      <div ref={camera} className="arena__camera">
        <div className={`arena__stage${alone ? ' arena__stage--close' : above ? ' arena__stage--drift' : ''}`}>
          <img className="arena__picture" src={frontUrl} alt="" />
          {elapsed < FLIGHT_AT + FLIGHT_MS && <Flight elapsed={elapsed} />}
          <img className={`arena__picture arena__top${above ? ' arena__top--on' : ''}`} src={topUrl} alt="" />
          {above && <Wind />}
          {since < INTRO_MS && <Entrance names={everyone.map((id) => names.get(id)!)} />}
          {above && (
            <>
              <div className="arena__dust" />
              {everyone.map((id, i) => {
                const p = place(id)
                const fighting = duel?.includes(id) ?? false
                const flying = p.out && now - outAt(draw, left.indexOf(id)) < 1600
                const move = act(id)
                // Everyone runs to the new place at each beat; two names, so that the run starts over.
                const running = !p.out && !alone && inside.length <= MAX_NAMES ? ` fighter__body--run${Math.max(0, beat) % 2}` : ''
                const faces = duel?.[1] === id || (!fighting && p.x > SAND.x)
                return (
                  <div
                    key={id}
                    className={`fighter${p.out ? ' fighter--out' : ''}${flying ? ' fighter--flying' : ''}${fighting ? ' fighter--duel' : ''}${alone && !p.out ? ' fighter--winner' : ''}`}
                    style={css({ '--x': p.x.toFixed(1), '--y': p.y.toFixed(1), '--size': p.size, zIndex: Math.round(p.y) + (flying || fighting ? 1000 : 0) })}
                  >
                    <div className="fighter__hop">
                      {!over && (p.out ? draw.out.length <= MAX_SEATED_NAMES || left.indexOf(id) >= gone - LAST_SEATED_NAMES : fighting || inside.length <= MAX_NAMES) && !(alone && !p.out) && <span className="fighter__name">{names.get(id)}</span>}
                      <div className={`fighter__body${faces ? ' fighter__body--left' : ''}${running}`} style={{ animationDelay: p.out ? `${(left.indexOf(id) / draw.out.length) * 5000 - 5000}ms` : `${-(i % 7) * 130}ms` }}>
                        <div className="fighter__turn">
                          <Sprite skin={i % SKINS} act={move.act} actKey={move.key} />
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
              {!alone && beat >= 0 && (
                <>
                  <Weapon key={`a${beat}`} beat={beat} seed={seed} side={0} beatLength={beatLength} />
                  <Weapon key={`b${beat}`} beat={beat} seed={seed} side={1} beatLength={beatLength} />
                </>
              )}
            </>
          )}
          {above && <Vultures />}
          <Light />
          <canvas ref={canvas} className="arena__fx" width={1600 / PIXEL} height={900 / PIXEL} aria-hidden="true" />
        </div>
      </div>

      {over && (
        <div className="arena__confetti" aria-hidden="true">
          {Array.from({ length: 40 }, (_, i) => (
            <i key={i} style={{ left: `${noise(i, 21) * 100}%`, background: ['#e10613', '#facc15', '#f7f4ef', '#22c55e'][i % 4], animationDelay: `${noise(i, 22) * 4000}ms` }} />
          ))}
        </div>
      )}

      {over ? (
        <div className="arena__told" role="status">
          <span>O gladiador vencedor é</span>
          <strong style={css({ '--chars': Math.max(8, winner.length) })}>{winner}</strong>
        </div>
      ) : (
        <>
          <div className="arena__head">
            <span>Sorteio · {inside.length === 1 ? 'resta 1' : gone > 0 ? `restam ${inside.length}` : `${inside.length} na arena`}</span>
            <time>{formatTime(Math.max(0, draw.at + draw.lengthMs - now))}</time>
          </div>
          {left.length > 0 && (
            <div className="arena__feed">
              <span>Eliminados</span>
              <ul>
                {left
                  .map((id, n) => ({ id, n }))
                  .slice(-FEED)
                  .reverse()
                  .map(({ id }) => (
                    <li key={id}>{nameOf.get(id) ?? ''}</li>
                  ))}
              </ul>
            </div>
          )}
          {above && duel && (
            <p key={beat} className="arena__versus">
              {names.get(duel[0])} <b>×</b> {names.get(duel[1])}
            </p>
          )}
        </>
      )}
    </div>
  )
}
