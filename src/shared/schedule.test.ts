import { describe, expect, test } from 'vitest'
import { championshipInputFromPreset, startLockedUntil } from './commands'
import { applyClosing as applyCommand } from './test-start'
import type { AppState, ScheduledEvent } from './model'
import { defaultState, parseState } from './persistence'
import { localDate } from './local-time'
import { boardEntries, checkinLink, checkinLinkFor, countdownLabel, openCheckins, priceLabel, pruneSchedule, todayBoard, type EventInput } from './schedule'

let n = 0
const newId = () => `id${++n}`
const MIN = 60_000
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime() // November 2026

function withEvent(input: Partial<EventInput> = {}): AppState {
  const base = defaultState(newId)
  const magic = base.presets.find((p) => p.name === 'MAGIC')!
  const event: EventInput = {
    presetId: magic.id,
    name: 'Commander',
    date: '2026-11-27',
    startTime: '19:00',
    checkinMinutes: 30,
    note: 'Inscrição R$ 30',
    priceCents: null,
    weekly: false,
    until: null,
    ...input
  }
  return applyCommand(base, { type: 'schedule/add', event }, 0, newId)
}
const only = (s: AppState): ScheduledEvent => s.schedule[0]!

describe('the calendar', () => {
  test('events are added, edited, removed, and survive a restart', () => {
    let s = withEvent()
    expect(only(s)).toMatchObject({ name: 'Commander', date: '2026-11-27', startTime: '19:00' })
    s = applyCommand(s, { type: 'schedule/update', id: only(s).id, patch: { startTime: '19:30' } }, 0, newId)
    expect(only(s).startTime).toBe('19:30')
    expect(parseState(JSON.parse(JSON.stringify(s)), 0, newId).schedule).toEqual(s.schedule)
    s = applyCommand(s, { type: 'schedule/remove', id: only(s).id }, 0, newId)
    expect(s.schedule).toEqual([])
  })

  test('invalid dates or times are refused', () => {
    expect(withEvent({ date: '27/11' }).schedule).toEqual([])
    expect(withEvent({ startTime: '25:00' }).schedule).toEqual([])
  })
})

describe('what the board shows', () => {
  test('before check-in, during check-in, then running once the tournament starts', () => {
    let s = withEvent()
    expect(boardEntries(s, at(27, 16, 45)).map((e) => e.status)).toEqual(['scheduled'])
    expect(boardEntries(s, at(27, 16, 45))[0]!.checkinAt).toBe(at(27, 18, 30))
    s = openCheckins(s, at(27, 18, 30), newId)
    expect(boardEntries(s, at(27, 18, 31)).map((e) => e.status)).toEqual(['checkin'])
    const c = s.championships[0]!
    s = applyCommand(s, { type: 'timer/toggle', id: c.id }, at(27, 19, 5), newId)
    expect(boardEntries(s, at(27, 19, 6)).map((e) => e.status)).toEqual(['running'])
    s = applyCommand(s, { type: 'championship/end', id: c.id }, at(27, 23), newId)
    expect(boardEntries(s, at(27, 23, 1))).toEqual([])
  })

  test('a weekly event shows each week, up to 30 days ahead and until its last date', () => {
    const s = withEvent({ weekly: true, until: '2026-12-11' })
    const dates = boardEntries(s, at(20, 12)).map((e) => new Date(e.startAt).getDate())
    expect(dates).toEqual([20, 27, 4, 11].slice(1)) // the 20th is before the first date (27th)
  })

  test('a featured tournament is on the board however far ahead it is', () => {
    const far = withEvent({ date: '2027-06-19', featured: true })
    expect(boardEntries(far, at(27, 12)).map((e) => e.status)).toEqual(['scheduled'])
    expect(boardEntries(withEvent({ date: '2027-06-19' }), at(27, 12))).toEqual([])
  })

  test('only the next 30 days', () => {
    const s = withEvent({ date: '2026-11-27', weekly: true, until: null })
    const entries = boardEntries(s, at(27, 12))
    expect(entries).toHaveLength(5) // 27/11, 4, 11, 18, 25/12
  })

  test('removing the championship cancels that day: off the board and not made again; next week still comes', () => {
    let s = openCheckins(withEvent({ weekly: true }), at(27, 18, 40), newId)
    s = applyCommand(s, { type: 'championship/remove', id: s.championships[0]!.id }, at(27, 18, 41), newId)
    expect(boardEntries(s, at(27, 18, 42)).filter((e) => e.startAt === at(27, 19))).toEqual([])
    expect(openCheckins(s, at(27, 18, 43), newId).championships).toEqual([])
    // A week later the weekly tournament is on again.
    s = openCheckins(s, new Date(2026, 11, 4, 18, 30).getTime(), newId)
    expect(s.championships.map((c) => c.name)).toEqual(['Commander'])
  })

  test('a cancelled day stays cancelled when other details change', () => {
    let s = openCheckins(withEvent(), at(27, 18, 40), newId)
    s = applyCommand(s, { type: 'championship/remove', id: s.championships[0]!.id }, at(27, 18, 41), newId)
    s = applyCommand(s, { type: 'schedule/update', id: only(s).id, patch: { note: 'Mudou' } }, at(27, 18, 42), newId)
    expect(openCheckins(s, at(27, 18, 43), newId).championships).toEqual([])
  })

  test('a championship gone without being removed (older data) is made again during check-in', () => {
    let s = openCheckins(withEvent(), at(27, 18, 40), newId)
    s = { ...s, championships: [] }
    s = openCheckins(s, at(27, 18, 43), newId)
    expect(s.championships.map((c) => c.name)).toEqual(['Commander'])
  })

  test('rescheduled later the same day after its championship ended: the new check-in makes a new one', () => {
    let s = openCheckins(withEvent(), at(27, 18, 30), newId)
    const first = s.championships[0]!.id
    s = applyCommand(s, { type: 'timer/toggle', id: first }, at(27, 19), newId)
    s = applyCommand(s, { type: 'championship/end', id: first }, at(27, 19, 10), newId)
    s = applyCommand(s, { type: 'schedule/update', id: only(s).id, patch: { startTime: '21:00' } }, at(27, 19, 15), newId)
    expect(openCheckins(s, at(27, 20, 20), newId).championships).toHaveLength(1) // check-in not open yet
    s = openCheckins(s, at(27, 20, 30), newId)
    expect(s.championships.map((c) => c.ended)).toEqual([true, false])
  })

  test('only the time changed while its championship waits to start: the same one is kept', () => {
    let s = openCheckins(withEvent(), at(27, 18, 30), newId)
    s = applyCommand(s, { type: 'schedule/update', id: only(s).id, patch: { startTime: '19:30' } }, at(27, 18, 40), newId)
    s = openCheckins(s, at(27, 19, 0), newId)
    expect(s.championships).toHaveLength(1)
  })

  test('rescheduling a cancelled day brings it back: check-in makes a new one', () => {
    let s = openCheckins(withEvent(), at(27, 18, 40), newId)
    s = applyCommand(s, { type: 'championship/remove', id: s.championships[0]!.id }, at(27, 18, 41), newId)
    s = applyCommand(s, { type: 'schedule/update', id: only(s).id, patch: { startTime: '19:15' } }, at(27, 18, 42), newId)
    expect(s.scheduleLinks).toEqual({})
    expect(openCheckins(s, at(27, 18, 50), newId).championships.map((c) => c.name)).toEqual(['Commander'])
  })

  test('editing keeps the link of a championship that still exists', () => {
    let s = openCheckins(withEvent(), at(27, 18, 40), newId)
    s = applyCommand(s, { type: 'schedule/update', id: only(s).id, patch: { note: 'Mudou' } }, at(27, 18, 42), newId)
    expect(Object.values(s.scheduleLinks)).toEqual([s.championships[0]!.id])
  })

  test('deleting an event forgets its links', () => {
    let s = openCheckins(withEvent(), at(27, 18, 40), newId)
    s = applyCommand(s, { type: 'schedule/remove', id: only(s).id }, at(27, 18, 42), newId)
    expect(s.scheduleLinks).toEqual({})
  })
})

describe('check-in opens by itself', () => {
  test('the championship appears in the list, configured from the preset, once', () => {
    let s = withEvent()
    expect(openCheckins(s, at(27, 18, 29), newId)).toBe(s)
    s = openCheckins(s, at(27, 18, 30), newId)
    expect(s.championships).toHaveLength(1)
    expect(s.championships[0]).toMatchObject({ name: 'Commander', image: 'logo:magic', round: 1 })
    expect(openCheckins(s, at(27, 18, 35), newId)).toBe(s)
  })

  test('an event long past does not create a championship when the program opens later', () => {
    const s = withEvent()
    expect(openCheckins(s, at(28, 12), newId).championships).toEqual([])
  })
})

test('countdowns read like an airport board', () => {
  expect(countdownLabel(45 * MIN)).toBe('45MIN')
  expect(countdownLabel(2 * 60 * MIN + 15 * MIN)).toBe('2H 15MIN')
  expect(countdownLabel(3 * 24 * 60 * MIN + 5 * 60 * MIN)).toBe('3 DIAS')
  expect(countdownLabel(26 * 60 * MIN)).toBe('1 DIA')
})

describe('events that are over leave the calendar', () => {
  test('a one-off event is deleted once it is over; a running one stays until it ends', () => {
    let s = openCheckins(withEvent(), at(27, 18, 30), newId)
    const c = s.championships[0]!
    s = applyCommand(s, { type: 'timer/toggle', id: c.id }, at(27, 19), newId)
    expect(pruneSchedule(s, at(27, 23, 59)).schedule).toHaveLength(1) // still running
    s = applyCommand(s, { type: 'championship/end', id: c.id }, at(28, 0, 10), newId)
    const pruned = pruneSchedule(s, at(28, 0, 11))
    expect(pruned.schedule).toEqual([])
    expect(pruned.scheduleLinks).toEqual({})
    expect(pruned.championships).toHaveLength(1) // its championship stays in the list
  })

  test('future and weekly events stay; a weekly one goes after its last date', () => {
    const future = withEvent({ date: '2026-12-20' })
    expect(pruneSchedule(future, at(27, 12))).toBe(future)
    const weekly = withEvent({ weekly: true, until: '2026-12-04' })
    expect(pruneSchedule(weekly, at(28, 12)).schedule).toHaveLength(1)
    expect(pruneSchedule(weekly, new Date(2026, 11, 5, 12).getTime()).schedule).toEqual([])
  })
})

test('the entry fee is its own field, in cents (empty or 0 = free)', () => {
  expect(only(withEvent({ priceCents: 3000 })).priceCents).toBe(3000)
  expect(only(withEvent({ priceCents: 0 })).priceCents).toBe(0)
  expect(only(withEvent({ priceCents: -5 })).priceCents).toBeNull()
  expect(only(withEvent({ priceCents: 12.7 })).priceCents).toBe(13)
  const s = withEvent({ priceCents: 2500 })
  expect(parseState(JSON.parse(JSON.stringify(s)), 0, newId).schedule[0]!.priceCents).toBe(2500)
})

test('entry fees read like money', () => {
  expect(priceLabel(3000)).toBe('INSCRIÇÃO R$ 30,00')
  expect(priceLabel(1550)).toBe('INSCRIÇÃO R$ 15,50')
  expect(priceLabel(0)).toBe('ENTRADA GRATUITA')
  expect(priceLabel(null)).toBe('ENTRADA GRATUITA') // left empty: free
})

describe('no start while check-in is open', () => {
  test('a calendar championship cannot start before the start time; then it can', () => {
    let s = openCheckins(withEvent(), at(27, 18, 30), newId)
    const id = s.championships[0]!.id
    expect(startLockedUntil(s, id, at(27, 18, 45))).toBe(at(27, 19))
    s = applyCommand(s, { type: 'timer/toggle', id }, at(27, 18, 45), newId)
    expect(s.championships[0]!.timer.status).toBe('ready')
    expect(startLockedUntil(s, id, at(27, 19))).toBeNull()
    s = applyCommand(s, { type: 'timer/toggle', id }, at(27, 19), newId)
    expect(s.championships[0]!.timer.status).toBe('running')
  })

  test('championships made by hand are never locked', () => {
    let s = withEvent()
    s = applyCommand(s, { type: 'championship/create', input: { ...championshipInputFromPreset(s.presets[0]!), name: 'Avulso' } }, at(27, 18, 40), newId)
    expect(startLockedUntil(s, s.championships[0]!.id, at(27, 18, 41))).toBeNull()
  })
})

describe('featured tournaments', () => {
  test('a one-off tournament can be featured, and stays so after a restart', () => {
    const s = withEvent({ featured: true })
    expect(only(s).featured).toBe(true)
    expect(parseState(JSON.parse(JSON.stringify(s)), 0, newId).schedule[0]!.featured).toBe(true)
  })

  test('a weekly one never is', () => {
    expect(only(withEvent({ weekly: true, featured: true })).featured).toBe(false)
    let s = withEvent({ featured: true })
    s = applyCommand(s, { type: 'schedule/update', id: only(s).id, patch: { weekly: true } }, 0, newId)
    expect(only(s).featured).toBe(false)
  })

  test('not featured unless chosen', () => {
    expect(only(withEvent()).featured).toBe(false)
  })
})

test('removing a championship that was already started also cancels the day: nothing comes back', () => {
  let s = openCheckins(withEvent(), at(27, 18, 30), newId)
  const id = s.championships[0]!.id
  s = applyCommand(s, { type: 'timer/toggle', id }, at(27, 19, 2), newId)
  expect(s.championships[0]!.startedAt).not.toBeNull()
  s = applyCommand(s, { type: 'championship/remove', id }, at(27, 19, 40), newId)
  for (const t of [at(27, 19, 41), at(27, 20, 30), at(27, 22)]) {
    s = openCheckins(s, t, newId)
    expect(s.championships).toEqual([])
    expect(boardEntries(s, t)).toEqual([])
  }
})

describe('check-in link (QR code)', () => {
  test('an event keeps its check-in link; a missing https:// is added', () => {
    expect(only(withEvent({ checkinUrl: 'https://coliseu.gg/checkin' })).checkinUrl).toBe('https://coliseu.gg/checkin')
    expect(only(withEvent({ checkinUrl: 'forms.gle/abc' })).checkinUrl).toBe('https://forms.gle/abc')
    expect(only(withEvent({ checkinUrl: '  ' })).checkinUrl).toBe('')
  })

  test('the link shows while check-in is open: from the event, else from the store', () => {
    let s = withEvent({ checkinUrl: 'https://evento.link' })
    expect(checkinLink(s, boardEntries(s, at(27, 18, 31))[0]!)).toBe('https://evento.link')
    s = withEvent()
    expect(checkinLink(s, boardEntries(s, at(27, 18, 31))[0]!)).toBeNull()
    s = { ...s, settings: { ...s.settings, checkinUrl: 'https://loja.link' } }
    expect(checkinLink(s, boardEntries(s, at(27, 18, 31))[0]!)).toBe('https://loja.link')
    expect(checkinLink(s, boardEntries(s, at(27, 16))[0]!)).toBeNull() // not open yet
  })

  test('the championship of an event in check-in has the link until it starts', () => {
    let s = openCheckins(withEvent({ checkinUrl: 'https://evento.link' }), at(27, 18, 30), newId)
    const id = s.championships[0]!.id
    expect(checkinLinkFor(s, id, at(27, 18, 40))).toBe('https://evento.link')
    s = applyCommand(s, { type: 'timer/toggle', id }, at(27, 19, 1), newId)
    expect(checkinLinkFor(s, id, at(27, 19, 2))).toBeNull()
  })
})

describe('a check-in link per championship (each week its own)', () => {
  test('the championship keeps its own link, made openable, and it survives a restart', () => {
    let s = openCheckins(withEvent(), at(27, 18, 30), newId)
    const id = s.championships[0]!.id
    s = applyCommand(s, { type: 'championship/setCheckinUrl', id, url: 'forms.gle/semana-27' }, at(27, 18, 31), newId)
    expect(s.championships[0]!.checkinUrl).toBe('https://forms.gle/semana-27')
    expect(parseState(JSON.parse(JSON.stringify(s)), at(27, 18, 32), newId).championships[0]!.checkinUrl).toBe('https://forms.gle/semana-27')
  })

  test("the championship's link comes first, then the event's, then the store's", () => {
    let s = openCheckins(withEvent({ checkinUrl: 'https://evento.link' }), at(27, 18, 30), newId)
    s = { ...s, settings: { ...s.settings, checkinUrl: 'https://loja.link' } }
    const id = s.championships[0]!.id
    expect(checkinLinkFor(s, id, at(27, 18, 40))).toBe('https://evento.link')
    s = applyCommand(s, { type: 'championship/setCheckinUrl', id, url: 'https://desta.semana' }, at(27, 18, 41), newId)
    expect(checkinLinkFor(s, id, at(27, 18, 42))).toBe('https://desta.semana')
    s = applyCommand(s, { type: 'championship/setCheckinUrl', id, url: '' }, at(27, 18, 43), newId)
    expect(checkinLinkFor(s, id, at(27, 18, 44))).toBe('https://evento.link')
  })
})

test('a weekly event keeps no check-in link: each week goes on its championship', () => {
  expect(only(withEvent({ weekly: true, checkinUrl: 'https://velho.link' })).checkinUrl).toBe('')
})

describe('championships made by hand on the board', () => {
  const byHand = (s: AppState, name = 'Avulso') =>
    applyCommand(s, { type: 'championship/create', input: { ...championshipInputFromPreset(s.presets[0]!), name } }, at(27, 18), newId)

  test('until started it is in check-in, then running; ended it leaves', () => {
    let s = byHand(withEvent({ date: '2026-12-20' }))
    const id = s.championships[0]!.id
    const hand = (t: number) => todayBoard(s, t).filter((e) => e.manual)
    expect(hand(at(27, 18, 5)).map((e) => [e.event.name, e.status])).toEqual([['Avulso', 'checkin']])
    s = applyCommand(s, { type: 'timer/toggle', id }, at(27, 18, 10), newId)
    expect(hand(at(27, 18, 11)).map((e) => e.status)).toEqual(['running'])
    s = applyCommand(s, { type: 'championship/end', id }, at(27, 20), newId)
    expect(hand(at(27, 20, 1))).toEqual([])
  })

  test('a calendar championship is not listed twice', () => {
    const s = openCheckins(withEvent(), at(27, 18, 30), newId)
    expect(todayBoard(s, at(27, 18, 31)).map((e) => e.manual ?? false)).toEqual([false])
  })

  test('its QR code: its own link, else the store default', () => {
    let s = byHand(withEvent({ date: '2026-12-20' }))
    const id = s.championships[0]!.id
    expect(checkinLinkFor(s, id, at(27, 18, 5))).toBeNull()
    s = { ...s, settings: { ...s.settings, checkinUrl: 'https://loja.link' } }
    expect(checkinLinkFor(s, id, at(27, 18, 5))).toBe('https://loja.link')
    s = applyCommand(s, { type: 'championship/setCheckinUrl', id, url: 'https://avulso.link' }, at(27, 18, 6), newId)
    expect(checkinLinkFor(s, id, at(27, 18, 7))).toBe('https://avulso.link')
  })
})

describe('repeating every other week and every month', () => {
  const days = (s: AppState, now: number) => boardEntries(s, now).map((e) => localDate(e.startAt))

  test('biweekly: week yes, week no, from the first date', () => {
    const s = withEvent({ weekly: true, repeat: 'biweekly', date: '2026-11-27' })
    expect(days(s, at(27, 12))).toEqual(['2026-11-27', '2026-12-11', '2026-12-25'])
  })

  test('biweekly keeps its rhythm after a long time', () => {
    const s = withEvent({ weekly: true, repeat: 'biweekly', date: '2026-01-02' })
    // 2 Jan + 14 days × n: 2026-11-27 is 329 days later (not a multiple of 14), 2026-12-04 is 336 (= 24 × 14).
    expect(days(s, at(27, 12))).toEqual(['2026-12-04', '2026-12-18'])
  })

  test('monthly: the 1st Saturday of every month', () => {
    const s = withEvent({ weekly: true, repeat: 'monthly', date: '2026-11-07' }) // 1st Saturday of November
    expect(days(s, new Date(2026, 10, 8, 12).getTime())).toEqual(['2026-12-05']) // the 1st Saturday of December
    expect(days(s, new Date(2026, 11, 6, 12).getTime())).toEqual(['2027-01-02']) // and then the 1st Saturday of January
  })

  test('monthly: the 3rd Friday, and the 5th one stands for the last', () => {
    const third = withEvent({ weekly: true, repeat: 'monthly', date: '2026-11-20' }) // 3rd Friday
    expect(days(third, new Date(2026, 10, 21, 12).getTime())).toEqual(['2026-12-18'])
    const fifth = withEvent({ weekly: true, repeat: 'monthly', date: '2026-10-30' }) // 5th Friday of October
    expect(days(fifth, new Date(2026, 10, 1, 12).getTime())).toEqual(['2026-11-27']) // last Friday of November
  })

  test('monthly stops after its last date', () => {
    const s = withEvent({ weekly: true, repeat: 'monthly', date: '2026-11-07', until: '2026-11-30' })
    expect(days(s, new Date(2026, 10, 8, 12).getTime())).toEqual([])
  })
})
