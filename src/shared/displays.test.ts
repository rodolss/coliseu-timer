import { describe, expect, test } from 'vitest'
import {
  displayDescription,
  matchDisplay,
  planTvWindows,
  toDisplayRef,
  unassignedSecondaryDisplays,
  type DisplayInfo
} from './displays'
import type { Tv } from './model'

const notebook: DisplayInfo = { id: 1, label: 'Tela integrada', primary: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
const tvA: DisplayInfo = { id: 2, label: 'SAMSUNG', primary: false, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
const tvB: DisplayInfo = { id: 3, label: 'LG TV', primary: false, bounds: { x: 3840, y: 0, width: 3840, height: 2160 } }

function tv(id: string, display: DisplayInfo | null): Tv {
  return {
    id,
    name: id,
    display: display ? toDisplayRef(display) : null,
    layout: 1,
    slots: [null],
    message: '',
    alarmOnTv: true,
    released: false,
    rotation: 0,
    audioDeviceId: ''
  }
}

describe('matchDisplay', () => {
  test('matches by id', () => {
    expect(matchDisplay(toDisplayRef(tvA), [notebook, tvA, tvB])).toBe(tvA)
  })

  test('falls back to label and size when Windows renumbers displays', () => {
    const renumbered = { ...tvA, id: 99 }
    expect(matchDisplay(toDisplayRef(tvA), [notebook, renumbered])).toBe(renumbered)
  })

  test('returns null when the display is gone', () => {
    expect(matchDisplay(toDisplayRef(tvA), [notebook, tvB])).toBeNull()
    expect(matchDisplay(null, [notebook, tvA])).toBeNull()
  })
})

describe('planTvWindows', () => {
  test('fullscreen on the matched secondary display', () => {
    expect(planTvWindows([tv('t1', tvA)], [notebook, tvA], false)).toEqual([
      { tvId: 't1', mode: 'fullscreen', bounds: tvA.bounds, onTop: true }
    ])
  })

  test('hidden when the display is disconnected', () => {
    expect(planTvWindows([tv('t1', tvA)], [notebook], false)).toEqual([{ tvId: 't1', mode: 'hidden', bounds: null, onTop: false }])
  })

  test('hidden when the matched display is the primary one, so the panel is never covered', () => {
    expect(planTvWindows([tv('t1', notebook)], [notebook, tvA], false)).toEqual([
      { tvId: 't1', mode: 'hidden', bounds: null, onTop: false }
    ])
  })

  test('hidden when no display was chosen', () => {
    expect(planTvWindows([tv('t1', null)], [notebook, tvA], false)[0]!.mode).toBe('hidden')
  })

  test('test mode opens every TV as a normal window', () => {
    expect(planTvWindows([tv('t1', tvA), tv('t2', null)], [notebook], true)).toEqual([
      { tvId: 't1', mode: 'windowed', bounds: null, onTop: false },
      { tvId: 't2', mode: 'windowed', bounds: null, onTop: false }
    ])
  })
})

test('unassignedSecondaryDisplays skips the primary and displays already in use', () => {
  expect(unassignedSecondaryDisplays([tv('t1', tvA)], [notebook, tvA, tvB])).toEqual([tvB])
})

test('displayDescription is human readable', () => {
  expect(displayDescription(tvB, 2)).toBe('Tela 3 — LG TV (3840×2160)')
  expect(displayDescription({ ...notebook, label: '' }, 0)).toBe('Tela 1 — principal (1920×1080)')
})

test('hasTaskbar spots a display whose work area is smaller than its bounds', async () => {
  const { hasTaskbar } = await import('./displays')
  const bounds = { x: -1080, y: 95, width: 1080, height: 1920 }
  expect(hasTaskbar(bounds, { ...bounds, height: 1872 })).toBe(true)
  expect(hasTaskbar(bounds, { ...bounds })).toBe(false)
})

describe('one display per TV', () => {
  const samsung = (id: number, x: number): DisplayInfo => ({
    id,
    label: 'SAMSUNG',
    primary: false,
    bounds: { x, y: 0, width: 1920, height: 1080 }
  })
  const before = [notebook, samsung(11, 1920), samsung(12, 3840), samsung(13, 5760)]
  const tvs = [tv('t1', before[1]!), tv('t2', before[2]!), tv('t3', before[3]!)]

  test('three identical TVs keep three different screens after Windows renumbers them', async () => {
    const { assignDisplays } = await import('./displays')
    const after = [notebook, samsung(21, 1920), samsung(22, 3840), samsung(23, 5760)]
    const plans = planTvWindows(tvs, after, false)
    expect(plans.map((p) => p.bounds?.x)).toEqual([1920, 3840, 5760])
    const assigned = assignDisplays(tvs, after)
    expect(new Set([...assigned.values()].map((d) => d?.id)).size).toBe(3)
  })

  test('an exact id match wins over a label match claimed by another TV', async () => {
    const { assignDisplays } = await import('./displays')
    const after = [notebook, samsung(21, 1920), samsung(12, 3840), samsung(23, 5760)]
    const assigned = assignDisplays(tvs, after)
    expect(assigned.get('t2')?.id).toBe(12)
    expect(assigned.get('t1')?.id).not.toBe(12)
    expect(assigned.get('t3')?.id).not.toBe(12)
  })

  test('two TVs saved on the same screen: only the first gets it', async () => {
    const { assignDisplays } = await import('./displays')
    const assigned = assignDisplays([tv('a', tvA), tv('b', tvA)], [notebook, tvA, tvB])
    expect(assigned.get('a')).toBe(tvA)
    expect(assigned.get('b')).toBeNull()
  })

  test('unassignedSecondaryDisplays counts screens claimed through the label fallback', () => {
    const after = [notebook, samsung(21, 1920), samsung(22, 3840), samsung(23, 5760), samsung(24, 7680)]
    expect(unassignedSecondaryDisplays(tvs, after).map((d) => d.id)).toEqual([24])
  })
})

describe('releasing a TV screen', () => {
  test('a fullscreen TV stays on top unless released', () => {
    const released = { ...tv('t1', tvA), released: true }
    expect(planTvWindows([tv('t1', tvA)], [notebook, tvA], false)[0]!.onTop).toBe(true)
    expect(planTvWindows([released], [notebook, tvA], false)[0]).toEqual({
      tvId: 't1',
      mode: 'fullscreen',
      bounds: tvA.bounds,
      onTop: false
    })
  })

  test('hidden and test-mode windows are never on top', () => {
    expect(planTvWindows([tv('t1', null)], [notebook], false)[0]!.onTop).toBe(false)
    expect(planTvWindows([tv('t1', tvA)], [notebook, tvA], true)[0]!.onTop).toBe(false)
  })
})

describe('every TV screen shows up on its own', () => {
  test('each connected secondary screen without a TV gets one, named after the next free number', async () => {
    const { tvsToAdd } = await import('./displays')
    const tvs = [{ ...tv('t1', tvA), name: 'TV 1' }]
    const extra: DisplayInfo = { id: 4, label: 'LG', primary: false, bounds: { x: 0, y: 1080, width: 1920, height: 1080 } }
    expect(tvsToAdd(tvs, [notebook, tvA, tvB, extra], [])).toEqual([
      { name: 'Tela Principal', display: toDisplayRef(notebook) },
      { name: 'TV 2', display: toDisplayRef(tvB) },
      { name: 'TV 3', display: toDisplayRef(extra) }
    ])
  })

  test('a screen the user removed its TV from stays out', async () => {
    const { tvsToAdd } = await import('./displays')
    expect(tvsToAdd([], [notebook, tvA, tvB], [tvA.id])).toEqual([
      { name: 'Tela Principal', display: toDisplayRef(notebook) },
      { name: 'TV 1', display: toDisplayRef(tvB) }
    ])
  })

  test('the computer screen (where the panel is) shows up too, as "Tela Principal"', async () => {
    const { tvsToAdd } = await import('./displays')
    expect(tvsToAdd([], [notebook], [])).toEqual([{ name: 'Tela Principal', display: toDisplayRef(notebook) }])
  })

  test('the computer screen is still never covered by a TV window', () => {
    expect(planTvWindows([tv('t1', notebook)], [notebook], false)[0]!.mode).toBe('hidden')
  })
})
