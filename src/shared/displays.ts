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
}

export function toDisplayRef(d: DisplayInfo): DisplayRef {
  return { id: d.id, label: d.label, width: d.bounds.width, height: d.bounds.height }
}

export function matchDisplay(ref: DisplayRef | null, displays: DisplayInfo[]): DisplayInfo | null {
  if (!ref) return null
  return (
    displays.find((d) => d.id === ref.id) ??
    displays.find((d) => d.label === ref.label && d.bounds.width === ref.width && d.bounds.height === ref.height) ??
    null
  )
}

export function planTvWindows(tvs: Tv[], displays: DisplayInfo[], testMode: boolean): TvWindowPlan[] {
  return tvs.map((tv) => {
    if (testMode) return { tvId: tv.id, mode: 'windowed', bounds: null }
    const display = matchDisplay(tv.display, displays)
    if (!display || display.primary) return { tvId: tv.id, mode: 'hidden', bounds: null }
    return { tvId: tv.id, mode: 'fullscreen', bounds: display.bounds }
  })
}

export function unassignedSecondaryDisplays(tvs: Tv[], displays: DisplayInfo[]): DisplayInfo[] {
  const used = new Set(tvs.map((tv) => matchDisplay(tv.display, displays)?.id).filter((id) => id !== undefined))
  return displays.filter((d) => !d.primary && !used.has(d.id))
}

export function displayDescription(d: DisplayInfo, index: number): string {
  const name = d.label || (d.primary ? 'principal' : 'sem nome')
  return `Tela ${index + 1} — ${name} (${d.bounds.width}×${d.bounds.height})`
}
