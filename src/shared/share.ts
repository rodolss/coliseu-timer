/**
 * Something shown on a TV besides the timers: a window live, a print of one (`until`: null stays), or
 * an ended tournament's prizes (worked out from the championship when drawn).
 */
export type Share = { kind: 'live'; source: string; name: string } | { kind: 'print'; file: string; until: number | null } | { kind: 'prize' } | { kind: 'roster' }

/** How something new goes in: alone, as the second one, or in the place of one already there. */
export type ShareMode = 'replace' | 'add' | { swap: string }

/** A championship or a screen shows at most this many at once. */
export const MAX_SHARES = 2

export const shareKey = (s: Share): string => (s.kind === 'live' ? `live:${s.source}` : s.kind === 'print' ? `print:${s.file}` : s.kind)

export function putShare(list: Share[], item: Share, mode: ShareMode): Share[] {
  if (mode === 'replace') return [item]
  const key = shareKey(item)
  const target = mode === 'add' ? undefined : mode.swap
  if (list.some((s) => shareKey(s) === key)) {
    // Already there: never twice. Swapping another one for it just takes that other one off.
    return list.filter((s) => shareKey(s) !== target || target === key).map((s) => (shareKey(s) === key ? item : s))
  }
  if (target !== undefined && list.some((s) => shareKey(s) === target)) return list.map((s) => (shareKey(s) === target ? item : s))
  return [...list.slice(0, MAX_SHARES - 1), item]
}
