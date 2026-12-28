import { describe, expect, test } from 'vitest'
import type { AppState } from './model'
import { applyCommand, championshipInputFromPreset } from './commands'
import { defaultState, parseState } from './persistence'
import { createTimer, startTimer } from './timer'

function idGen() {
  let n = 0
  return () => `id${++n}`
}

const NOW = 1_800_000_000_000

function sampleState(): AppState {
  const base = defaultState(idGen())
  const preset = base.presets[0]!
  return {
    ...base,
    championships: [
      {
        ...preset,
        id: 'c1',
        presetId: preset.id,
        round: 2,
        timer: createTimer(preset.durationMs, preset),
        pausedByPauseAll: false,
        shares: [],
        ended: false,
        startedAt: null,
        endedAt: null,
        players: null,
        firstTable: null,
        tablesUntil: null,
        registrationClosedAt: null
      }
    ],
    tvs: [
      {
        id: 'tv1',
        name: 'TV Entrada',
        display: { id: 7, label: 'SAMSUNG', width: 1920, height: 1080 },
        layout: 1,
        slots: ['c1'],
        message: 'Pareamentos no mural',
        alarmOnTv: true,
        shares: [],
        audioDeviceId: '',
        released: false,
        rotation: 0,
        slideshow: false,
        showToday: true,
        showUpcoming: true,
        showFeatured: true
      }
    ]
  }
}

describe('defaultState', () => {
  const s = defaultState(idGen())

  test('ships a preset for each game', () => {
    expect(s.presets.map((p) => p.name)).toEqual(['MAGIC', 'POKEMON', 'ONE PIECE', 'RIFTBOUND', 'YU-GI-OH!', 'LORCANA', 'FLESH AND BLOOD', 'STAR WARS: UNLIMITED'])
    // Round time of each game's main format (see format-rules.ts).
    expect(s.presets.map((p) => p.durationMs / 60000)).toEqual([50, 50, 35, 60, 50, 50, 55, 55])
    expect(s.presets.slice(0, 3).map((p) => p.endMessage)).toEqual(['TEMPO! 5 TURNOS EXTRAS', 'TEMPO! 3 TURNOS EXTRAS', 'TEMPO! 3 TURNOS EXTRAS'])
    for (const p of s.presets) {
      expect(p.totalRounds).toBe(4)
      expect(p.sound).toEqual({ kind: 'builtin', id: 'classic' })
      expect(p.volume).toBe(1)
      expect(p.image).toMatch(/^logo:/)
    }
  })

  test('starts with no championships, no TVs and default settings', () => {
    expect(s.championships).toEqual([])
    expect(s.tvs).toEqual([])
    expect(s.settings).toEqual({ alarmPlaysTimeUp: 1, alarmPlaysFinal: 2, alarmSound: { kind: 'builtin', id: 'classic' }, alarmVolume: 1, openAtLogin: true, panelAudioDeviceId: '', testMode: false, gameLogosAdded: true, presetRulesVersion: 3, ignoredDisplayIds: [], roundBreakMs: 600_000, storeName: 'ColiseuTCG', storeLogo: null, checkinUrl: '', voiceAnnouncements: true, hideMainTv: false, lockMouse: true, showWidget: true, widgetPlace: null, lastSeenVersion: '', storeCapacity: 108, drawMs: 60_000, drawKind: 'battle', drawVolume: 0.7, liteMode: false })
    expect(s.version).toBe(1)
  })
})

describe('parseState', () => {
  test.each([null, 'lixo', 42, { version: 2 }, { version: 1 }])('falls back to defaults for %j', (raw) => {
    const s = parseState(raw, NOW, idGen())
    expect(s.presets.slice(0, 3).map((p) => p.name)).toEqual(['MAGIC', 'POKEMON', 'ONE PIECE'])
    expect(s.championships).toEqual([])
  })

  test('round-trips a valid state through JSON', () => {
    const original = sampleState()
    const parsed = parseState(JSON.parse(JSON.stringify(original)), NOW, idGen())
    expect(parsed).toEqual(original)
  })

  test('a timer that ran past its overtime while closed comes back finished and unacknowledged', () => {
    const s = sampleState()
    const startedLongAgo = startTimer(s.championships[0]!.timer, NOW - 4 * 3600_000)
    s.championships[0] = { ...s.championships[0]!, timer: startedLongAgo }
    const parsed = parseState(JSON.parse(JSON.stringify(s)), NOW, idGen())
    expect(parsed.championships[0]!.timer.status).toBe('finished')
    expect(parsed.championships[0]!.timer.acknowledged).toBe(false)
  })

  test('a timer still within its time keeps running on the original endAt', () => {
    const s = sampleState()
    const running = startTimer(s.championships[0]!.timer, NOW - 60_000)
    s.championships[0] = { ...s.championships[0]!, timer: running }
    const parsed = parseState(JSON.parse(JSON.stringify(s)), NOW, idGen())
    expect(parsed.championships[0]!.timer.status).toBe('running')
    expect(parsed.championships[0]!.timer.endAt).toBe(running.endAt)
  })

  test('drops invalid championships and keeps valid ones', () => {
    const s = JSON.parse(JSON.stringify(sampleState()))
    s.championships.push({ name: 'sem id' })
    const parsed = parseState(s, NOW, idGen())
    expect(parsed.championships.map((c) => c.id)).toEqual(['c1'])
  })

  test('clears slots that point to missing championships and fixes slot length', () => {
    const s = JSON.parse(JSON.stringify(sampleState()))
    s.tvs[0].slots = ['fantasma']
    s.tvs[0].layout = 3
    const parsed = parseState(s, NOW, idGen())
    expect(parsed.tvs[0]!.slots).toEqual([null])
  })

  test('clamps out-of-range values', () => {
    const s = JSON.parse(JSON.stringify(sampleState()))
    s.championships[0].volume = 3
    s.championships[0].round = 0
    s.tvs[0].layout = 7
    const parsed = parseState(s, NOW, idGen())
    expect(parsed.championships[0]!.volume).toBe(1)
    expect(parsed.championships[0]!.round).toBe(1)
    expect(parsed.tvs[0]!.layout).toBe(1)
    expect(parsed.tvs[0]!.slots).toEqual(['c1'])
  })

  test('keeps an empty preset list when the user deleted them all', () => {
    const s = JSON.parse(JSON.stringify(sampleState()))
    s.presets = []
    expect(parseState(s, NOW, idGen()).presets).toEqual([])
  })
})

test('a released TV is locked on top again after a restart', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  s.tvs[0].released = true
  expect(parseState(s, NOW, idGen()).tvs[0]!.released).toBe(false)
})

test('presets come with the end-of-overtime message and alarm counts', () => {
  for (const p of defaultState(idGen()).presets) {
    expect(p.finalMessage).toBe('REPORTEM OS RESULTADOS')
    expect(p.alarmPlaysTimeUp).toBe(1)
    expect(p.alarmPlaysFinal).toBe(2)
  }
})

test('older saved data gets the new fields, and counts are kept between 0 and 10', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  delete s.championships[0].finalMessage
  delete s.presets[0].alarmPlaysFinal
  s.championships[0].alarmPlaysTimeUp = 50
  const parsed = parseState(s, NOW, idGen())
  expect(parsed.championships[0]!.finalMessage).toBe('REPORTEM OS RESULTADOS')
  expect(parsed.championships[0]!.alarmPlaysTimeUp).toBe(10)
  expect(parsed.presets[0]!.alarmPlaysFinal).toBe(2)
})

test('the TV rotation is kept, and anything invalid means no rotation', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  s.tvs[0].rotation = 270
  expect(parseState(s, NOW, idGen()).tvs[0]!.rotation).toBe(270)
  s.tvs[0].rotation = 45
  expect(parseState(s, NOW, idGen()).tvs[0]!.rotation).toBe(0)
  delete s.tvs[0].rotation
  expect(parseState(s, NOW, idGen()).tvs[0]!.rotation).toBe(0)
})

test('where the organizer left the desktop widget is remembered; a broken or missing place means its usual corner', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  s.settings.widgetPlace = { x: 120, y: 900, anchor: 'bottom' }
  expect(parseState(s, NOW, idGen()).settings.widgetPlace).toEqual({ x: 120, y: 900, anchor: 'bottom' })
  for (const broken of [{ x: 'a', y: 1, anchor: 'top' }, { x: 1, y: 1, anchor: 'middle' }, { x: 1, y: null, anchor: 'top' }, { x: Infinity, y: 1, anchor: 'top' }, 7, 'top']) {
    s.settings.widgetPlace = broken
    expect(parseState(s, NOW, idGen()).settings.widgetPlace).toBeNull()
  }
  delete s.settings.widgetPlace
  expect(parseState(s, NOW, idGen()).settings.widgetPlace).toBeNull()
})

test('screens the user removed a TV from are remembered', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  s.settings.ignoredDisplayIds = [3, 'x', 5]
  expect(parseState(s, NOW, idGen()).settings.ignoredDisplayIds).toEqual([3, 5])
  delete s.settings.ignoredDisplayIds
  expect(parseState(s, NOW, idGen()).settings.ignoredDisplayIds).toEqual([])
})

test('empty slots between championships are closed when loading', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  s.tvs[0].layout = 4
  s.tvs[0].slots = [null, 'c1', null, null]
  const tv = parseState(s, NOW, idGen()).tvs[0]!
  expect(tv.layout).toBe(1)
  expect(tv.slots).toEqual(['c1'])
})

test('a print saved by an older version is kept, with its time; a bad name or a passed time drops it', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  delete s.championships[0].shares
  const load = (snapshot: string, snapshotUntil: number) => {
    Object.assign(s.championships[0], { snapshot, snapshotUntil })
    return parseState(s, NOW, idGen()).championships[0]!.shares
  }
  expect(load('abc.png', NOW + 60_000)).toEqual([{ kind: 'print', file: 'abc.png', until: NOW + 60_000 }])
  expect(load('../state.json', NOW + 60_000)).toEqual([])
  expect(load('abc.png', NOW - 1)).toEqual([])
})

test('the store brand: Coliseu by default; a name and logo of their own survive a restart', () => {
  let n = 0
  const id = () => `b${++n}`
  const fresh = defaultState(id)
  expect(fresh.settings.storeName).toBe('ColiseuTCG')
  expect(fresh.settings.storeLogo).toBeNull()
  const own = { ...fresh, settings: { ...fresh.settings, storeName: 'Loja do Zé', storeLogo: 'logo-ze.png' } }
  const back = parseState(JSON.parse(JSON.stringify(own)), 0, id)
  expect(back.settings).toMatchObject({ storeName: 'Loja do Zé', storeLogo: 'logo-ze.png' })
})

test('a TV runs no slideshow during tournaments unless turned on', () => {
  let n = 0
  const id = () => `s${++n}`
  const base = defaultState(id)
  const tvRaw = { id: 't1', name: 'TV', display: null, layout: 1, slots: [null], message: '', shares: [], alarmOnTv: true, released: false, rotation: 0, audioDeviceId: '' }
  expect(parseState({ ...base, tvs: [tvRaw] }, 0, id).tvs[0]!.slideshow).toBe(false)
  expect(parseState({ ...base, tvs: [{ ...tvRaw, slideshow: true }] }, 0, id).tvs[0]!.slideshow).toBe(true)
})

test('saved "Standart" becomes "Standard" everywhere (championships, calendar, history, own formats)', () => {
  let n = 0
  const id = () => `m${++n}`
  const base = defaultState(id)
  const magic = base.presets.find((p) => p.name === 'MAGIC')!
  const raw = JSON.parse(
    JSON.stringify({
      ...base,
      championships: [{ ...base.championships[0], ...{} }].filter(Boolean),
      schedule: [{ id: 'e1', presetId: magic.id, name: 'Standart', date: '2026-12-04', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: true, until: null }],
      history: [{ id: 'h1', name: 'Standart', game: 'magic', rounds: 4, startedAt: 0, endedAt: 1, durationMs: 1 }],
      customFormats: { outros: ['Standart', 'Liga da casa'] }
    })
  )
  const s = parseState(raw, 0, id)
  expect(s.schedule[0]!.name).toBe('Standard')
  expect(s.history[0]!.name).toBe('Standard')
  expect(s.customFormats.outros).toEqual(['Standard', 'Liga da casa'])
})

test('a saved championship named "Standart" is renamed "Standard"', () => {
  let n = 0
  const id = () => `c${++n}`
  const base = defaultState(id)
  const created = applyCommand(base, { type: 'championship/create', input: { ...championshipInputFromPreset(base.presets[0]!), name: 'Standart' } }, 0, id)
  expect(parseState(JSON.parse(JSON.stringify(created)), 0, id).championships[0]!.name).toBe('Standard')
})

test("a TV shows today's and the next days' tournaments unless turned off (older data: on)", () => {
  const base = defaultState(idGen())
  const tvRaw = { id: 'tv1', name: 'TV', display: null, layout: 1, slots: [null], message: '', shares: [], alarmOnTv: true, audioDeviceId: '', released: false, rotation: 0 }
  const id = idGen()
  expect(parseState({ ...base, tvs: [tvRaw] }, 0, id).tvs[0]).toMatchObject({ showToday: true, showUpcoming: true, showFeatured: true })
  expect(parseState({ ...base, tvs: [{ ...tvRaw, showToday: false, showUpcoming: false }] }, 0, id).tvs[0]).toMatchObject({ showToday: false, showUpcoming: false })
})

test('the games take their new colours once, only where the store kept the old ones', () => {
  const base = defaultState(idGen())
  const old = {
    ...base,
    settings: { ...base.settings, presetRulesVersion: 2 },
    presets: base.presets.map((p) => (p.name === 'MAGIC' ? { ...p, color: '#d97706' } : p.name === 'POKEMON' ? { ...p, color: '#123456' } : p.name === 'YU-GI-OH!' ? { ...p, color: '#CA8A04' } : p))
  }
  const color = (s: ReturnType<typeof parseState>, name: string) => s.presets.find((p) => p.name === name)!.color
  const s = parseState(JSON.parse(JSON.stringify(old)), 0, idGen())
  expect([color(s, 'MAGIC'), color(s, 'YU-GI-OH!'), color(s, 'POKEMON')]).toEqual(['#ffffff', '#572e00', '#123456'])
  // Painted back by the store: it stays.
  const back = { ...s, presets: s.presets.map((p) => (p.name === 'MAGIC' ? { ...p, color: '#d97706' } : p)) }
  expect(color(parseState(JSON.parse(JSON.stringify(back)), 0, idGen()), 'MAGIC')).toBe('#d97706')
})

test('Riftbound rounds move to 60 minutes once, only where the store kept the old 55', () => {
  const base = defaultState(idGen())
  const old = (minutes: number) => ({
    ...base,
    settings: { ...base.settings, presetRulesVersion: 1 },
    presets: base.presets.map((p) => (p.name === 'RIFTBOUND' ? { ...p, durationMs: minutes * 60000 } : p))
  })
  const riftbound = (s: ReturnType<typeof parseState>) => s.presets.find((p) => p.name === 'RIFTBOUND')!.durationMs / 60000
  expect(riftbound(parseState(JSON.parse(JSON.stringify(old(55))), 0, idGen()))).toBe(60)
  expect(riftbound(parseState(JSON.parse(JSON.stringify(old(45))), 0, idGen()))).toBe(45) // the store's own choice stays
})

test('data saved before players were asked reads as not told (null), and a saved count is kept', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  for (const c of s.championships) delete c.players
  s.history = [{ id: 'h1', name: 'Standard', game: null, rounds: 4, startedAt: 1, endedAt: 2, durationMs: 1 }]
  const parsed = parseState(s, NOW, idGen())
  expect(parsed.championships.every((c) => c.players === null)).toBe(true)
  expect(parsed.history[0]!.players).toBeNull()
  s.championships[0].players = 14
  s.history[0].players = 14
  const kept = parseState(s, NOW, idGen())
  expect(kept.championships[0]!.players).toBe(14)
  expect(kept.history[0]!.players).toBe(14)
})

test('data saved before tables were asked reads as not told, and saved tables are kept', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  for (const c of s.championships) {
    delete c.firstTable
    delete c.tablesUntil
  }
  delete s.settings.storeCapacity
  const parsed = parseState(s, NOW, idGen())
  expect(parsed.championships.every((c) => c.firstTable === null && c.tablesUntil === null)).toBe(true)
  expect(parsed.settings.storeCapacity).toBe(108)
  s.championships[0].firstTable = 9
  s.championships[0].tablesUntil = NOW + 1000
  s.settings.storeCapacity = 80
  const kept = parseState(s, NOW, idGen())
  expect(kept.championships[0]).toMatchObject({ firstTable: 9, tablesUntil: NOW + 1000 })
  expect(kept.settings.storeCapacity).toBe(80)
  s.championships[0].firstTable = -1
  s.settings.storeCapacity = 'muitos'
  const broken = parseState(s, NOW, idGen())
  expect(broken.championships[0]!.firstTable).toBeNull()
  expect(broken.settings.storeCapacity).toBe(108)
})

test('models and championships saved before prizes existed get their game prize settings', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  for (const p of s.presets) delete p.prize
  for (const c of s.championships) delete c.prize
  const parsed = parseState(s, NOW, idGen())
  expect(parsed.presets.find((p) => p.name === 'RIFTBOUND')!.prize).toMatchObject({ entry: 35, passOn: 7, storePercent: 20 })
  expect(parsed.presets.find((p) => p.name === 'LORCANA')!.prize.entry).toBe(0)
  expect(parsed.championships[0]!.prize.entry).toBe(20) // the sample championship is a MAGIC one
  s.presets[0].prize = { unit: 'boosters', entry: 0.5, passOn: 0, storePercent: 0, fixedPot: null }
  expect(parseState(s, NOW, idGen()).presets[0]!.prize).toMatchObject({ unit: 'boosters', entry: 0.5 })
})

describe('Modo leve (liteMode)', () => {
  const saved = (settings: Record<string, unknown> | undefined) => {
    const s = JSON.parse(JSON.stringify(sampleState())) as Record<string, unknown>
    if (settings === undefined) delete s.settings
    else {
      const current = { ...(s.settings as Record<string, unknown>), ...settings }
      delete current.liteMode
      s.settings = 'liteMode' in settings ? { ...current, liteMode: settings.liteMode } : current
    }
    return s
  }

  test('liteMode follows the computer when the saved data has none', () => {
    expect(parseState(saved({}), NOW, idGen(), { lowMemory: true }).settings.liteMode).toBe(true)
    expect(parseState(saved({}), NOW, idGen()).settings.liteMode).toBe(false)
  })

  test('a saved liteMode wins over the computer', () => {
    expect(parseState(saved({ liteMode: false }), NOW, idGen(), { lowMemory: true }).settings.liteMode).toBe(false)
    expect(parseState(saved({ liteMode: true }), NOW, idGen()).settings.liteMode).toBe(true)
  })

  test('a state with no settings at all also follows the computer', () => {
    expect(parseState(saved(undefined), NOW, idGen(), { lowMemory: true }).settings.liteMode).toBe(true)
  })

  test('a brand new install follows the computer too', () => {
    expect(parseState(null, NOW, idGen(), { lowMemory: true }).settings.liteMode).toBe(true)
  })
})

test('a screen keeps its prints after a restart, but not its live windows', () => {
  const shares = [{ kind: 'live', source: 'w1', name: 'W' }, { kind: 'print', file: 'p.png', until: null }]
  const bad = [{ kind: 'print', file: '../x.png', until: null }]
  const saved = { ...defaultState(() => 'p'), tvs: [{ id: 'a', name: 'TV', slots: [], layout: 1, shares }, { id: 'b', name: 'TV 2', slots: [], layout: 1, shares: bad }] }
  const tvs = parseState(JSON.parse(JSON.stringify(saved)), 0, () => 'n').tvs
  expect(tvs.map((t) => t.shares)).toEqual([[{ kind: 'print', file: 'p.png', until: null }], []])
})

test('the prizes stay on a championship after a restart; a screen has none', () => {
  const s = JSON.parse(JSON.stringify(sampleState()))
  s.championships[0].shares = [{ kind: 'prize' }]
  s.tvs = [{ id: 'a', name: 'TV', slots: [], layout: 1, shares: [{ kind: 'prize' }] }]
  const loaded = parseState(s, NOW, idGen())
  expect(loaded.championships[0]!.shares).toEqual([{ kind: 'prize' }])
  expect(loaded.tvs[0]!.shares).toEqual([])
})

test('saved before the places could be chosen: tournaments under way keep the old table, the rest follow the new rule', () => {
  const saved = JSON.parse(JSON.stringify(defaultState(() => 'x')))
  const { id: presetId, ...model } = saved.presets[0]
  const { places: _places, ...prize } = model.prize
  const timer = { configuredDurationMs: 60_000, remainingMs: 60_000, endAt: null, status: 'ready', acknowledged: false, overtimeEnabled: false, overtimeDurationMs: 0 }
  const c = (id: string, extra: object) => ({ ...model, prize, id, presetId, round: 1, timer, ...extra })
  saved.presets = [{ ...saved.presets[0], prize }]
  saved.championships = [c('new', {}), c('going', { startedAt: 5 }), c('chosen', { startedAt: 5, prize: { ...prize, places: 'third' } })]
  const state = parseState(saved, 10, () => 'y')
  expect(state.presets[0]!.prize.places).toBe('third')
  expect(state.championships.map((x) => x.prize.places)).toEqual(['third', 'table', 'third'])
})
