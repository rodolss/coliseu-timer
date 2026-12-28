/**
 * How the fighters move. The pictures come from Blender (scripts/arena/fighters.py): one row for each
 * skin, one column for each frame. A move is where the fighter goes and which frames are shown
 * meanwhile. Distances are in % of the picture; it always faces right, and the scene mirrors it.
 */
export const SKINS = 8
export const FRAMES = 38

const CLIPS = { stand: [0, 4], run: [4, 6], strike: [10, 6], flip: [16, 8], spin: [24, 8], cheer: [32, 4], hit: [36, 2] } as const
type ClipName = keyof typeof CLIPS

/** From when (0 to 1) which frames are shown, and how many times over; -1 plays them backwards. */
type Shot = readonly [at: number, clip: ClipName, times?: number]
/** Where it is at a moment: right, up (in %), and whether it turned round. */
type Step = readonly [at: number, x: number, y: number, turned?: boolean]

export interface Move {
  path: readonly Step[]
  shots: readonly Shot[]
}

const move = (path: Step[], shots: Shot[]): Move => ({ path, shots })

/** How far the other one in a duel stands: past this, one is on the other side. */
const OVER = 146

/** Pairs: what each of the two does. All start and end standing in place. */
export const DUELS: readonly (readonly [Move, Move])[] = [
  // Blow for blow, and a back flip out of reach.
  [
    move([[0, 0, 0], [0.1, 22, 0], [0.22, 6, 0], [0.34, 26, 0], [0.5, -4, 0], [0.6, -14, 0], [0.72, -26, 34], [0.84, -34, 0], [1, 0, 0]], [[0, 'strike'], [0.2, 'strike'], [0.44, 'hit'], [0.6, 'flip', -1], [0.85, 'run', 1]]),
    move([[0, 0, 0], [0.1, -4, 0], [0.22, -8, 0], [0.34, -20, 0], [0.5, 10, 0], [0.62, 26, 0], [0.84, 10, 0], [1, 0, 0]], [[0, 'stand'], [0.08, 'hit'], [0.2, 'stand'], [0.3, 'hit'], [0.42, 'strike'], [0.56, 'strike'], [0.74, 'cheer'], [0.9, 'stand']])
  ],
  // A somersault over the other's head, a blow from behind, and back.
  [
    move([[0, 0, 0], [0.08, -10, 0], [0.2, OVER / 2, 62], [0.32, OVER, 0], [0.33, OVER, 0, true], [0.42, OVER - 16, 0, true], [0.56, OVER, 0, true], [0.7, OVER / 2, 62, true], [0.84, 0, 0, true], [0.85, 0, 0], [1, 0, 0]], [[0, 'run', 1], [0.09, 'flip'], [0.33, 'strike'], [0.52, 'run', 1], [0.58, 'flip'], [0.85, 'strike']]),
    move([[0, 0, 0], [0.3, 0, 0], [0.36, 0, 0, true], [0.44, -8, 0], [0.45, -8, 0, true], [0.8, 0, 0, true], [0.86, 0, 0], [0.94, -12, 0], [1, 0, 0]], [[0, 'strike'], [0.2, 'stand'], [0.38, 'hit'], [0.52, 'strike'], [0.74, 'stand'], [0.88, 'hit'], [0.97, 'stand']])
  ],
  // Pirouettes, blade out.
  [
    move([[0, 0, 0], [0.32, 28, 8], [0.44, 22, 0], [0.56, -12, 0], [0.74, -22, 0], [1, 0, 0]], [[0, 'spin', 3], [0.34, 'strike'], [0.52, 'stand'], [0.62, 'hit'], [0.78, 'spin', 1]]),
    move([[0, 0, 0], [0.2, 0, 0], [0.32, -14, 0], [0.44, -28, 44], [0.56, -34, 0], [0.76, 24, 6], [0.88, 10, 0], [1, 0, 0]], [[0, 'stand'], [0.26, 'hit'], [0.34, 'flip', -1], [0.56, 'spin', 2], [0.78, 'strike'], [0.94, 'stand']])
  ],
  // A run past, under the other's flip; and again.
  [
    move([[0, 0, 0], [0.34, OVER, 0], [0.36, OVER, 0, true], [0.5, OVER - 18, 0, true], [0.58, OVER, 0, true], [0.86, 0, 0, true], [0.88, 0, 0], [1, 0, 0]], [[0, 'run', 2], [0.36, 'strike'], [0.56, 'run', 2], [0.88, 'spin', 1]]),
    move([[0, 0, 0], [0.06, 0, 0], [0.2, -12, 58], [0.34, 0, 0], [0.36, 0, 0, true], [0.6, 0, 0, true], [0.72, -12, 58, true], [0.86, 0, 0, true], [0.88, 0, 0], [1, 0, 0]], [[0, 'stand'], [0.06, 'flip', -1], [0.36, 'hit'], [0.44, 'strike'], [0.6, 'flip'], [0.88, 'cheer']])
  ],
  // Both leap and meet in the air; the second time one is thrown back.
  [
    move([[0, 0, 0], [0.1, -20, 0], [0.24, 20, 50], [0.38, 0, 0], [0.52, -22, 0], [0.66, 22, 66], [0.8, 8, 0], [1, 0, 0]], [[0, 'run', 1], [0.1, 'strike'], [0.38, 'run', 1], [0.52, 'flip'], [0.7, 'strike'], [0.86, 'cheer']]),
    move([[0, 0, 0], [0.1, -20, 0], [0.24, 18, 50], [0.38, -4, 0], [0.52, -18, 0], [0.64, 14, 44], [0.72, -26, 34], [0.86, -38, 0], [1, 0, 0]], [[0, 'run', 1], [0.1, 'strike'], [0.38, 'run', 1], [0.52, 'strike'], [0.66, 'flip', -1], [0.87, 'run', 1]])
  ]
]

/** What whoever waits for a turn does meanwhile. */
export const TRICKS: readonly Move[] = [
  move([[0, 0, 0], [0.12, 0, 0], [0.5, 0, 56], [0.88, 0, 0], [1, 0, 0]], [[0, 'stand', 0.25], [0.1, 'flip'], [0.88, 'stand', 0.25]]),
  move([[0, 0, 0], [0.12, 0, 0], [0.5, -6, 62], [0.88, 0, 0], [1, 0, 0]], [[0, 'stand', 0.25], [0.1, 'flip', -1], [0.88, 'stand', 0.25]]),
  move([[0, 0, 0], [0.5, 0, 12], [1, 0, 0]], [[0, 'spin', 2]]),
  move([[0, 0, 0], [0.2, 0, 18], [0.4, 0, 0], [0.6, 0, 18], [0.8, 0, 0], [1, 0, 0]], [[0, 'cheer', 2]]),
  move([[0, 0, 0], [1, 0, 0]], [[0, 'strike', 2]])
]

/** Over the wall to the stands, head over heels (the scene carries it there). */
export const THROWN = move([[0, 0, 0], [1, 0, 0]], [[0, 'flip', 3], [0.9, 'stand', 0.5]])

/** The one who is left. */
export const TRIUMPH = move(
  [[0, 0, 0], [0.05, 0, 0], [0.16, 0, 30], [0.27, 0, 0], [0.52, 0, 0], [0.6, 0, 6], [0.7, 0, 0], [1, 0, 0]],
  [[0, 'stand', 0.25], [0.04, 'flip', -1], [0.27, 'cheer', 2], [0.52, 'spin', 2], [0.74, 'strike'], [0.86, 'cheer', 1]]
)

export const frameAt = (frame: number): string => `${((frame / (FRAMES - 1)) * 100).toFixed(3)}%`

/** The frames of a move, each held until the next. */
export function frameKeys(m: Move): Keyframe[] {
  const keys: Keyframe[] = []
  m.shots.forEach(([at, clip, times = 1], i) => {
    const end = m.shots[i + 1]?.[0] ?? 1
    const [first, count] = CLIPS[clip]
    const total = Math.max(1, Math.round(count * Math.abs(times)))
    for (let k = 0; k < total; k++) {
      const n = k % count
      keys.push({ offset: at + ((end - at) * k) / total, backgroundPositionX: frameAt(first + (times < 0 ? (count - n) % count : n)), easing: 'step-end' })
    }
  })
  keys.push({ offset: 1, backgroundPositionX: frameAt(0) })
  return keys
}

/** The way of a move. Turning round takes no time. */
export const pathKeys = (m: Move): Keyframe[] =>
  m.path.map(([at, x, y, turned], i) => {
    const next = m.path[i + 1]
    // Up slows down, down speeds up; along the ground it eases.
    const easing = !next || !!next[3] !== !!turned ? 'step-end' : next[2] > y ? 'cubic-bezier(0.2, 0.6, 0.5, 1)' : next[2] < y ? 'cubic-bezier(0.5, 0, 0.8, 0.4)' : 'ease-in-out'
    return { offset: at, transform: `translate(${x}%, ${-y}%) scaleX(${turned ? -1 : 1})`, easing }
  })
