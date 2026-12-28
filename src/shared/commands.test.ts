import { beforeEach, describe, expect, test } from 'vitest'
import { applyCommand as applyRaw, championshipInputFromPreset, type Command, type ShareContent } from './commands'
import { applyClosing as applyCommand } from './test-start'
import { shareKey, type ShareMode } from './share'
import type { AppState, NewId } from './model'
import { defaultState, parseState } from './persistence'

const NOW = 1_000_000
let newId: NewId
let base: AppState

beforeEach(() => {
  let n = 0
  newId = () => `id${++n}`
  base = defaultState(newId) // presets id1..id8 (MAGIC, POKEMON, ONE PIECE, …)
})

function run(state: AppState, cmds: Command[], now = NOW): AppState {
  return cmds.reduce((s, cmd) => applyCommand(s, cmd, now, newId), state)
}

const magic = () => base.presets[0]!

function withChampionship(): AppState {
  return run(base, [{ type: 'championship/create', input: championshipInputFromPreset(magic()) }])
}

function withTwoTvs(state: AppState): AppState {
  return run(state, [
    { type: 'tv/create', name: 'TV 1', display: null },
    { type: 'tv/create', name: 'TV 2', display: null }
  ])
}

describe('championships', () => {
  test('create from a preset gives a ready timer at round 1', () => {
    const s = withChampionship()
    const c = s.championships[0]!
    expect(c.name).toBe('MAGIC')
    expect(c.presetId).toBe(magic().id)
    expect(c.round).toBe(1)
    expect(c.timer.status).toBe('ready')
    expect(c.timer.remainingMs).toBe(3000000)
    expect(c.timer.overtimeDurationMs).toBe(magic().overtimeDurationMs)
  })

  test('create with zero duration is rejected', () => {
    const input = { ...championshipInputFromPreset(magic()), durationMs: 0 }
    expect(applyCommand(base, { type: 'championship/create', input }, NOW, newId)).toBe(base)
  })

  test('create clamps volume to 0–1', () => {
    const input = { ...championshipInputFromPreset(magic()), volume: 5 }
    const s = run(base, [{ type: 'championship/create', input }])
    expect(s.championships[0]!.volume).toBe(1)
  })

  test('update duration on a ready timer resets it to the new duration', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    const next = run(s, [{ type: 'championship/update', id, patch: { durationMs: 2400000 } }])
    expect(next.championships[0]!.durationMs).toBe(2400000)
    expect(next.championships[0]!.timer.remainingMs).toBe(2400000)
  })

  test('update duration on a running timer keeps the current countdown', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    const next = run(s, [
      { type: 'timer/toggle', id },
      { type: 'championship/update', id, patch: { durationMs: 2400000 } }
    ])
    const c = next.championships[0]!
    expect(c.durationMs).toBe(2400000)
    expect(c.timer.status).toBe('running')
    expect(c.timer.endAt).toBe(NOW + 3000000)
  })

  test('update renames', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    expect(run(s, [{ type: 'championship/update', id, patch: { name: 'MAGIC Modern' } }]).championships[0]!.name).toBe(
      'MAGIC Modern'
    )
  })

  test('next round advances and restores the championship duration even after adding time', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    const next = run(s, [
      { type: 'timer/toggle', id },
      { type: 'timer/add', id, ms: 300000 },
      { type: 'championship/nextRound', id }
    ])
    const c = next.championships[0]!
    expect(c.round).toBe(2)
    expect(c.timer.status).toBe('ready')
    expect(c.timer.remainingMs).toBe(3000000)
    expect(c.timer.configuredDurationMs).toBe(3000000)
  })

  test('reset restores the championship duration', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    const next = run(s, [
      { type: 'timer/add', id, ms: 60000 },
      { type: 'timer/reset', id }
    ])
    expect(next.championships[0]!.timer.remainingMs).toBe(3000000)
  })

  test('remove clears the championship from every TV slot', () => {
    let s = withTwoTvs(withChampionship())
    const id = s.championships[0]!.id
    s = run(s, [
      { type: 'tv/assignSlot', tvId: s.tvs[0]!.id, slot: 0, championshipId: id },
      { type: 'tv/assignSlot', tvId: s.tvs[1]!.id, slot: 0, championshipId: id }
    ])
    expect(s.tvs.map((t) => t.slots)).toEqual([[id], [id]])
    const next = run(s, [{ type: 'championship/remove', id }])
    expect(next.championships).toEqual([])
    expect(next.tvs.map((t) => t.slots)).toEqual([[null], [null]])
  })

  test('a championship can be taken off one TV only, and the others close the gap', () => {
    let s = withTwoTvs(withChampionship())
    s = run(s, [{ type: 'championship/create', input: championshipInputFromPreset(s.presets[1]!) }])
    const [a, b] = s.championships.map((c) => c.id)
    s = run(s, [
      { type: 'tv/addChampionship', tvId: s.tvs[0]!.id, championshipId: a! },
      { type: 'tv/addChampionship', tvId: s.tvs[0]!.id, championshipId: b! },
      { type: 'tv/addChampionship', tvId: s.tvs[1]!.id, championshipId: a! }
    ])
    const next = run(s, [{ type: 'tv/removeChampionship', tvId: s.tvs[0]!.id, championshipId: a! }])
    expect(next.tvs[0]!.slots).toEqual([b])
    expect(next.tvs[1]!.slots).toEqual([a])
    expect(run(next, [{ type: 'tv/removeChampionship', tvId: s.tvs[0]!.id, championshipId: a! }])).toBe(next)
  })

  test('unknown ids leave the state untouched', () => {
    const s = withChampionship()
    for (const cmd of [
      { type: 'timer/toggle', id: 'nope' },
      { type: 'timer/add', id: 'nope', ms: 1000 },
      { type: 'championship/remove', id: 'nope' },
      { type: 'championship/nextRound', id: 'nope' }
    ] as Command[]) {
      expect(applyCommand(s, cmd, NOW, newId)).toBe(s)
    }
  })

  test('acknowledge stops a finished timer from being unacknowledged', () => {
    const input = { ...championshipInputFromPreset(magic()), durationMs: 1000, overtimeDurationMs: 0 }
    let s = run(base, [{ type: 'championship/create', input }])
    const id = s.championships[0]!.id
    s = run(s, [{ type: 'timer/toggle', id }], 0)
    s = run(s, [{ type: 'timer/acknowledge', id }], 5000)
    expect(s.championships[0]!.timer.status).toBe('finished')
    expect(s.championships[0]!.timer.acknowledged).toBe(true)
  })
})

describe('starting takes the list of players off the TV', () => {
  const live = { kind: 'live' as const, source: 'w1', name: 'Pareamentos' }
  const listed = (extra: Command[] = []): AppState => {
    const s = withChampionship()
    const target = { championship: s.championships[0]!.id }
    return run(s, [{ type: 'share/put', target, content: { kind: 'roster' }, mode: 'add' }, { type: 'share/put', target, content: live, mode: 'add' }, ...extra])
  }
  const shares = (s: AppState) => s.championships[0]!.shares

  test('the timer shows, and any other content stays', () => {
    const s = listed()
    const id = s.championships[0]!.id
    const started = run(s, [{ type: 'timer/toggle', id }])
    expect(started.championships[0]!.timer.status).toBe('running')
    expect(shares(started)).toEqual([live])
  })

  test('put back during the round it stays through a pause, and goes when the time runs again', () => {
    const s = listed()
    const id = s.championships[0]!.id
    const back = run(s, [{ type: 'timer/toggle', id }, { type: 'share/put', target: { championship: id }, content: { kind: 'roster' }, mode: 'replace' }])
    expect(shares(back)).toEqual([{ kind: 'roster' }])
    const paused = run(back, [{ type: 'timer/toggle', id }])
    expect(shares(paused)).toEqual([{ kind: 'roster' }])
    expect(shares(run(paused, [{ type: 'timer/toggle', id }]))).toEqual([])
    // The same for everyone at once.
    expect(shares(run(back, [{ type: 'all/pause' }, { type: 'all/resume' }]))).toEqual([])
  })

  test('a start that is refused leaves the list where it is', () => {
    const s = listed()
    const c = { ...s.championships[0]!, startedAt: null, registrationClosedAt: null }
    const open = { ...s, championships: [c] }
    expect(applyRaw(open, { type: 'timer/toggle', id: c.id }, NOW, newId).championships[0]!.shares).toHaveLength(2)
  })
})

describe('pause all', () => {
  function twoChampionships(): AppState {
    return run(base, [
      { type: 'championship/create', input: championshipInputFromPreset(base.presets[0]!) },
      { type: 'championship/create', input: championshipInputFromPreset(base.presets[1]!) }
    ])
  }

  test('pauses only running timers and marks them', () => {
    let s = twoChampionships()
    const [a, b] = s.championships.map((c) => c.id)
    s = run(s, [{ type: 'timer/toggle', id: a! }, { type: 'all/pause' }])
    const [ca, cb] = s.championships
    expect(ca!.timer.status).toBe('paused')
    expect(ca!.pausedByPauseAll).toBe(true)
    expect(cb!.timer.status).toBe('ready')
    expect(cb!.pausedByPauseAll).toBe(false)
    expect(b).toBeDefined()
  })

  test('resume restarts only the ones pause-all paused', () => {
    let s = twoChampionships()
    const [a, b] = s.championships.map((c) => c.id)
    s = run(s, [
      { type: 'timer/toggle', id: a! },
      { type: 'timer/toggle', id: b! },
      { type: 'timer/toggle', id: b! }, // b manually paused
      { type: 'all/pause' },
      { type: 'all/resume' }
    ])
    expect(s.championships[0]!.timer.status).toBe('running')
    expect(s.championships[0]!.pausedByPauseAll).toBe(false)
    expect(s.championships[1]!.timer.status).toBe('paused')
  })

  test('toggling a pause-all paused timer clears its mark', () => {
    let s = twoChampionships()
    const a = s.championships[0]!.id
    s = run(s, [{ type: 'timer/toggle', id: a }, { type: 'all/pause' }, { type: 'timer/toggle', id: a }])
    expect(s.championships[0]!.pausedByPauseAll).toBe(false)
    expect(s.championships[0]!.timer.status).toBe('running')
  })

  test('pause all with nothing running is a no-op', () => {
    const s = twoChampionships()
    expect(applyCommand(s, { type: 'all/pause' }, NOW, newId)).toBe(s)
  })
})

describe('tvs', () => {
  test('create gives a single empty slot with alarm on', () => {
    const s = run(base, [{ type: 'tv/create', name: 'TV Entrada', display: null }])
    expect(s.tvs[0]).toEqual({
      id: 'id9',
      name: 'TV Entrada',
      display: null,
      layout: 1,
      slots: [null],
      message: '',
      alarmOnTv: true,
      shares: [],
      audioDeviceId: '',
      released: false,
      rotation: 0,
      slideshow: false,
      showToday: true,
      showUpcoming: true,
      showFeatured: true
    })
  })

  test('shrinking the layout trims the slots', () => {
    let s = withTwoTvs(base)
    const tvId = s.tvs[0]!.id
    s = run(s, [{ type: 'tv/setLayout', id: tvId, layout: 4 }])
    expect(s.tvs[0]!.slots).toHaveLength(4)
    s = run(s, [{ type: 'tv/setLayout', id: tvId, layout: 2 }])
    expect(s.tvs[0]!.slots).toEqual([null, null])
  })

  test('assigning an out-of-range slot or unknown championship is rejected', () => {
    const s = withTwoTvs(withChampionship())
    const tvId = s.tvs[0]!.id
    expect(applyCommand(s, { type: 'tv/assignSlot', tvId, slot: 5, championshipId: s.championships[0]!.id }, NOW, newId)).toBe(s)
    expect(applyCommand(s, { type: 'tv/assignSlot', tvId, slot: 0, championshipId: 'nope' }, NOW, newId)).toBe(s)
  })

  test('the same championship can fill two slots on one TV and be cleared', () => {
    let s = withTwoTvs(withChampionship())
    const tvId = s.tvs[0]!.id
    const id = s.championships[0]!.id
    s = run(s, [
      { type: 'tv/setLayout', id: tvId, layout: 2 },
      { type: 'tv/assignSlot', tvId, slot: 0, championshipId: id },
      { type: 'tv/assignSlot', tvId, slot: 1, championshipId: id },
      { type: 'tv/assignSlot', tvId, slot: 1, championshipId: null }
    ])
    // Taking a championship off a TV closes the gap: the TV keeps one slot per championship.
    expect(s.tvs[0]!.slots).toEqual([id])
    expect(s.tvs[0]!.layout).toBe(1)
  })

  test('update and remove', () => {
    let s = withTwoTvs(base)
    const tvId = s.tvs[0]!.id
    s = run(s, [{ type: 'tv/update', id: tvId, patch: { name: 'TV Fundo', alarmOnTv: false, message: 'Boa sorte!' } }])
    expect(s.tvs[0]).toMatchObject({ name: 'TV Fundo', alarmOnTv: false, message: 'Boa sorte!' })
    s = run(s, [{ type: 'tv/remove', id: tvId }])
    expect(s.tvs).toHaveLength(1)
  })
})

describe('presets and settings', () => {
  test('create, update and remove presets', () => {
    let s = run(base, [{ type: 'preset/create', input: { ...magic(), name: 'LORCANA' } as never }])
    const created = s.presets.at(-1)!
    expect(created.name).toBe('LORCANA')
    expect(created.id).not.toBe(magic().id)
    s = run(s, [{ type: 'preset/update', id: created.id, patch: { durationMs: 1800000 } }])
    expect(s.presets.at(-1)!.durationMs).toBe(1800000)
  })

  test('removing a preset detaches championships made from it', () => {
    let s = withChampionship()
    s = run(s, [{ type: 'preset/remove', id: magic().id }])
    expect(s.presets.map((p) => p.name)).not.toContain('MAGIC')
    expect(s.presets).toHaveLength(7)
    expect(s.championships[0]!.presetId).toBeNull()
  })

  test('preset update with invalid duration is rejected', () => {
    expect(applyCommand(base, { type: 'preset/update', id: magic().id, patch: { durationMs: -1 } }, NOW, newId)).toBe(base)
  })

  test('settings update merges', () => {
    const s = run(base, [{ type: 'settings/update', patch: { testMode: true } }])
    expect(s.settings).toEqual({ alarmPlaysTimeUp: 1, alarmPlaysFinal: 2, alarmSound: { kind: 'builtin', id: 'classic' }, alarmVolume: 1, openAtLogin: true, panelAudioDeviceId: '', testMode: true, gameLogosAdded: true, presetRulesVersion: 2, ignoredDisplayIds: [], roundBreakMs: 600_000, storeName: 'ColiseuTCG', storeLogo: null, checkinUrl: '', voiceAnnouncements: true, hideMainTv: false, lockMouse: true, showWidget: true, widgetPlace: null, lastSeenVersion: '', storeCapacity: 108, drawMs: 60_000, drawKind: 'battle', drawVolume: 0.7, liteMode: false })
  })
})

test('an unknown command type leaves the state untouched', () => {
  expect(applyCommand(base, { type: 'hack/everything' } as unknown as Command, NOW, newId)).toBe(base)
})

test('a TV screen can be released and locked again', () => {
  let s = run(base, [{ type: 'tv/create', name: 'TV 1', display: null }])
  const id = s.tvs[0]!.id
  expect(s.tvs[0]!.released).toBe(false)
  s = run(s, [{ type: 'tv/update', id, patch: { released: true } }])
  expect(s.tvs[0]!.released).toBe(true)
  s = run(s, [{ type: 'tv/update', id, patch: { released: false } }])
  expect(s.tvs[0]!.released).toBe(false)
})

test('a TV picture can be rotated', () => {
  let s = run(base, [{ type: 'tv/create', name: 'TV 1', display: null }])
  const id = s.tvs[0]!.id
  expect(s.tvs[0]!.rotation).toBe(0)
  s = run(s, [{ type: 'tv/update', id, patch: { rotation: 90 } }])
  expect(s.tvs[0]!.rotation).toBe(90)
})

describe('screens and all-TV changes', () => {

  test('one change applies to every TV', () => {
    let s = run(base, [
      { type: 'tv/create', name: 'TV 1', display: null },
      { type: 'tv/create', name: 'TV 2', display: null }
    ])
    s = run(s, [{ type: 'tvs/updateAll', patch: { rotation: 180, alarmOnTv: false, message: 'Pausa' } }])
    expect(s.tvs.map((t) => [t.rotation, t.alarmOnTv, t.message])).toEqual([
      [180, false, 'Pausa'],
      [180, false, 'Pausa']
    ])
  })
})

describe('adding championships to a TV', () => {
  function withFive(): AppState {
    let s = run(base, [{ type: 'tv/create', name: 'TV 1', display: null }])
    for (let i = 0; i < 5; i++) s = run(s, [{ type: 'championship/create', input: championshipInputFromPreset(base.presets[i]!) }])
    return s
  }

  test('each new championship gets its own slot, up to four', () => {
    let s = withFive()
    const tvId = s.tvs[0]!.id
    const [a, b, c, d, e] = s.championships.map((x) => x.id)
    s = run(s, [{ type: 'tv/addChampionship', tvId, championshipId: a! }])
    expect(s.tvs[0]).toMatchObject({ layout: 1, slots: [a] })
    s = run(s, [
      { type: 'tv/addChampionship', tvId, championshipId: b! },
      { type: 'tv/addChampionship', tvId, championshipId: c! },
      { type: 'tv/addChampionship', tvId, championshipId: d! }
    ])
    expect(s.tvs[0]).toMatchObject({ layout: 4, slots: [a, b, c, d] })
    expect(applyCommand(s, { type: 'tv/addChampionship', tvId, championshipId: e! }, NOW, newId)).toBe(s)
  })

  test('a championship already on the TV, or unknown, is not added', () => {
    let s = withFive()
    const tvId = s.tvs[0]!.id
    const a = s.championships[0]!.id
    s = run(s, [{ type: 'tv/addChampionship', tvId, championshipId: a }])
    expect(applyCommand(s, { type: 'tv/addChampionship', tvId, championshipId: a }, NOW, newId)).toBe(s)
    expect(applyCommand(s, { type: 'tv/addChampionship', tvId, championshipId: 'nope' }, NOW, newId)).toBe(s)
  })

  test('taking the last championship off leaves the TV resting with one empty slot', () => {
    let s = withFive()
    const tvId = s.tvs[0]!.id
    const a = s.championships[0]!.id
    s = run(s, [
      { type: 'tv/addChampionship', tvId, championshipId: a },
      { type: 'tv/assignSlot', tvId, slot: 0, championshipId: null }
    ])
    expect(s.tvs[0]).toMatchObject({ layout: 1, slots: [null] })
  })

  test('removing a championship closes its gap on every TV', () => {
    let s = withFive()
    const tvId = s.tvs[0]!.id
    const [a, b] = s.championships.map((x) => x.id)
    s = run(s, [
      { type: 'tv/addChampionship', tvId, championshipId: a! },
      { type: 'tv/addChampionship', tvId, championshipId: b! },
      { type: 'championship/remove', id: a! }
    ])
    expect(s.tvs[0]).toMatchObject({ layout: 1, slots: [b] })
  })
})

describe('content shared on a championship', () => {
  const put = (s: AppState, id: string, content: ShareContent, mode: ShareMode, at = NOW) => applyCommand(s, { type: 'share/put', target: { championship: id }, content, mode }, at, newId)
  const print = (file: string): ShareContent => ({ kind: 'print', file })
  const live: ShareContent = { kind: 'live', source: 'w1', name: 'Pareamento' }
  const setup = () => {
    const s = withChampionship()
    return { s, id: s.championships[0]!.id }
  }

  test('each print leaves the TV 7 minutes after it went in', async () => {
    const { tickState } = await import('./tick')
    const { s, id } = setup()
    const one = put(s, id, print('a.png'), 'replace')
    const two = put(one, id, print('b.png'), 'add', NOW + 60_000)
    expect(two.championships[0]!.shares).toEqual([
      { kind: 'print', file: 'a.png', until: NOW + 7 * 60_000 },
      { kind: 'print', file: 'b.png', until: NOW + 8 * 60_000 }
    ])
    expect(tickState(two, NOW + 6 * 60_000)).toBe(two)
    expect(tickState(two, NOW + 7 * 60_000).championships[0]!.shares).toEqual([{ kind: 'print', file: 'b.png', until: NOW + 8 * 60_000 }])
  })

  test('one is removed and the other stays; an unknown one changes nothing', () => {
    const { s, id } = setup()
    const two = put(put(s, id, print('a.png'), 'replace'), id, live, 'add')
    const off = applyCommand(two, { type: 'share/remove', target: { championship: id }, key: 'print:a.png' }, NOW, newId)
    expect(off.championships[0]!.shares).toEqual([live])
    expect(applyCommand(off, { type: 'share/remove', target: { championship: id }, key: 'print:a.png' }, NOW, newId)).toBe(off)
    expect(put(s, 'nope', live, 'replace')).toBe(s)
  })

  test('a live window is never restored after a restart', () => {
    const { s, id } = setup()
    const next = put(put(s, id, live, 'replace'), id, print('a.png'), 'add')
    expect(parseState(JSON.parse(JSON.stringify(next)), NOW, newId).championships[0]!.shares).toEqual([{ kind: 'print', file: 'a.png', until: NOW + 7 * 60_000 }])
  })
})

test('forgetting a TV does not stop its screen from becoming a TV again when connected', () => {
  let s2 = run(base, [{ type: 'tv/create', name: 'TV 1', display: { id: 7, label: 'SAMSUNG', width: 1920, height: 1080 } }])
  s2 = run(s2, [{ type: 'tv/remove', id: s2.tvs[0]!.id }])
  expect(s2.tvs).toEqual([])
  expect(s2.settings.ignoredDisplayIds).toEqual([])
})

describe('reordering TVs', () => {
  function threeTvs(): AppState {
    return run(base, [
      { type: 'tv/create', name: 'A', display: null },
      { type: 'tv/create', name: 'B', display: null },
      { type: 'tv/create', name: 'C', display: null }
    ])
  }
  const names = (s: AppState) => s.tvs.map((t) => t.name)

  test('a TV moves to the chosen position', () => {
    const s = threeTvs()
    const c = s.tvs[2]!.id
    expect(names(run(s, [{ type: 'tv/move', id: c, toIndex: 0 }]))).toEqual(['C', 'A', 'B'])
    const a = s.tvs[0]!.id
    expect(names(run(s, [{ type: 'tv/move', id: a, toIndex: 2 }]))).toEqual(['B', 'C', 'A'])
  })

  test('positions beyond the list go to the end; the same place or an unknown TV changes nothing', () => {
    const s = threeTvs()
    expect(names(run(s, [{ type: 'tv/move', id: s.tvs[0]!.id, toIndex: 99 }]))).toEqual(['B', 'C', 'A'])
    expect(applyCommand(s, { type: 'tv/move', id: s.tvs[1]!.id, toIndex: 1 }, NOW, newId)).toBe(s)
    expect(applyCommand(s, { type: 'tv/move', id: 'nope', toIndex: 0 }, NOW, newId)).toBe(s)
  })
})

test('a championship remembers how many players it has; anything but a whole number from 1 means not told', () => {
  const s = withChampionship()
  const id = s.championships[0]!.id
  expect(s.championships[0]!.players).toBeNull()
  expect(run(s, [{ type: 'championship/update', id, patch: { players: 12, totalRounds: 4 } }]).championships[0]).toMatchObject({ players: 12, totalRounds: 4 })
  expect(run(s, [{ type: 'championship/update', id, patch: { players: 12.7 } }]).championships[0]!.players).toBe(12)
  for (const players of [0, -3, Number.NaN, null]) {
    expect(run(s, [{ type: 'championship/update', id, patch: { players } }]).championships[0]!.players).toBeNull()
  }
  // Starting another championship from a preset never brings players along.
  expect(run(base, [{ type: 'championship/create', input: { ...championshipInputFromPreset(magic()), players: 30 } }]).championships[0]!.players).toBeNull()
})

describe('the tables a tournament uses', () => {
  test('its first table is kept as a whole number from 1; anything else means not told', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    expect(s.championships[0]).toMatchObject({ firstTable: null, tablesUntil: null })
    expect(run(s, [{ type: 'championship/update', id, patch: { players: 16, firstTable: 9.4 } }]).championships[0]!.firstTable).toBe(9)
    for (const firstTable of [0, -2, Number.NaN, null]) {
      expect(run(s, [{ type: 'championship/update', id, patch: { firstTable } }]).championships[0]!.firstTable).toBeNull()
    }
    // A new championship from a preset never brings tables along.
    expect(run(base, [{ type: 'championship/create', input: { ...championshipInputFromPreset(magic()), firstTable: 5 } }]).championships[0]!.firstTable).toBeNull()
  })

  test('telling the tables puts them on the TV for five minutes; an edit that keeps them does not', () => {
    const open = withChampionship()
    const id = open.championships[0]!.id
    // While the registrations are open, only the list on the TV says where it will be.
    expect(run(open, [{ type: 'championship/update', id, patch: { players: 16, firstTable: 9 } }], NOW).championships[0]!.tablesUntil).toBeNull()
    const s = run(open, [{ type: 'roster/close', id }], NOW)
    const told = run(s, [{ type: 'championship/update', id, patch: { players: 16, firstTable: 9 } }], NOW)
    expect(told.championships[0]!.tablesUntil).toBe(NOW + 5 * 60_000)
    const later = NOW + 10 * 60_000
    const renamed = run(told, [{ type: 'championship/update', id, patch: { name: 'Pioneer', players: 16, firstTable: 9 } }], later)
    expect(renamed.championships[0]!.tablesUntil).toBe(NOW + 5 * 60_000)
    const moved = run(told, [{ type: 'championship/update', id, patch: { firstTable: 20 } }], later)
    expect(moved.championships[0]!.tablesUntil).toBe(later + 5 * 60_000)
    const morePlayers = run(told, [{ type: 'championship/update', id, patch: { players: 18 } }], later)
    expect(morePlayers.championships[0]!.tablesUntil).toBe(later + 5 * 60_000)
  })

  test('without players or a first table there is nothing to show', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    expect(run(s, [{ type: 'championship/update', id, patch: { players: 16 } }]).championships[0]!.tablesUntil).toBeNull()
    expect(run(s, [{ type: 'championship/update', id, patch: { firstTable: 3 } }]).championships[0]!.tablesUntil).toBeNull()
  })

  test('"Mostrar mesas na TV" shows them again for five minutes', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    const told = run(s, [{ type: 'championship/update', id, patch: { players: 16, firstTable: 9 } }], NOW)
    const later = NOW + 30 * 60_000
    expect(run(told, [{ type: 'championship/showTables', id }], later).championships[0]!.tablesUntil).toBe(later + 5 * 60_000)
    // Nothing to show without tables.
    expect(run(s, [{ type: 'championship/showTables', id }], later).championships[0]!.tablesUntil).toBeNull()
  })
})

test('the store seats 108 players at once until the organizer says otherwise', () => {
  expect(base.settings.storeCapacity).toBe(108)
  expect(run(base, [{ type: 'settings/update', patch: { storeCapacity: 80 } }]).settings.storeCapacity).toBe(80)
})

test('the history keeps how many players an ended tournament had', () => {
  const s = withChampionship()
  const id = s.championships[0]!.id
  const ended = run(s, [{ type: 'championship/update', id, patch: { players: 9 } }, { type: 'timer/toggle', id }, { type: 'championship/end', id }])
  expect(ended.history.at(-1)).toMatchObject({ players: 9 })
})

describe('prize settings', () => {
  test('a game model starts with its prize settings, and a championship takes them from its model', () => {
    const rift = base.presets.find((p) => p.name === 'RIFTBOUND')!
    expect(rift.prize).toEqual({ unit: 'money', entry: 35, passOn: 7, storePercent: 20, fixedPot: null, places: 'third' })
    const s = run(base, [{ type: 'championship/create', input: championshipInputFromPreset(rift) }])
    expect(s.championships[0]!.prize).toEqual(rift.prize)
  })

  test('a championship prize can be adjusted for that tournament, kept in range', () => {
    const s = withChampionship()
    const id = s.championships[0]!.id
    const after = run(s, [{ type: 'championship/update', id, patch: { prize: { unit: 'money', entry: 25, passOn: 0, storePercent: 150, fixedPot: null } } }])
    expect(after.championships[0]!.prize).toEqual({ unit: 'money', entry: 25, passOn: 0, storePercent: 100, fixedPot: null })
    expect(after.presets[0]!.prize.entry).toBe(20) // the model stays as it was
  })

  test('a model can change its prize settings', () => {
    const s = run(base, [{ type: 'preset/update', id: magic().id, patch: { prize: { ...magic().prize, unit: 'boosters', entry: 0.5 } } }])
    expect(s.presets[0]!.prize).toMatchObject({ unit: 'boosters', entry: 0.5 })
  })
})

describe('content shared on a screen', () => {
  const tvs = () => ['a', 'b', 'c'].reduce((s, id) => applyCommand(s, { type: 'tv/create', name: id, display: null }, 0, () => id), defaultState(() => 'p'))
  const run = (s: AppState, cmd: Command) => applyCommand(s, cmd, 0, () => 'x')
  const shares = (s: AppState) => s.tvs.map((t) => t.shares.map(shareKey))
  const print = (file: string): ShareContent => ({ kind: 'print', file })

  test('it goes to the chosen screens, up to two each, and stays until removed', () => {
    let s = run(tvs(), { type: 'share/put', target: { tvs: ['a', 'c'] }, content: print('p.png'), mode: 'replace' })
    s = run(s, { type: 'share/put', target: { tvs: ['a', 'b'] }, content: { kind: 'live', source: 'w1', name: 'W' }, mode: 'add' })
    expect(shares(s)).toEqual([['print:p.png', 'live:w1'], ['live:w1'], ['print:p.png']])
    expect(s.tvs[0]!.shares[0]).toEqual({ kind: 'print', file: 'p.png', until: null })
    expect(shares(run(s, { type: 'share/remove', target: { tvs: ['a'] }, key: 'live:w1' }))[0]).toEqual(['print:p.png'])
  })

  test('nothing to change keeps the same state', () => {
    const s = tvs()
    expect(run(s, { type: 'share/remove', target: { tvs: ['a', 'nope'] }, key: 'live:w1' })).toBe(s)
  })
})

describe('alarm repeats for every game at once', () => {
  const run = (s: AppState, cmd: Command) => applyCommand(s, cmd, 0, () => 'c1')
  const start = () => {
    const s = defaultState(() => 'p' + Math.random())
    return run(s, { type: 'championship/create', input: championshipInputFromPreset(s.presets[0]!) })
  }
  const plays = (list: { alarmPlaysTimeUp: number; alarmPlaysFinal: number }[]) => [...new Set(list.map((x) => `${x.alarmPlaysTimeUp}/${x.alarmPlaysFinal}`))]

  test('changes every model and open tournament, one situation at a time, and is remembered', () => {
    const s = run(start(), { type: 'alarms/set', timeUp: 3 })
    expect([plays(s.presets), plays(s.championships)]).toEqual([['3/2'], ['3/2']])
    expect(s.settings).toMatchObject({ alarmPlaysTimeUp: 3, alarmPlaysFinal: 2 })
    expect(parseState(JSON.parse(JSON.stringify(s)), 0, () => 'n').settings).toMatchObject({ alarmPlaysTimeUp: 3, alarmPlaysFinal: 2 })
  })

  test('stays between none and ten', () => {
    expect(run(start(), { type: 'alarms/set', final: 99 }).settings.alarmPlaysFinal).toBe(10)
    expect(run(start(), { type: 'alarms/set', final: -1 }).presets[0]!.alarmPlaysFinal).toBe(0)
  })
})

test('the alarm sound and volume are chosen for every game too, and remembered', () => {
  const sound = { kind: 'file' as const, file: 'gong.mp3', label: 'Gongo' }
  const s = applyCommand(defaultState(() => 'p' + Math.random()), { type: 'alarms/set', sound, volume: 0.4 }, 0, () => 'x')
  expect(new Set(s.presets.map((p) => JSON.stringify([p.sound, p.volume])))).toEqual(new Set([JSON.stringify([sound, 0.4])]))
  expect(parseState(JSON.parse(JSON.stringify(s)), 0, () => 'n').settings).toMatchObject({ alarmSound: sound, alarmVolume: 0.4 })
})
