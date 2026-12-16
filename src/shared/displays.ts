import type { DisplayRef, Tv } from './model'

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface DisplayInfo {
  id: number
  label: string
  primary: boolean
  bounds: Bounds
  /** A Windows taskbar takes part of this display (it can draw over a TV). */
  taskbar?: boolean
}

export function hasTaskbar(bounds: Bounds, workArea: Bounds): boolean {
  return workArea.width < bounds.width || workArea.height < bounds.height
}

export interface TvWindowPlan {
  tvId: string
  mode: 'fullscreen' | 'windowed' | 'hidden'
  bounds: Bounds | null
  /** Keep the window above every other window on its screen. */
  onTop: boolean
}

export function toDisplayRef(d: DisplayInfo): DisplayRef {
  return { id: d.id, label: d.label, width: d.bounds.width, height: d.bounds.height }
}

const sameModel = (ref: DisplayRef, d: DisplayInfo): boolean =>
  d.label === ref.label && d.bounds.width === ref.width && d.bounds.height === ref.height

/**
 * Gives every TV its screen, never the same screen to two TVs. Exact ids are honoured first;
 * the label+size fallback (Windows renumbers displays after reconnects) only picks screens no
 * other TV has claimed, in screen order — so three identical TVs keep three different screens.
 */
export function assignDisplays(tvs: Tv[], displays: DisplayInfo[]): Map<string, DisplayInfo | null> {
  const result = new Map<string, DisplayInfo | null>()
  const claimed = new Set<number>()
  for (const tv of tvs) {
    const display = tv.display ? displays.find((d) => d.id === tv.display!.id && !claimed.has(d.id)) : undefined
    if (display) {
      claimed.add(display.id)
      result.set(tv.id, display)
    }
  }
  for (const tv of tvs) {
    if (result.has(tv.id)) continue
    const ref = tv.display
    const display = ref ? displays.find((d) => !claimed.has(d.id) && sameModel(ref, d)) : undefined
    if (display) claimed.add(display.id)
    result.set(tv.id, display ?? null)
  }
  return result
}

export function planTvWindows(tvs: Tv[], displays: DisplayInfo[], testMode: boolean): TvWindowPlan[] {
  const assigned = assignDisplays(tvs, displays)
  return tvs.map((tv) => {
    if (testMode) return { tvId: tv.id, mode: 'windowed', bounds: null, onTop: false }
    const display = assigned.get(tv.id)
    if (!display || display.primary) return { tvId: tv.id, mode: 'hidden', bounds: null, onTop: false }
    return { tvId: tv.id, mode: 'fullscreen', bounds: display.bounds, onTop: !tv.released }
  })
}

/** The next free 'TV <n>' name. */
function nextTvName(taken: Set<string>): string {
  for (let n = 1; ; n++) if (!taken.has(`TV ${n}`)) return `TV ${n}`
}

/**
 * Every connected screen becomes a TV on its own (the computer's one too, as 'Tela Principal'): the screens with no TV
 * yet, except those whose TV the user removed.
 */
export function tvsToAdd(tvs: Tv[], displays: DisplayInfo[], ignoredIds: number[]): { name: string; display: DisplayRef }[] {
  const taken = new Set(tvs.map((tv) => tv.name))
  const used = new Set([...assignDisplays(tvs, displays).values()].map((d) => d?.id))
  return displays
    .filter((d) => !used.has(d.id) && !ignoredIds.includes(d.id))
    .map((d) => {
      // The computer's own screen (where the panel is) is listed too: it is a screen of the store,
      // even though no TV window ever covers the panel.
      const name = d.primary && !taken.has('Tela Principal') ? 'Tela Principal' : nextTvName(taken)
      taken.add(name)
      return { name, display: toDisplayRef(d) }
    })
}

/** How long Identificar shows each screen's number on it. */
export const IDENTIFY_MS = 4000

/** A screen's number: its place in the list of screens, the number Identificar shows on it (null if it is not connected). */
export function displayNumber(displays: DisplayInfo[], id: number): number | null {
  const index = displays.findIndex((d) => d.id === id)
  return index < 0 ? null : index + 1
}

export function displayDescription(d: DisplayInfo, index: number): string {
  const name = d.label || (d.primary ? 'principal' : 'sem nome')
  return `Tela ${index + 1} — ${name} (${d.bounds.width}×${d.bounds.height})`
}
