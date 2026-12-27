import { useState, type CSSProperties } from 'react'
import { ARENA_MS } from '@shared/draw'
import '../styles/draw.css'

interface Props {
  /** Everyone in the draw. */
  names: string[]
  winner: string
  /** When the draw was made (epoch ms): the arena starts there, wherever it is opened. */
  at: number
  now: number
}

/** The scene's own units: 1600 x 900, the ground at 760 and the gate in the middle. */
const GROUND = 760
const CENTER = 800
/** More than this would be a blur: the caption says how many there are. */
const MAX_WALKERS = 24
const TUNICS = ['#b3202a', '#2f6db3', '#3d8b4f', '#c98a1b', '#7a4bb0', '#b8562a']

const css = (vars: Record<string, string | number>) => vars as CSSProperties
/** Always the same "random" number for the same place, so every TV draws the same scene. */
const noise = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** One arch of the round wall, narrower towards the sides. */
function Arch({ angle, radius, base, height, curve }: { angle: number; radius: number; base: number; height: number; curve: number }) {
  const rad = (angle * Math.PI) / 180
  const x = CENTER + radius * Math.sin(rad)
  const w = 64 * Math.cos(rad) * (radius / 520)
  const y = base - curve * (1 - Math.cos(rad))
  const spring = y - height + w / 2
  return <path d={`M${x - w / 2} ${y}V${spring}A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${spring}V${y}Z`} />
}

/** A floor of the wall: its curved band, from one angle to another. */
function Tier({ from, to, radius, base, height, curve, fill }: { from: number; to: number; radius: number; base: number; height: number; curve: number; fill: string }) {
  const at = (deg: number, y: number) => {
    const rad = (deg * Math.PI) / 180
    return `${(CENTER + radius * Math.sin(rad)).toFixed(1)} ${(y - curve * (1 - Math.cos(rad))).toFixed(1)}`
  }
  const steps = Array.from({ length: 25 }, (_, i) => from + ((to - from) * i) / 24)
  return <path fill={fill} d={`M${steps.map((d) => at(d, base)).join('L')}L${[...steps].reverse().map((d) => at(d, base - height)).join('L')}Z`} />
}

const angles = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / 11) + 1 }, (_, i) => from + i * 11)

function Coliseum() {
  return (
    <g className="arena__coliseum">
      {/* The top floor stands on the left only, broken like the real one. */}
      <Tier from={-90} to={14} radius={500} base={350} height={120} curve={60} fill="url(#arena-stone)" />
      <path fill="url(#arena-stone)" d="M915 352V236L948 262L962 246L990 290L1012 284L1040 350Z" />
      <Tier from={-90} to={90} radius={520} base={480} height={136} curve={48} fill="url(#arena-stone)" />
      <Tier from={-90} to={90} radius={540} base={GROUND} height={286} curve={30} fill="url(#arena-stone)" />
      <g fill="#1a0d08">
        {angles(-77, 11).map((a) => (
          <Arch key={a} angle={a} radius={496} base={334} height={66} curve={60} />
        ))}
        {angles(-77, 77).map((a) => (
          <Arch key={a} angle={a} radius={516} base={470} height={96} curve={48} />
        ))}
        {angles(-77, 77).map((a) => (
          <Arch key={a} angle={a} radius={536} base={606} height={102} curve={34} />
        ))}
        {angles(-77, 77)
          .filter((a) => Math.abs(a) > 14)
          .map((a) => (
            <Arch key={a} angle={a} radius={536} base={GROUND} height={112} curve={26} />
          ))}
      </g>
      <g fill="none" stroke="#5a3a20" strokeWidth="7" opacity="0.7">
        <path d="M280 432Q800 528 1320 432" />
        <path d="M262 588Q800 648 1338 588" />
      </g>
      {/* The gate everyone goes through. */}
      <path d="M690 760V612A110 110 0 0 1 910 612V760Z" fill="#6d4526" />
      <path d="M712 760V616A88 88 0 0 1 888 616V760Z" fill="#120704" />
      <path className="arena__gate-light" d="M712 760V616A88 88 0 0 1 888 616V760Z" fill="url(#arena-fire)" />
    </g>
  )
}

/** A gladiator, feet at 0,0 and about 100 tall. */
function Gladiator({ tunic, armed = false }: { tunic: string; armed?: boolean }) {
  return (
    <>
      <g className="arena__legs" stroke="#c68a5c" strokeWidth="9" strokeLinecap="round">
        <path d="M-5 -36L-9 -3" />
        <path d="M5 -36L9 -3" />
      </g>
      <path d="M-15 -72Q0 -80 15 -72L18 -30Q0 -24 -18 -30Z" fill={tunic} />
      <path d="M-17 -46H17V-39H-17Z" fill="#d9a441" />
      <circle cy="-86" r="11" fill="#c68a5c" />
      <path d="M-13 -84Q-13 -101 0 -101Q13 -101 13 -84L7 -84V-88H-7V-84Z" fill="#d9a441" />
      <path d="M-12 -99Q0 -118 13 -97Q0 -106 -12 -99Z" fill="#e10613" />
      {armed ? (
        <>
          <path d="M14 -68L34 -100" stroke="#c68a5c" strokeWidth="8" strokeLinecap="round" />
          <path d="M31 -96L40 -92M35 -98L52 -146L43 -100Z" fill="#e8edf2" stroke="#e8edf2" strokeWidth="3" />
        </>
      ) : (
        <path d="M14 -68L20 -46" stroke="#c68a5c" strokeWidth="8" strokeLinecap="round" />
      )}
      <circle cx="-19" cy="-54" r="16" fill="#8f1a20" stroke="#d9a441" strokeWidth="4" />
      <circle cx="-19" cy="-54" r="4" fill="#d9a441" />
    </>
  )
}

/** What flies about, each drawn around 0,0. */
const WEAPONS = [
  // Sword
  <g key="sword"><path d="M-70 -6H38L60 0L38 6H-70Z" fill="#e8edf2" /><path d="M-78 -22H-68V22H-78Z" fill="#d9a441" /><path d="M-108 -6H-78V6H-108Z" fill="#6d3b1c" /></g>,
  // Shield
  <g key="shield"><circle r="46" fill="#8f1a20" stroke="#d9a441" strokeWidth="9" /><circle r="13" fill="#d9a441" /><path d="M0 -40V40M-40 0H40" stroke="#d9a441" strokeWidth="4" /></g>,
  // Spear
  <g key="spear"><path d="M-120 -4H80V4H-120Z" fill="#7a4a26" /><path d="M78 -16L130 0L78 16Z" fill="#e8edf2" /></g>,
  // Axe
  <g key="axe"><path d="M-80 -5H60V5H-80Z" fill="#7a4a26" /><path d="M26 -4Q14 -44 48 -56Q70 -28 56 0Q70 28 48 56Q14 44 26 4Z" fill="#cfd6dd" /></g>,
  // Trident
  <g key="trident"><path d="M-120 -4H60V4H-120Z" fill="#7a4a26" /><path d="M58 -30H112M58 0H122M58 30H112M58 -32V32" stroke="#e8edf2" strokeWidth="9" fill="none" /></g>,
  // Helmet
  <g key="helmet"><path d="M-36 30V-6Q-36 -42 0 -42Q36 -42 36 -6V30H14V4H-14V30Z" fill="#d9a441" /><path d="M-40 -30Q0 -86 44 -26Q0 -56 -40 -30Z" fill="#e10613" /></g>
]

/**
 * A draw among the players, as a fight at the Coliseum: everyone walks in, smoke and weapons fly,
 * and one comes out. It is all CSS from one start time, so a TV opened midway joins at the same point.
 */
export function DrawArena({ names, winner, at, now }: Props) {
  // Taken once: from here on the animations run by themselves.
  const [elapsed] = useState(() => Math.max(0, now - at))
  const over = now >= at + ARENA_MS
  const step = Math.max(1, names.length / MAX_WALKERS)
  const walkers = Array.from({ length: Math.min(names.length, MAX_WALKERS) }, (_, i) => names[Math.floor(i * step)]!)
  const every = 3400 / Math.max(1, walkers.length)
  return (
    <div className={`arena${over ? ' arena--over' : ''}`} style={css({ '--elapsed': `${elapsed}ms` })} data-testid="draw-arena">
      <svg className="arena__scene" viewBox="0 0 1600 900" aria-hidden="true">
        <defs>
          <linearGradient id="arena-stone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e0b27a" />
            <stop offset="1" stopColor="#9a6a3c" />
          </linearGradient>
          <radialGradient id="arena-fire" cx="0.5" cy="0.9" r="0.9">
            <stop offset="0" stopColor="#ffd27a" />
            <stop offset="0.5" stopColor="#f0701d" />
            <stop offset="1" stopColor="#f0701d" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="arena-smoke">
            <stop offset="0" stopColor="#d8c8b8" stopOpacity="0.95" />
            <stop offset="0.6" stopColor="#a8968a" stopOpacity="0.6" />
            <stop offset="1" stopColor="#8a7a70" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="arena-sun">
            <stop offset="0" stopColor="#ff8a3c" stopOpacity="0.85" />
            <stop offset="1" stopColor="#e10613" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle className="arena__sun" cx={CENTER} cy="430" r="760" fill="url(#arena-sun)" />
        <g className="arena__shake">
          <Coliseum />
        </g>
        {/* Wider than the scene: a tall or very wide TV sees ground to its edges. */}
        <rect x="-4000" y={GROUND} width="9600" height="3000" fill="#3b2314" />
        <rect x="-4000" y={GROUND} width="9600" height="8" fill="#6d4526" />
        {walkers.map((name, i) => {
          const left = i % 2 === 0
          return (
            <g key={i} className="arena__walker" style={css({ '--from': `${left ? -1000 : 1000}px`, '--d': `${900 + i * every}ms` })} transform={`translate(${CENTER} ${GROUND + 34 + (i % 4) * 12})`}>
              <g className="arena__walk">
                <g className="arena__bob" style={css({ '--d': `${i * 90}ms` })}>
                  <g transform={left ? undefined : 'scale(-1 1)'}>
                    <Gladiator tunic={TUNICS[i % TUNICS.length]!} />
                  </g>
                  <text className="arena__name" y={i % 4 < 2 ? -128 : -156} textAnchor="middle">
                    {name.split(' ')[0]!.slice(0, 14)}
                  </text>
                </g>
              </g>
            </g>
          )
        })}
        {Array.from({ length: 14 }, (_, i) => (
          <g key={i} transform={`translate(${330 + (((i * 5) % 14) / 13) * 940} ${430 + noise(i, 2) * 340})`}>
            <circle className="arena__smoke" r={150 + noise(i, 3) * 130} fill="url(#arena-smoke)" style={css({ '--d': `${4700 + noise(i, 4) * 1500}ms`, '--drift': `${(noise(i, 5) - 0.5) * 360}px` })} />
          </g>
        ))}
        {Array.from({ length: 20 }, (_, i) => {
          const right = i % 2 === 0
          return (
            <g key={i} transform={`translate(${CENTER} ${230 + noise(i, 6) * 470})`}>
              <g className="arena__weapon" style={css({ '--from': `${right ? -1150 : 1150}px`, '--to': `${right ? 1150 : -1150}px`, '--arc': `${-60 - noise(i, 7) * 170}px`, '--turn': `${(right ? 1 : -1) * (500 + noise(i, 8) * 700)}deg`, '--d': `${4900 + i * 185}ms` })}>
                {WEAPONS[i % WEAPONS.length]}
              </g>
            </g>
          )
        })}
        <g className="arena__winner" transform={`translate(${CENTER} ${GROUND + 6})`}>
          <g className="arena__come-out">
            <Gladiator tunic="#e10613" armed />
          </g>
        </g>
        {over &&
          Array.from({ length: 36 }, (_, i) => (
            <g key={i} transform={`translate(${-100 + noise(i, 9) * 1800} -60)`}>
              <rect className="arena__confetti" width="14" height="24" rx="2" fill={['#e10613', '#facc15', '#f7f4ef', '#22c55e'][i % 4]} style={css({ animationDelay: `${noise(i, 10) * 3000}ms` })} />
            </g>
          ))}
      </svg>
      <div className="arena__caption" role="status">
        {over ? (
          <>
            <span>Este aqui venceu!</span>
            <strong style={css({ '--chars': Math.max(8, winner.length) })}>{winner}</strong>
          </>
        ) : (
          <span>
            Sorteio · {names.length} {names.length === 1 ? 'jogador' : 'jogadores'} na arena
          </span>
        )}
      </div>
    </div>
  )
}
