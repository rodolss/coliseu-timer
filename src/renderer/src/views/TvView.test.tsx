import { cleanup, act, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { formatTime } from '@shared/format'
import { startTimer, tickTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState, makeTv } from '../test-utils'
import { TvScreen, TvView } from './TvView'

const print = (file: string) => ({ kind: 'print' as const, file, until: null })

const NOW = new Date(2026, 10, 28, 14, 7).getTime()

describe('TvScreen', () => {
  test('shows the championship in its slot', () => {
    const magic = makeChampionship({ name: 'MAGIC', round: 1, totalRounds: 4 })
    const tv = makeTv({ layout: 1, slots: [magic.id] })
    render(<TvScreen tv={tv} championships={[magic]} now={NOW} />)
    expect(screen.getByText('MAGIC')).toBeInTheDocument()
    expect(screen.getByText('RODADA 1 DE 4')).toBeInTheDocument()
  })

  test('the TV shows only the slots with a championship, sized for how many there are', () => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const poke = makeChampionship({ name: 'POKEMON' })
    const tv = makeTv({ layout: 4, slots: [null, magic.id, null, poke.id] })
    const { container } = render(<TvScreen tv={tv} championships={[magic, poke]} now={NOW} />)
    expect(screen.getAllByTestId('tv-slot')).toHaveLength(2)
    expect(screen.queryByTestId('tv-slot-empty')).not.toBeInTheDocument()
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['MAGIC', 'POKEMON'])
    const main = container.querySelector('main.tv') as HTMLElement
    expect(main.style.getPropertyValue('--cols')).toBe('2')
    expect(main.style.getPropertyValue('--rows')).toBe('1')
  })

  test('three championships on a 4-slot TV use the three-slot arrangement', () => {
    const cs = [makeChampionship(), makeChampionship(), makeChampionship()]
    const tv = makeTv({ layout: 4, slots: [cs[0]!.id, cs[1]!.id, cs[2]!.id, null] })
    const { container } = render(<TvScreen tv={tv} championships={cs} now={NOW} />)
    expect(screen.getAllByTestId('tv-slot')).toHaveLength(3)
    expect((container.querySelector('main.tv') as HTMLElement).style.getPropertyValue('--cols')).toBe('3')
  })

  test('idle screen with logo and clock when no slot is filled', () => {
    const tv = makeTv({ layout: 2, slots: [null, null], message: 'Inscrições abertas' })
    render(<TvScreen tv={tv} championships={[]} now={NOW} />)
    expect(screen.getByTestId('tv-idle')).toBeInTheDocument()
    expect(screen.getByAltText('ColiseuTCG')).toBeInTheDocument()
    expect(screen.getByText('14:07')).toBeInTheDocument()
    expect(screen.getByText('Inscrições abertas')).toBeInTheDocument()
  })

  test('a finished, unconfirmed championship flashes with its end message', () => {
    const base = makeChampionship({ overtimeDurationMs: 0, endMessage: 'TEMPO! 3 turnos extras' })
    const timer = tickTimer(startTimer({ ...base.timer, overtimeDurationMs: 0 }, NOW - 5_000_000), NOW)
    const done = { ...base, timer }
    const tv = makeTv({ slots: [done.id] })
    render(<TvScreen tv={tv} championships={[done]} now={NOW} />)
    expect(screen.getByText('TEMPO! 3 turnos extras')).toBeInTheDocument()
    expect(screen.getByTestId('tv-slot')).toHaveClass('tv-slot--alert')
  })

  test('the end message also shows during overtime', () => {
    const base = makeChampionship({ durationMs: 1000 })
    const running = { ...base, timer: startTimer(base.timer, NOW - 61_000) }
    render(<TvScreen tv={makeTv({ slots: [running.id] })} championships={[running]} now={NOW} />)
    expect(screen.getByText('TEMPO! 5 turnos extras')).toBeInTheDocument()
  })

  test('the TV message shows in the bottom bar', () => {
    const magic = makeChampionship()
    const tv = makeTv({ slots: [magic.id], message: 'Pareamentos no mural' })
    render(<TvScreen tv={tv} championships={[magic]} now={NOW} />)
    expect(screen.getByTestId('tv-bar')).toHaveTextContent('Pareamentos no mural')
  })
})

test('TvView loads the state and renders its TV', async () => {
  const magic = makeChampionship({ name: 'POKEMON' })
  const tv = makeTv({ slots: [magic.id] })
  installFakeApi(makeState({ championships: [magic], tvs: [tv] }))
  render(<TvView tvId={tv.id} />)
  expect(await screen.findByText('POKEMON')).toBeInTheDocument()
})

describe('rotation', () => {
  test.each([0, 90, 180, 270] as const)('the TV picture is drawn rotated by %i°', async (rotation) => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const tv = makeTv({ slots: [magic.id], rotation })
    installFakeApi(makeState({ championships: [magic], tvs: [tv] }))
    render(<TvView tvId={tv.id} />)
    await screen.findByText('MAGIC')
    expect(screen.getByTestId('tv-rotor')).toHaveAttribute('data-rotation', String(rotation))
  })
})

describe('print on the TV', () => {
  test('the print fills the slot and the timer becomes a strip with name, round and time', () => {
    const base = makeChampionship({ name: 'MAGIC', round: 3, totalRounds: 5, durationMs: 20 * 60_000, shares: [print('print-1.png')] })
    const c = { ...base, timer: startTimer(base.timer, NOW) }
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(screen.getByTestId('tv-slot-print')).toHaveAttribute('src', 'coliseu-media://media/print-1.png')
    expect(screen.queryByTestId('timer-face')).not.toBeInTheDocument()
    const strip = screen.getByTestId('tv-slot-strip')
    expect(strip).toHaveTextContent('MAGIC')
    expect(strip).toHaveTextContent('RODADA 3 DE 5')
    expect(strip).toHaveTextContent('20:00')
  })
})

describe('ended tournament', () => {
  test('the TV says the tournament ended and invites players to check the results', () => {
    const c = makeChampionship({ name: 'COMMANDER', image: 'logo:magic', ended: true, startedAt: 0, endedAt: (3 * 60 + 42) * 60_000 })
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(screen.getByText('TORNEIO ENCERRADO')).toBeInTheDocument()
    expect(screen.getByText('Duração: 3h 42min')).toBeInTheDocument()
    expect(screen.getByText('Confira os resultados')).toBeInTheDocument()
    expect(screen.queryByTestId('timer-face')).not.toBeInTheDocument()
  })

  test('a window shown live fills the slot like a print, and the timer becomes the strip', () => {
    const base = makeChampionship({ name: 'MAGIC', round: 3, totalRounds: 5, durationMs: 20 * 60_000, shares: [{ kind: 'live', source: 'window:1:0', name: 'Pareamento' }] })
    const c = { ...base, timer: startTimer(base.timer, NOW) }
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(screen.getByTestId('tv-slot-live')).toBeInTheDocument()
    expect(screen.queryByTestId('timer-face')).not.toBeInTheDocument()
    expect(screen.getByTestId('tv-slot-strip')).toHaveTextContent('MAGIC')
  })

  test('content shared after the end shows big, with ENCERRADO in the strip', () => {
    const c = makeChampionship({ name: 'COMMANDER', ended: true, shares: [print('resultado.png')] })
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(screen.getByTestId('tv-slot-print')).toBeInTheDocument()
    expect(screen.getByTestId('tv-slot-strip')).toHaveTextContent('ENCERRADO')
  })
})

describe('forecast on the TV', () => {
  const at = new Date(2026, 10, 28, 18, 40).getTime()
  test('a started tournament shows, quietly, when it should end', () => {
    const c = makeChampionship({ startedAt: 0 })
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} forecastAt={() => at} />)
    expect(screen.getByTestId('tv-forecast')).toHaveTextContent('Fim previsto 18:40')
  })

  test('not before it starts', () => {
    const c = makeChampionship({ startedAt: null })
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} forecastAt={() => at} />)
    expect(screen.queryByTestId('tv-forecast')).not.toBeInTheDocument()
  })
})

describe('the tables on the TV', () => {
  const told = (partial = {}) =>
    makeChampionship({ name: 'Standard', players: 16, firstTable: 9, startedAt: NOW - 60_000, tablesUntil: NOW + 4 * 60_000, ...partial })

  test('for a few minutes after they are told, the slot shows which tables the players use, beside the timer', () => {
    const c = told()
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    const tables = screen.getByTestId('tv-tables')
    expect(tables).toHaveTextContent('Mesas')
    expect(tables).toHaveTextContent('9 a 16')
    expect(tables).toHaveTextContent('16 jogadores')
    expect(screen.getByTestId('timer-face')).toBeInTheDocument()
  })

  test('a single table reads "Mesa 5"', () => {
    const c = told({ players: 2, firstTable: 5 })
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(screen.getByTestId('tv-tables')).toHaveTextContent('Mesa5')
  })

  test('gone once the time is over', () => {
    const c = told({ tablesUntil: NOW - 1 })
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(screen.queryByTestId('tv-tables')).not.toBeInTheDocument()
  })
})

describe('calendar slides on a TV without timers', () => {
  // Today 15 s, next 8 days 35 s, Coliseu 15 s: a 65 s cycle, the same on every TV.
  const CYCLE = 65_000
  const t0 = Math.floor(NOW / CYCLE) * CYCLE // the first slide of a cycle
  function calendarState() {
    const s = makeState()
    const magic = s.presets.find((p) => p.name === 'MAGIC')!
    const d = new Date(t0)
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const later = new Date(t0 + 3 * 60 * 60_000)
    const hhmm = `${String(later.getHours()).padStart(2, '0')}:${String(later.getMinutes()).padStart(2, '0')}`
    return {
      ...s,
      schedule: [
        { id: 'e1', presetId: magic.id, name: 'Commander', date: today, startTime: hhmm, checkinMinutes: 30, note: 'Premiação em booster', priceCents: 3000, weekly: true, until: null }
      ]
    }
  }
  const screenAt = (now: number) => {
    const state = calendarState()
    return render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={now} state={state} />)
  }

  test('each TV chooses its calendar screens: with both off it keeps to the logo and clock', () => {
    const state = calendarState()
    const quiet = makeTv({ slots: [null], showToday: false, showUpcoming: false })
    // Anywhere in the cycle: only the resting screen.
    for (const at of [t0, t0 + 20_000, t0 + 55_000]) {
      const { unmount } = render(<TvScreen tv={quiet} championships={[]} now={at} state={state} />)
      expect(screen.getByTestId('tv-idle')).toBeInTheDocument()
      expect(screen.queryByTestId('tv-board')).not.toBeInTheDocument()
      unmount()
    }
  })

  test('today on, next days off: today and the logo screen only', () => {
    const state = calendarState()
    const tv = makeTv({ slots: [null], showUpcoming: false })
    // Today 15 s, then the logo screen 15 s: a 30 s cycle.
    const start = Math.floor(NOW / 30_000) * 30_000
    const { unmount } = render(<TvScreen tv={tv} championships={[]} now={start + 2_000} state={state} />)
    expect(screen.getByRole('heading', { name: 'Hoje' })).toBeInTheDocument()
    unmount()
    render(<TvScreen tv={tv} championships={[]} now={start + 20_000} state={state} />)
    expect(screen.getByTestId('tv-idle')).toBeInTheDocument()
  })

  test('first today, airport style', () => {
    screenAt(t0)
    expect(screen.getByRole('heading', { name: 'Hoje' })).toBeInTheDocument()
    const row = screen.getByTestId('board-row')
    expect(row).toHaveTextContent('Commander')
    expect(screen.getByTestId('board-price')).toHaveTextContent('INSCRIÇÃO R$ 30,00')
    expect(row).toHaveTextContent('Premiação em booster')
    expect(row.textContent).toMatch(/CHECK-IN EM \d{2}:\d{2}:\d{2}/) // today: a clock with seconds
  })

  test('the note runs like a news ticker; the entry fee stays put in front of it', () => {
    screenAt(t0)
    const note = screen.getByTestId('board-note')
    expect(note).toHaveClass('ticker')
    expect(within(note).getAllByText('Premiação em booster').length).toBeGreaterThanOrEqual(2)
    expect(note).not.toContainElement(screen.getByTestId('board-price'))
  })

  test('then the next 8 days for 35 seconds, then the Coliseu screen', () => {
    const first = screenAt(t0 + 15_000)
    expect(screen.getByRole('heading', { name: 'Programação' })).toBeInTheDocument()
    expect(screen.getAllByTestId('board-row')).toHaveLength(1) // next week only; not 14 days ahead or more
    first.unmount()
    const late = screenAt(t0 + 15_000 + 34_000)
    expect(screen.getByRole('heading', { name: 'Programação' })).toBeInTheDocument()
    late.unmount()
    screenAt(t0 + 50_000)
    expect(screen.getByTestId('tv-idle')).toBeInTheDocument()
  })

  test('the next-8-days list scrolls up over the whole slide, from its start to its end', () => {
    screenAt(t0 + 15_000 + 10_000)
    const list = document.querySelector<HTMLElement>('.board__rows')!
    expect(list.style.getPropertyValue('--scroll-ms')).toBe('35000ms')
    expect(list.style.getPropertyValue('--scroll-delay')).toBe('-10000ms') // 10 s into the slide
    expect(list).toHaveClass('board__rows--scroll')
  })

  test('with no calendar the TV rests on the Coliseu screen', () => {
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={t0} state={makeState()} />)
    expect(screen.getByTestId('tv-idle')).toBeInTheDocument()
  })
})

test('the next 8 days are grouped by day, each day as a heading above its tournaments', () => {
  const s = makeState()
  const magic = s.presets.find((p) => p.name === 'MAGIC')!
  const noon = new Date(2026, 10, 28, 12, 0).getTime()
  const now = noon - (noon % 50_000) // nothing today: slides are [next 8 days 35 s, Coliseu 15 s]; this is the first
  const ev = (id: string, name: string, date: string, startTime: string) => ({ id, presetId: magic.id, name, date, startTime, checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null })
  const state = { ...s, schedule: [ev('a', 'Commander', '2026-11-29', '19:00'), ev('b', 'Modern', '2026-11-29', '15:00'), ev('c', 'Draft', '2026-12-02', '20:00')] }
  render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={now} state={state} />)
  const days = screen.getAllByTestId('board-day').map((d) => d.textContent)
  expect(days).toEqual(['AMANHÃ · DOMINGO 29/11', 'QUARTA 02/12'])
  const items = [...document.querySelectorAll('[data-testid=board-day], [data-testid=board-row]')].map((el) => el.textContent)
  expect(items[1]).toContain('15:00')
  expect(items[1]).toContain('Modern')
  expect(items[2]).toContain('Commander')
  expect(items[3]).toContain('QUARTA')
})

describe('check-in open', () => {
  const s = makeState()
  const magic = s.presets.find((p) => p.name === 'MAGIC')!
  const ev = { id: 'e', presetId: magic.id, name: 'Commander', date: '2026-11-28', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }
  const at = (h: number, m: number) => {
    const t = new Date(2026, 10, 28, h, m).getTime()
    return t - (t % 30_000) // the today slide (slides: today, Coliseu)
  }
  const state = { ...s, schedule: [ev] }

  test('shows, quietly, how long until check-in closes', () => {
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={at(18, 35)} state={state} />)
    const row = screen.getByTestId('board-row')
    expect(row).toHaveTextContent('CHECK-IN ABERTO')
    expect(screen.getByTestId('board-substatus')).toHaveTextContent('ENCERRA EM 25:00')
  })

  test('past the start, while the tournament has not begun', () => {
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={at(19, 5)} state={state} />)
    expect(screen.getByTestId('board-substatus')).toHaveTextContent('INÍCIO EM INSTANTES')
  })

  test('nothing extra before check-in', () => {
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={at(16, 0)} state={state} />)
    expect(screen.queryByTestId('board-substatus')).not.toBeInTheDocument()
  })
})

test('check-in countdown: a clock with seconds today, days on another day', () => {
  const s = makeState()
  const magic = s.presets.find((p) => p.name === 'MAGIC')!
  const base = { presetId: magic.id, checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }
  // One tournament today at 14:00 (check-in 13:30), another in 3 days.
  const at = new Date(2026, 11, 1, 12, 0, 0).getTime()
  const state = {
    ...s,
    schedule: [
      { ...base, id: 'a', name: 'Commander', date: '2026-12-01', startTime: '14:00' },
      { ...base, id: 'b', name: 'Draft', date: '2026-12-04', startTime: '19:00' }
    ]
  }
  // Slides: today 15 s, next 8 days 35 s, Coliseu 15 s. The first cycle after 12:00.
  const cycle = Math.floor(at / 65_000) * 65_000 + 65_000
  const { unmount } = render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={cycle} state={state} />)
  const left = new Date(2026, 11, 1, 13, 30).getTime() - cycle
  expect(screen.getByTestId('board-row')).toHaveTextContent(`CHECK-IN EM ${formatTime(left)}`)
  unmount()
  render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={cycle + 15_000} state={state} />)
  expect(screen.getByTestId('board-row')).toHaveTextContent('CHECK-IN EM 3 DIAS')
})

test('once the tournament is running, the board says registrations are closed instead of the fee', () => {
  const s = makeState()
  const magic = s.presets.find((p) => p.name === 'MAGIC')!
  const c = makeChampionship({ id: 'c1', name: 'Commander', startedAt: new Date(2026, 10, 28, 19, 5).getTime() })
  const state = {
    ...s,
    championships: [c],
    schedule: [{ id: 'e', presetId: magic.id, name: 'Commander', date: '2026-11-28', startTime: '19:00', checkinMinutes: 30, note: 'Boa sorte', priceCents: 3000, weekly: false, until: null }],
    scheduleLinks: { 'e@2026-11-28': 'c1' }
  }
  const t = new Date(2026, 10, 28, 19, 30).getTime()
  render(<TvScreen tv={makeTv({ slots: [null] })} championships={[c]} now={t - (t % 30_000)} state={state} />)
  const row = screen.getByTestId('board-row')
  expect(row).toHaveTextContent('EM ANDAMENTO')
  expect(screen.getByTestId('board-price')).toHaveTextContent('INSCRIÇÕES ENCERRADAS')
  expect(row).not.toHaveTextContent('R$ 30,00')
})

test('the next 8 days are whole days: an evening tournament on the 8th day is shown', () => {
  const s = makeState()
  const magic = s.presets.find((p) => p.name === 'MAGIC')!
  const base = { presetId: magic.id, checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }
  const state = {
    ...s,
    schedule: [
      { ...base, id: 'a', name: 'Dia 8 à noite', date: '2026-12-07', startTime: '19:30' },
      { ...base, id: 'b', name: 'Dia 9', date: '2026-12-08', startTime: '10:00' }
    ]
  }
  const t = new Date(2026, 10, 29, 17, 10).getTime() // 29/11 at 17:10
  render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={t - (t % 50_000)} state={state} />)
  const names = screen.getAllByTestId('board-row').map((r) => r.querySelector('strong')!.textContent)
  expect(names).toEqual(['Dia 8 à noite'])
})

test('a tournament with the fee left empty shows as free', () => {
  const s = makeState()
  const magic = s.presets.find((p) => p.name === 'MAGIC')!
  const state = { ...s, schedule: [{ id: 'e', presetId: magic.id, name: 'Commander', date: '2026-11-28', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }] }
  const t = new Date(2026, 10, 28, 16, 0).getTime()
  render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={t - (t % 30_000)} state={state} />)
  expect(screen.getByTestId('board-price')).toHaveTextContent('ENTRADA GRATUITA')
})

describe('featured tournaments on the board', () => {
  const s = makeState()
  const magic = s.presets.find((p) => p.name === 'MAGIC')!
  const base = { presetId: magic.id, checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }

  test('a featured tournament today stands out', () => {
    const state = { ...s, schedule: [{ ...base, id: 'big', name: 'Regional', date: '2026-11-28', startTime: '19:00', featured: true }, { ...base, id: 'n', name: 'Draft', date: '2026-11-28', startTime: '20:00' }] }
    const t = new Date(2026, 10, 28, 16, 0).getTime()
    render(<TvScreen tv={makeTv({ slots: [null], showFeatured: false })} championships={[]} now={t - (t % 30_000)} state={state} />)
    const [big, normal] = screen.getAllByTestId('board-row')
    expect(big).toHaveAttribute('data-featured', 'true')
    expect(big.querySelector('.board__featured')).toHaveTextContent(/^★$/) // just the star, no word
    expect(big).not.toHaveTextContent('DESTAQUE')
    expect(normal).not.toHaveAttribute('data-featured')
  })

  test('the next-days slide always announces a featured tournament, however far ahead', () => {
    const state = {
      ...s,
      schedule: [
        { ...base, id: 'big', name: 'Regional', date: '2027-03-20', startTime: '10:00', featured: true },
        { ...base, id: 'n', name: 'Draft', date: '2026-12-10', startTime: '19:00' }
      ]
    }
    const t = new Date(2026, 10, 28, 16, 0).getTime()
    render(<TvScreen tv={makeTv({ slots: [null], showFeatured: false })} championships={[]} now={t - (t % 50_000)} state={state} />)
    const names = screen.getAllByTestId('board-row').map((r) => r.querySelector('strong')!.textContent)
    expect(names).toEqual(['Regional']) // months ahead, featured: shown; 12 days ahead, not featured: not
  })
})

describe('Coliseu screen burn-in protection', () => {
  test('logo, clock and message drift together, continuing from where the clock says', () => {
    const now = 1_000_000_123
    render(<TvScreen tv={makeTv({ slots: [null], message: 'Bem-vindos' })} championships={[]} now={now} />)
    const drift = document.querySelector<HTMLElement>('.tv-idle__drift')!
    expect(drift).toContainElement(screen.getByAltText('ColiseuTCG'))
    expect(drift).toHaveTextContent('Bem-vindos')
    // The drift is timed from the wall clock, so it never restarts from the same spot.
    expect(drift.style.getPropertyValue('--drift-x-delay')).toBe(`-${now % 97_000}ms`)
    expect(drift.style.getPropertyValue('--drift-y-delay')).toBe(`-${now % 61_000}ms`)
  })
})

test('every TV screen orbits a few pixels against burn-in, timed from the wall clock', async () => {
  const magic = makeChampionship({ name: 'MAGIC' })
  const tv = makeTv({ slots: [magic.id] })
  installFakeApi(makeState({ championships: [magic], tvs: [tv] }))
  render(<TvView tvId={tv.id} />)
  await screen.findByText('MAGIC')
  const orbit = screen.getByTestId('tv-orbit')
  expect(screen.getByTestId('tv-rotor')).toContainElement(orbit)
  expect(orbit).toContainElement(screen.getByText('MAGIC'))
  expect(orbit.style.getPropertyValue('--orbit-x-delay')).toMatch(/^-\d+ms$/)
  expect(orbit.style.getPropertyValue('--orbit-y-delay')).toMatch(/^-\d+ms$/)
})

test('the TVs show the store brand: its logo and name', () => {
  const magic = makeChampionship({ name: 'MAGIC' })
  const base = makeState({ championships: [magic] })
  const state = { ...base, settings: { ...base.settings, storeName: 'Loja do Zé', storeLogo: 'logo-ze.png' } }
  render(<TvScreen tv={makeTv({ slots: [magic.id] })} championships={[magic]} now={NOW} state={state} />)
  const logo = screen.getByAltText('Loja do Zé')
  expect(logo.getAttribute('src')).toContain('logo-ze.png')
})

describe('calendar slideshow during tournaments', () => {
  const CYCLE = 60_000 + 15_000 // timers 60 s, then today 15 s (nothing in the next days)
  const day = new Date(2026, 10, 28, 14, 0).getTime()
  const t0 = Math.floor(day / CYCLE) * CYCLE + CYCLE // a cycle start after 14:00
  function setup(champ = makeChampionship({ name: 'MAGIC' }), slideshow = true) {
    const s = makeState({ championships: [champ] })
    const magic = s.presets.find((p) => p.name === 'MAGIC')!
    const state = {
      ...s,
      schedule: [{ id: 'e', presetId: magic.id, name: 'Commander', date: '2026-11-28', startTime: '20:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }]
    }
    const tv = makeTv({ slots: [champ.id], slideshow })
    return (now: number) => render(<TvScreen tv={tv} championships={[champ]} now={now} state={state} />)
  }

  test('the timers for 60 s, then the calendar, then the timers again', () => {
    const at = setup()
    const a = at(t0 + 30_000)
    expect(screen.getByTestId('tv-slot')).toBeInTheDocument()
    a.unmount()
    const b = at(t0 + 65_000)
    expect(screen.getByRole('heading', { name: 'Hoje' })).toBeInTheDocument()
    b.unmount()
    at(t0 + CYCLE + 1000)
    expect(screen.getByTestId('tv-slot')).toBeInTheDocument()
  })

  test('the timers stay when one needs attention (yellow, overtime, alarm)', () => {
    const base = makeChampionship({ name: 'MAGIC', durationMs: 50 * 60_000 })
    const ending = { ...base, timer: startTimer(base.timer, t0 + 65_000 - 49 * 60_000) } // 1 min left at t0 + 65 s
    setup(ending)(t0 + 65_000)
    expect(screen.getByTestId('tv-slot')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Hoje' })).not.toBeInTheDocument()
  })

  test('turned off: only the timers', () => {
    setup(makeChampionship({ name: 'MAGIC' }), false)(t0 + 65_000)
    expect(screen.getByTestId('tv-slot')).toBeInTheDocument()
  })
})

describe('check-in QR code on the TVs', () => {
  const s0 = makeState()
  const magic = s0.presets.find((p) => p.name === 'MAGIC')!
  const event = { id: 'e', presetId: magic.id, name: 'Commander', date: '2026-11-28', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: 3000, weekly: false, until: null, checkinUrl: 'https://forms.gle/abc' }
  const during = (() => {
    const t = new Date(2026, 10, 28, 18, 40).getTime()
    return t - (t % 45_000) // today slide: 30 s with a QR code on it, then Coliseu 15 s
  })()

  test('with a QR code on it, the today slide stays 30 s', () => {
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={during + 25_000} state={{ ...s0, schedule: [event] }} />)
    expect(screen.getByRole('heading', { name: 'Hoje' })).toBeInTheDocument()
  })

  test('the today board gives a tournament in check-in a bigger line with its QR code', () => {
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={during} state={{ ...s0, schedule: [event] }} />)
    const row = screen.getByTestId('board-row')
    expect(row).toHaveClass('board__row--qr')
    expect(within(row).getByRole('img', { name: 'QR code do check-in: https://forms.gle/abc' })).toBeInTheDocument()
    expect(row).not.toHaveTextContent('Aponte a câmera') // the QR code speaks for itself
  })

  test('no link, no QR code', () => {
    const plain = during - (during % 30_000) // no QR: today 15 s, Coliseu 15 s
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={plain} state={{ ...s0, schedule: [{ ...event, checkinUrl: '' }] }} />)
    expect(screen.getByTestId('board-row')).not.toHaveClass('board__row--qr')
    expect(screen.queryByRole('img', { name: /QR code/ })).not.toBeInTheDocument()
  })

  test("the tournament's own slot shows the QR code next to the timer until it starts", () => {
    const c = makeChampionship({ id: 'c1', name: 'Commander' })
    const state = { ...s0, championships: [c], schedule: [event], scheduleLinks: { 'e@2026-11-28': 'c1' } }
    render(<TvScreen tv={makeTv({ slots: ['c1'] })} championships={[c]} now={during} state={state} />)
    const slot = screen.getByTestId('tv-slot')
    expect(within(slot).getByRole('img', { name: 'QR code do check-in: https://forms.gle/abc' })).toBeInTheDocument()
    expect(within(slot).getByTestId('timer-face')).toBeInTheDocument()
    expect(slot).toHaveTextContent('Check-in aberto')
    expect(slot).not.toHaveTextContent('Aponte a câmera')
  })
})

test('a championship made by hand shows in check-in on the today board until it starts', () => {
  const c = makeChampionship({ name: 'Avulso', image: 'logo:magic' })
  const state = makeState({ championships: [c] })
  const t = new Date(2026, 10, 28, 15, 0).getTime()
  render(<TvScreen tv={makeTv({ slots: [null] })} championships={[c]} now={t - (t % 30_000)} state={state} />)
  const row = screen.getByTestId('board-row')
  expect(row).toHaveTextContent('Avulso')
  expect(row).toHaveTextContent('AGORA')
  expect(row).toHaveTextContent('CHECK-IN ABERTO')
  expect(row).toHaveTextContent('AGUARDANDO INÍCIO')
  expect(row).not.toHaveTextContent('ENTRADA GRATUITA') // no fee was set for it
})

describe('TV review: what players read from across the room', () => {
  const s0 = makeState()
  const magic = s0.presets.find((p) => p.name === 'MAGIC')!
  const event = { id: 'e', presetId: magic.id, name: 'Commander', date: '2026-11-28', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: 3000, weekly: false, until: null, checkinUrl: 'https://forms.gle/abc' }

  test('a running round says on the wall clock when it ends; the format comes with its game', () => {
    const base = makeChampionship({ name: 'Standard', image: 'logo:pokemon', durationMs: 50 * 60_000 })
    const c = { ...base, timer: startTimer(base.timer, NOW) } // 14:07 + 50 min
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    const slot = screen.getByTestId('tv-slot')
    expect(within(slot).getByTestId('timer-face')).toHaveTextContent('Termina às 14:57')
    expect(within(slot).getByText(/^Pokémon/)).toHaveTextContent(/^Pokémon$/)
  })

  test('paused or ready, the line under the time still says so', () => {
    const c = makeChampionship({ name: 'Standard' })
    render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(screen.getByTestId('timer-face')).toHaveTextContent('Pronto')
  })

  test('the check-in QR code says when the tournament starts and what it costs', () => {
    const c = makeChampionship({ id: 'c1', name: 'Commander' })
    const state = { ...s0, championships: [c], schedule: [event], scheduleLinks: { 'e@2026-11-28': 'c1' } }
    const t = new Date(2026, 10, 28, 18, 40).getTime()
    render(<TvScreen tv={makeTv({ slots: ['c1'] })} championships={[c]} now={t} state={state} />)
    expect(screen.getByTestId('tv-checkin-start')).toHaveTextContent('Começa às 19:00')
    expect(screen.getByTestId('tv-slot')).toHaveTextContent('INSCRIÇÃO R$ 30,00')
  })

  test('with no message, the bottom bar says the next tournament of the day; a message takes its place', () => {
    const c = makeChampionship({ id: 'c1', name: 'Pauper' })
    const state = { ...s0, championships: [c], schedule: [{ ...event, checkinUrl: '' }] }
    const t = new Date(2026, 10, 28, 17, 0).getTime()
    const { rerender } = render(<TvScreen tv={makeTv({ slots: ['c1'] })} championships={[c]} now={t} state={state} />)
    expect(screen.getByTestId('tv-next')).toHaveTextContent('Próximo torneio · 19:00 Commander · check-in às 18:30')
    rerender(<TvScreen tv={makeTv({ slots: ['c1'], message: 'Pausa de 10 minutos' })} championships={[c]} now={t} state={state} />)
    expect(screen.queryByTestId('tv-next')).not.toBeInTheDocument()
  })

  test('the resting screen announces the next tournament', () => {
    const state = { ...s0, schedule: [{ ...event, checkinUrl: '', date: '2026-11-29' }] }
    // Only the next-days slide and the resting screen (35 s + 15 s): land on the resting screen.
    const t = new Date(2026, 10, 28, 17, 0).getTime()
    const rest = t - (t % 50_000) + 40_000
    render(<TvScreen tv={makeTv({ slots: [null] })} championships={[]} now={rest} state={state} />)
    expect(screen.getByTestId('tv-idle-next')).toHaveTextContent('Commander')
    expect(screen.getByTestId('tv-idle-next')).toHaveTextContent('19:00')
  })
})

test('the TV names each game the way players say it: One Piece, not "One Piece Card Game"', () => {
  const games: [string, string][] = [
    ['logo:one-piece', 'One Piece'],
    ['logo:magic', 'Magic'],
    ['logo:lorcana', 'Lorcana'],
    ['logo:star-wars-unlimited', 'Star Wars']
  ]
  for (const [image, popular] of games) {
    const c = makeChampionship({ name: 'Standard', image })
    const { container, unmount } = render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
    expect(container.querySelector('.tv-slot__game')).toHaveTextContent(new RegExp(`^${popular}$`))
    unmount()
  }
})

describe('featured tournament screen', () => {
  const s0 = makeState()
  const pokemon = s0.presets.find((p) => p.name === 'POKEMON')!
  const featured = { id: 'cup', presetId: pokemon.id, name: 'Copa Coliseu', date: '2026-12-04', startTime: '14:00', checkinMinutes: 30, note: 'Booster Box para o campeão', priceCents: 6000, weekly: false, until: null, featured: true, checkinUrl: 'https://forms.gle/copa' }
  // Only the featured screen and the logo screen (20 s + 15 s).
  const onlyFeatured = makeTv({ slots: [null], showToday: false, showUpcoming: false })
  const t = new Date(2026, 11, 2, 11, 0).getTime()
  const at = t - (t % 35_000)

  test('a featured tournament gets a screen of its own: name, game, countdown, fee, prizes and a QR code', () => {
    render(<TvScreen tv={onlyFeatured} championships={[]} now={at} state={{ ...s0, schedule: [featured] }} />)
    const slide = screen.getByTestId('tv-featured')
    expect(within(slide).getByRole('heading', { name: 'Copa Coliseu' })).toBeInTheDocument()
    expect(slide).toHaveTextContent('Pokémon')
    expect(slide).toHaveTextContent('Torneio em destaque')
    expect(slide).toHaveTextContent('R$ 60,00')
    expect(slide).toHaveTextContent('Booster Box para o campeão')
    expect(slide).toHaveTextContent('Sexta-feira, 04 de dezembro · 14:00')
    expect(within(slide).getByTestId('tv-featured-countdown')).toHaveTextContent('02dias')
    expect(within(slide).getByRole('img', { name: 'QR code do check-in: https://forms.gle/copa' })).toBeInTheDocument()
  })

  test('the logo screen follows it in the cycle', () => {
    render(<TvScreen tv={onlyFeatured} championships={[]} now={at + 25_000} state={{ ...s0, schedule: [featured] }} />)
    expect(screen.getByTestId('tv-idle')).toBeInTheDocument()
  })

  test('it is announced however far ahead it is', () => {
    render(<TvScreen tv={onlyFeatured} championships={[]} now={at} state={{ ...s0, schedule: [{ ...featured, date: '2027-03-20' }] }} />)
    expect(within(screen.getByTestId('tv-featured')).getByTestId('tv-featured-countdown')).toHaveTextContent('108dias')
  })

  test('turned off on the TV: no featured screen', () => {
    const off = makeTv({ slots: [null], showToday: false, showUpcoming: false, showFeatured: false })
    render(<TvScreen tv={off} championships={[]} now={at} state={{ ...s0, schedule: [featured] }} />)
    expect(screen.queryByTestId('tv-featured')).not.toBeInTheDocument()
  })

  test('a tournament that is not featured gets no screen of its own', () => {
    render(<TvScreen tv={onlyFeatured} championships={[]} now={at} state={{ ...s0, schedule: [{ ...featured, featured: false }] }} />)
    expect(screen.queryByTestId('tv-featured')).not.toBeInTheDocument()
  })
})

test('Modo leve marks the page, and leaves it when turned off', async () => {
  const tv = makeTv()
  const base = makeState({ tvs: [tv] })
  const lite = { ...base, settings: { ...base.settings, liteMode: true } }
  const { emit } = installFakeApi(lite)
  render(<TvView tvId={tv.id} />)
  await waitFor(() => expect(document.documentElement).toHaveClass('lite'))
  act(() => emit({ ...lite, settings: { ...lite.settings, liteMode: false } }))
  await waitFor(() => expect(document.documentElement).not.toHaveClass('lite'))
})

test('a TV slot carries its timer phase (its compact strip is painted by it too)', () => {
  const base = makeChampionship({ name: 'MAGIC', durationMs: 50 * 60_000 })
  const c = { ...base, timer: startTimer(base.timer, NOW - 46 * 60_000) }
  render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)
  expect(screen.getByTestId('tv-slot')).toHaveAttribute('data-phase', 'warn')
})

describe('content shared on a screen', () => {
  const min = 60_000
  const base = makeChampionship({ name: 'MAGIC', durationMs: 50 * min })
  const withLeft = (ms: number, c = base) => ({ ...c, timer: startTimer(c.timer, NOW - (50 * min - ms)) })
  const show = (tv: Parameters<typeof makeTv>[0], champs = [base]) =>
    render(<TvScreen tv={makeTv(tv)} championships={champs} now={NOW} state={makeState({ championships: champs })} />)

  test('on a screen with no tournament it takes the screen, keeping the bar', () => {
    show({ slots: [null], shares: [print('p.png')], message: 'Pausa' }, [])
    expect(screen.getByTestId('tv-share')).toBeInTheDocument()
    expect(screen.getByTestId('tv-bar')).toHaveTextContent('Pausa')
  })

  test('it covers a running timer', () => {
    show({ slots: [base.id], shares: [print('p.png')] }, [withLeft(20 * min)])
    expect(screen.getByTestId('tv-share')).toBeInTheDocument()
    expect(screen.queryByTestId('tv-slot')).not.toBeInTheDocument()
  })

  test('from the yellow on the timer goes in front', () => {
    show({ slots: [base.id], shares: [print('p.png')] }, [withLeft(5 * min)])
    expect(screen.queryByTestId('tv-share')).not.toBeInTheDocument()
    expect(screen.getByTestId('tv-slot')).toBeInTheDocument()
  })

  test("a tournament's own print also gives way to the ring from the yellow on", () => {
    const champ = { ...base, shares: [print('q.png')] }
    show({ slots: [base.id] }, [withLeft(20 * min, champ)])
    expect(screen.getByTestId('tv-slot-print')).toBeInTheDocument()
    cleanup()
    show({ slots: [base.id] }, [withLeft(4 * min, champ)])
    expect(screen.queryByTestId('tv-slot-print')).not.toBeInTheDocument()
    expect(screen.getByTestId('timer-face')).toBeInTheDocument()
  })
})

test('two things shared show together, on a screen and in a slot', () => {
  const shares = [print('a.png'), { kind: 'live' as const, source: 'w1', name: 'Pareamento' }]
  const champ = makeChampionship({ name: 'MAGIC', shares })
  render(<TvScreen tv={makeTv({ slots: [null], shares })} championships={[]} now={NOW} />)
  expect(screen.getByTestId('tv-share')).toBeInTheDocument()
  expect(screen.getByTestId('tv-slot-live')).toBeInTheDocument()
  cleanup()
  render(<TvScreen tv={makeTv({ slots: [champ.id] })} championships={[champ]} now={NOW} />)
  expect(screen.getByTestId('tv-slot-print')).toBeInTheDocument()
  expect(screen.getByTestId('tv-slot-live')).toBeInTheDocument()
})

describe('prizes on the TV', () => {
  const ended = (partial = {}) =>
    makeChampionship({ name: 'MAGIC', ended: true, players: 12, prize: { unit: 'money', entry: 20, passOn: 0, storePercent: 25, fixedPot: null }, shares: [{ kind: 'prize' }], ...partial })
  const show = (c: ReturnType<typeof ended>) => render(<TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} />)

  test('each place with its credit, the total and the players; never what the store keeps', () => {
    show(ended())
    const board = screen.getByTestId('tv-prize')
    expect(board).toHaveTextContent('12 jogadores')
    expect(board).toHaveTextContent('R$ 180 em crédito')
    expect(within(board).getAllByRole('listitem')[0]).toHaveTextContent(/1º.*R\$ \d+ em crédito/)
    expect(board).not.toHaveTextContent(/R\$ 240|R\$ 60|Loja/)
  })

  test('a long list of places goes in columns, all of them there', () => {
    show(ended({ players: 96, prize: { unit: 'money', entry: 20, passOn: 0, storePercent: 0, fixedPot: null, places: 'third' } }))
    const list = within(screen.getByTestId('tv-prize')).getByRole('list')
    expect(within(list).getAllByRole('listitem')).toHaveLength(32)
    expect(list.style.getPropertyValue('--cols')).toBe('4')
  })

  test('boosters are counted as boosters', () => {
    show(ended({ prize: { unit: 'boosters', entry: 2, passOn: 0, storePercent: 0, fixedPot: null } }))
    expect(screen.getByTestId('tv-prize')).toHaveTextContent('24 boosters')
    expect(screen.getByTestId('tv-prize')).not.toHaveTextContent('crédito')
  })

  test('boosters by value say how many of each kind, and no money', () => {
    show(ended({ prize: { unit: 'boosters', entry: 20, passOn: 0, storePercent: 0, fixedPot: null, packs: { kinds: [{ name: 'Play', price: 20 }], round: 'down' } } }))
    expect(screen.getByTestId('tv-prize')).toHaveTextContent('12 boosters')
    expect(within(screen.getByTestId('tv-prize')).getAllByRole('listitem')[0]).toHaveTextContent('5× Play')
    expect(screen.getByTestId('tv-prize')).not.toHaveTextContent('R$')
  })
})

test('the list on the TV shows names, how many and who paid', () => {
  const champ = makeChampionship({ name: 'MAGIC', shares: [{ kind: 'roster' }] })
  const players = [{ id: 'a', name: 'Ana Souza', phone: '', aliases: [] }, { id: 'b', name: 'Bruno Lima', phone: '', aliases: [] }]
  const rosters = [{ id: champ.id, name: 'MAGIC', game: 'Magic', createdAt: NOW, fee: 20, entries: [{ playerId: 'a', paidAt: NOW }, { playerId: 'b', paidAt: null }] }]
  render(<TvScreen tv={makeTv({ slots: [champ.id] })} championships={[champ]} now={NOW} state={makeState({ championships: [champ], players, rosters })} />)
  const board = screen.getByTestId('tv-roster')
  expect(board).toHaveTextContent('2 inscritos')
  expect(board).toHaveTextContent('Ana Souza')
  expect(board).toHaveTextContent('Bruno Lima')
  // Whoever paid has a tag; about the others, and about money, it says nothing.
  expect(within(board).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Ana SouzaPago', 'Bruno Lima'])
  expect(board).not.toHaveTextContent(/não pag|R\$/i)
})

test('the list on the TV says which tables the tournament is at, once they are told', () => {
  const show = (partial: Partial<ReturnType<typeof makeChampionship>>) => {
    const champ = makeChampionship({ id: 'c', shares: [{ kind: 'roster' }], ...partial })
    const players = Array.from({ length: 16 }, (_, i) => ({ id: `p${i}`, name: `Jogador ${i}`, phone: '', aliases: [] }))
    const rosters = [{ id: 'c', name: 'MAGIC', game: 'Magic', createdAt: NOW, fee: 20, entries: players.map((p) => ({ playerId: p.id, paidAt: null })) }]
    return <TvScreen tv={makeTv({ slots: ['c'] })} championships={[champ]} now={NOW} state={makeState({ championships: [champ], players, rosters })} />
  }
  const { rerender } = render(show({ firstTable: 13, players: 16 }))
  // Right above how many are registered, where everyone looks.
  expect(screen.getByRole('heading', { name: '16 inscritos' }).previousElementSibling).toHaveTextContent('Mesas 13 a 20')
  rerender(show({ firstTable: 13, players: null }))
  expect(screen.getByTestId('tv-roster')).toHaveTextContent('A partir da mesa 13')
  rerender(show({ firstTable: null, players: 16 }))
  expect(screen.getByTestId('tv-roster')).not.toHaveTextContent(/mesa/i)
})

test('the list on the TV says which game it is for and keeps the QR code while check-in is open', () => {
  const champ = makeChampionship({ name: 'Commander', image: 'logo:magic', shares: [{ kind: 'roster' }], checkinUrl: 'https://loja.link/a' })
  const show = (c: typeof champ) => <TvScreen tv={makeTv({ slots: [c.id] })} championships={[c]} now={NOW} state={makeState({ championships: [c] })} />
  const { rerender } = render(show(champ))
  const board = within(screen.getByTestId('tv-roster'))
  expect(board.getByText('Commander')).toBeInTheDocument()
  expect(board.getByTestId('roster-logo')).toBeInTheDocument()
  expect(board.getByText('Check-in aberto')).toBeInTheDocument()
  // Once it has started nobody checks in any more: the game stays, the code goes.
  rerender(show({ ...champ, startedAt: NOW }))
  expect(within(screen.getByTestId('tv-roster')).getByText('Commander')).toBeInTheDocument()
  expect(screen.queryByText('Check-in aberto')).not.toBeInTheDocument()
})

test.each([
  [2, [1, 1]],
  [5, [2, 1, 1, 1]],
  [18, [5, 5, 4, 4]]
])('the list on the TV puts %i players in four columns, read downwards', (count, sizes) => {
  const players = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Jogador ${String.fromCharCode(65 + i)}`, phone: '', aliases: [] }))
  const champ = makeChampionship({ shares: [{ kind: 'roster' }] })
  const rosters = [{ id: champ.id, name: 'MAGIC', game: 'Magic', createdAt: NOW, fee: 20, entries: players.map((p) => ({ playerId: p.id, paidAt: null })) }]
  render(<TvScreen tv={makeTv({ slots: [champ.id] })} championships={[champ]} now={NOW} state={makeState({ championships: [champ], players, rosters })} />)
  const columns = within(screen.getByTestId('tv-roster')).getAllByRole('list').map((ul) => within(ul).getAllByRole('listitem').map((li) => li.textContent))
  expect(columns.map((c) => c.length)).toEqual(sizes)
  expect(columns.flat()).toEqual(players.map((p) => p.name))
})
