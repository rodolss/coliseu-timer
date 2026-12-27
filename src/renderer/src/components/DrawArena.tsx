import { memo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { FINALE_MS, fightAt, INTRO_MS, isFighting, noise, outAt, type Draw } from '@shared/draw'
import { formatTime } from '@shared/format'
import flightUrl from '../assets/arena/flight.webm'
import frontUrl from '../assets/arena/front.webp'
import topUrl from '../assets/arena/top.webp'
import '../styles/draw.css'
import { GATE, ROWS, SAND } from './arena-places'
import { Gladiator, GladiatorPicture } from './Gladiator'

interface Props {
  draw: Draw
  /** The players' names, by id. */
  nameOf: Map<string, string>
  now: number
}

/** The camera leaves the front once everyone is in, and gets above the sand. */
const FLIGHT_AT = 5_000
const FLIGHT_MS = 2_600
/** More than this walking in would be a blur. */
const MAX_WALKERS = 24
/** With more than this fighting, names would cover each other: only the duel's and those out are written. */
const MAX_NAMES = 26
const FEED = 6
/** In crowded stands only the last ones out keep their names. */
const MAX_SEATED_NAMES = 44
const LAST_SEATED_NAMES = 12
const TUNICS = ['#b3202a', '#2f6db3', '#3d8b4f', '#c98a1b', '#7a4bb0', '#b8562a', '#1f8a8a', '#5d6470']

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

/** What flies over the fight, each drawn around 0,0. */
const WEAPONS = [
  <g key="sword"><path d="M-70 -6H38L60 0L38 6H-70Z" fill="#e8edf2" /><path d="M-78 -22H-68V22H-78Z" fill="#d9a441" /><path d="M-108 -6H-78V6H-108Z" fill="#6d3b1c" /></g>,
  <g key="shield"><circle r="46" fill="#8f1a20" stroke="#d9a441" strokeWidth="9" /><circle r="13" fill="#d9a441" /><path d="M0 -40V40M-40 0H40" stroke="#d9a441" strokeWidth="4" /></g>,
  <g key="spear"><path d="M-120 -4H80V4H-120Z" fill="#7a4a26" /><path d="M78 -16L130 0L78 16Z" fill="#e8edf2" /></g>,
  <g key="axe"><path d="M-80 -5H60V5H-80Z" fill="#7a4a26" /><path d="M26 -4Q14 -44 48 -56Q70 -28 56 0Q70 28 48 56Q14 44 26 4Z" fill="#cfd6dd" /></g>,
  <g key="trident"><path d="M-120 -4H60V4H-120Z" fill="#7a4a26" /><path d="M58 -30H112M58 0H122M58 30H112M58 -32V32" stroke="#e8edf2" strokeWidth="9" fill="none" /></g>,
  <g key="helmet"><path d="M-36 30V-6Q-36 -42 0 -42Q36 -42 36 -6V30H14V4H-14V30Z" fill="#d9a441" /><path d="M-40 -30Q0 -86 44 -26Q0 -56 -40 -30Z" fill="#e10613" /></g>
]

const Weapon = memo(({ beat, seed, side }: { beat: number; seed: number; side: 0 | 1 }) => {
  const right = (beat + side) % 2 === 0
  return (
    <svg
      className="arena__weapon"
      viewBox="-135 -90 270 180"
      aria-hidden="true"
      style={css({ '--y': 120 + noise(seed + beat, 7 + side) * 480, '--from': right ? -200 : 1800, '--to': right ? 1800 : -200, '--turn': `${(right ? 1 : -1) * (500 + noise(beat, 9 + side) * 700)}deg`, animationDelay: `${side * 1500 + noise(beat, 11 + side) * 700}ms` })}
    >
      {WEAPONS[Math.floor(noise(seed + beat, 13 + side) * WEAPONS.length)]}
    </svg>
  )
})
Weapon.displayName = 'Weapon'

/** The camera's flight from the front to above the sand, played from wherever the draw is. */
function Flight({ elapsed }: { elapsed: number }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    const play = () => void video.play()?.catch(() => undefined)
    if (elapsed > FLIGHT_AT) {
      video.currentTime = (elapsed - FLIGHT_AT) / 1000
      play()
      return
    }
    const timer = setTimeout(play, FLIGHT_AT - elapsed)
    return () => clearTimeout(timer)
  }, [elapsed])
  return <video ref={ref} className="arena__picture" src={flightUrl} poster={frontUrl} muted playsInline preload="auto" />
}

/** Everyone walking to the gate from both sides, seen from the front. */
const Entrance = memo(({ names }: { names: string[] }) => {
  const step = Math.max(1, names.length / MAX_WALKERS)
  const walkers = Array.from({ length: Math.min(names.length, MAX_WALKERS) }, (_, i) => names[Math.floor(i * step)]!)
  const every = 2700 / Math.max(1, walkers.length)
  return (
    <svg className="arena__entrance" viewBox="0 0 1600 900" aria-hidden="true">
      {walkers.map((name, i) => {
        const left = i % 2 === 0
        return (
          <g key={i} transform={`translate(${GATE[0]} ${GATE[1] + 26 + (i % 4) * 14})`}>
            <g className="arena__walk" style={css({ '--from': `${left ? -1000 : 1000}px`, '--d': `${200 + i * every}ms` })}>
              <g className="arena__bob" style={{ animationDelay: `${i * 90}ms` }}>
                <g transform={left ? 'scale(.8)' : 'scale(-.8 .8)'}>
                  <Gladiator tunic={TUNICS[i % TUNICS.length]!} />
                </g>
                <text className="arena__walker-name" y={i % 4 < 2 ? -122 : -150} textAnchor="middle">
                  {name}
                </text>
              </g>
            </g>
          </g>
        )
      })}
    </svg>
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

  const place = (id: string) => {
    const n = left.indexOf(id)
    if (n >= 0) return { ...seat(n, draw.out.length), out: true }
    const size = fighterSize(inside.length)
    if (alone && id === draw.winner) return { x: SAND.x, y: SAND.y + 120, size: 2.5, out: false }
    const side = duel?.indexOf(id) ?? -1
    if (side >= 0) return { x: SAND.x + (side === 0 ? -1 : 1) * 62 * Math.max(0.8, size * 1.4), y: SAND.y + 62, size: Math.max(0.8, size * 1.45), out: false }
    return { ...stand(inside.indexOf(id), inside.length, beat, draw.at % 100_000, duel !== null), size, out: false }
  }

  return (
    <div className={`arena${over ? ' arena--over' : ''}`} style={css({ '--elapsed': `${elapsed}ms` })} data-testid="draw-arena">
      <div className="arena__stage">
        <img className="arena__picture" src={frontUrl} alt="" />
        {elapsed < FLIGHT_AT + FLIGHT_MS && <Flight elapsed={elapsed} />}
        <img className={`arena__picture arena__top${above ? ' arena__top--on' : ''}`} src={topUrl} alt="" />
        {since < INTRO_MS && <Entrance names={everyone.map((id) => names.get(id)!)} />}
        {above && (
          <>
            <div className="arena__dust" />
            {duel && <div key={beat} className="arena__clash" style={css({ '--x': SAND.x, '--y': SAND.y + 10 })} />}
            {everyone.map((id, i) => {
              const p = place(id)
              const fighting = duel?.includes(id) ?? false
              const flying = p.out && now - outAt(draw, left.indexOf(id)) < 1600
              const faces = duel?.[1] === id || (!fighting && p.x > SAND.x)
              return (
                <div
                  key={id}
                  className={`fighter${p.out ? ' fighter--out' : ''}${flying ? ' fighter--flying' : ''}${fighting ? ' fighter--duel' : ''}${alone && !p.out ? ' fighter--winner' : ''}`}
                  style={css({ '--x': p.x.toFixed(1), '--y': p.y.toFixed(1), '--size': p.size, zIndex: Math.round(p.y) + (flying || fighting ? 1000 : 0) })}
                >
                  <div className="fighter__hop">
                    {!over && (p.out ? draw.out.length <= MAX_SEATED_NAMES || left.indexOf(id) >= gone - LAST_SEATED_NAMES : fighting || inside.length <= MAX_NAMES) && !(alone && !p.out) && <span className="fighter__name">{names.get(id)}</span>}
                    <div className={`fighter__body${faces ? ' fighter__body--left' : ''}`} style={{ animationDelay: `${-(i % 7) * 130}ms` }}>
                      <GladiatorPicture tunic={TUNICS[i % TUNICS.length]!} />
                    </div>
                  </div>
                </div>
              )
            })}
            {!alone && beat >= 0 && (
              <>
                <Weapon key={`a${beat}`} beat={beat} seed={draw.at % 100_000} side={0} />
                <Weapon key={`b${beat}`} beat={beat} seed={draw.at % 100_000} side={1} />
              </>
            )}
          </>
        )}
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
          <span>Este aqui venceu!</span>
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
