import { FLIGHT_AT_MS } from '@shared/draw'

/**
 * The camera of the ships and the chariots, the same sums as scripts/arena/coliseu.py: what the
 * program draws falls exactly on the pictures Blender made. The world is in Blender's units: x to
 * the right, y away from the camera, z up.
 */
export const FLIGHT_MS = 2_600
/** Focal length over sensor width, for a scene 1600 wide. */
const FOCAL = (1600 * 35) / 36

/** Half the sand, across and in depth. */
export const FLOOR = { a: 5.5, b: 4 }
/** How high the water stands. */
export const SEA = 0.34

export interface Spot {
  x: number
  y: number
  /** Scene units for each unit of the world, there. */
  scale: number
}

/** Where a point of the world is on the scene (1600 x 900); `k` goes from 0 to 1 along the camera's flight. */
export function project(x: number, y: number, z: number, k = 1): Spot {
  const s = k * k * (3 - 2 * k)
  const angle = ((4.5 + 43.5 * s) * Math.PI) / 180
  const far = 30.5 - 16.9 * s - Math.sin(Math.PI * s)
  const [ly, lz] = [0.15 * s, 3.4 - 3.05 * s]
  // From the camera to the point, in depth and in height, turned to the camera's own axes.
  const [dy, dz] = [y - ly + Math.cos(angle) * far, z - lz - Math.sin(angle) * far]
  const depth = Math.max(0.1, dy * Math.cos(angle) - dz * Math.sin(angle))
  const up = dy * Math.sin(angle) + dz * Math.cos(angle)
  return { x: 800 + (x * FOCAL) / depth, y: 450 - (up * FOCAL) / depth, scale: FOCAL / depth }
}

/** How far the flight is, `since` the draw began. */
export const flightAt = (since: number): number => Math.min(1, Math.max(0, (since - FLIGHT_AT_MS) / FLIGHT_MS))

/** A place in the first two rows of the stands, kept empty for those who are out: from the far middle to both sides. */
export function seatAt(n: number, total: number): { x: number; y: number; z: number } {
  const row = total > 24 ? n % 2 : 0
  const along = total > 24 ? Math.floor(n / 2) : n
  const each = total > 24 ? Math.ceil(total / 2) : total
  const side = along % 2 === 0 ? 1 : -1
  const turn = Math.PI + side * Math.ceil(along / 2) * Math.min(0.2, 4.2 / each)
  const f = (row + 0.55) / 11
  return { x: (5.75 + 2.75 * f) * Math.sin(turn), y: -(4.25 + 2.65 * f) * Math.cos(turn), z: 0.55 + 0.275 * row }
}
