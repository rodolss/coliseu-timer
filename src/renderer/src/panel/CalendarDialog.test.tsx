import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { CANCELLED_LINK } from '@shared/commands'
import type { AppState, ScheduledEvent } from '@shared/model'
import { installFakeApi, makeState } from '../test-utils'
import { CalendarDialog } from './CalendarDialog'

let state: AppState
let fake: ReturnType<typeof installFakeApi>
/** Saturday 28/11/2026, 14:00. */
const NOW = new Date(2026, 10, 28, 14, 0).getTime()

const magic = () => state.presets.find((p) => p.name === 'MAGIC')!
const event = (over: Partial<ScheduledEvent>): ScheduledEvent => ({
  id: 'e',
  presetId: magic().id,
  name: 'Commander',
  date: '2026-11-06',
  startTime: '19:00',
  checkinMinutes: 30,
  note: '',
  priceCents: null,
  weekly: false,
  until: null,
  ...over
})

beforeEach(() => {
  state = makeState()
  fake = installFakeApi(state)
})

function open(s: AppState = state) {
  return render(<CalendarDialog state={s} now={NOW} onClose={vi.fn()} />)
}
const day = (date: string) => screen.getByTestId(`day-${date}`)

describe('the month as a calendar', () => {
  test('a month grid, Sunday first, today marked', () => {
    open()
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('Novembro 2026')
    expect(screen.getAllByTestId('weekday').map((d) => d.textContent)).toEqual(['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'])
    expect(day('2026-11-01')).toBeInTheDocument() // 1/11/2026 is a Sunday: the first cell
    expect(day('2026-11-28')).toHaveAttribute('aria-current', 'date')
  })

  test('tournaments sit on their days; a weekly one on every week', () => {
    open({
      ...state,
      schedule: [event({ id: 'w', weekly: true }), event({ id: 'p', name: 'Pré-release', date: '2026-11-29', startTime: '10:00' })]
    })
    for (const d of ['2026-11-06', '2026-11-13', '2026-11-20', '2026-11-27']) {
      expect(within(day(d)).getByRole('button', { name: /19:00 Commander/ })).toBeInTheDocument()
    }
    expect(within(day('2026-11-29')).getByRole('button', { name: /10:00 Pré-release/ })).toBeInTheDocument()
    expect(within(day('2026-11-05')).queryByRole('button', { name: /Commander/ })).not.toBeInTheDocument()
  })

  test('months go back and forth; Hoje comes back', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('Dezembro 2026')
    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('Outubro 2026')
    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }))
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('Novembro 2026')
  })

  test('near the end of the month the next weeks are in sight too', () => {
    open({ ...state, schedule: [event({ id: 'p', date: '2026-12-10' })] })
    expect(within(day('2026-12-10')).getByRole('button', { name: /Commander/ })).toBeInTheDocument()
    expect(screen.queryByTestId('day-2026-12-13')).not.toBeInTheDocument()
  })

  test('past days cannot get new tournaments; today and later can', () => {
    open()
    expect(screen.queryByRole('button', { name: /Agendar torneio em .* 27\/11/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Agendar torneio em .* 28\/11/ })).toBeInTheDocument()
  })
})

describe('scheduling from a day', () => {
  const pickDay = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agendar torneio em sexta, 04/12' }))
  }

  test('Quinzenal and Mensal are saved as the way the tournament repeats', () => {
    open()
    pickDay()
    fireEvent.click(screen.getByRole('radio', { name: 'MAGIC' }))
    fireEvent.change(screen.getByLabelText('Formato / tipo de torneio'), { target: { value: 'Commander' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Quinzenal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/add', event: expect.objectContaining({ weekly: true, repeat: 'biweekly' }) })
  })

  test('the form opens on that day; game by logo, quick check-in, weekly', () => {
    open()
    pickDay()
    expect(screen.getByLabelText('Data')).toHaveValue('2026-12-04')
    fireEvent.click(screen.getByRole('radio', { name: 'MAGIC' }))
    fireEvent.change(screen.getByLabelText('Formato / tipo de torneio'), { target: { value: 'Commander' } })
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '19:00' } })
    fireEvent.click(screen.getByRole('radio', { name: '45 min' }))
    fireEvent.change(screen.getByLabelText('Inscrição (R$)'), { target: { value: '3000' } })
    fireEvent.change(screen.getByLabelText('Observação na TV'), { target: { value: 'Premiação em booster' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Toda semana' }))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).toHaveBeenCalledWith({
      type: 'schedule/add',
      event: { presetId: magic().id, name: 'Commander', date: '2026-12-04', startTime: '19:00', checkinMinutes: 45, note: 'Premiação em booster', priceCents: 3000, weekly: true, until: null, featured: false, checkinUrl: '' }
    })
    // Back on the calendar.
    expect(screen.getByTestId('calendar-month')).toBeInTheDocument()
  })

  test('a format is required', () => {
    open()
    pickDay()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha o formato')
  })

  test('the check-in time can also be typed', () => {
    open()
    pickDay()
    fireEvent.change(screen.getByLabelText('Check-in abre (min antes)'), { target: { value: '90' } })
    expect(screen.getByRole('radio', { name: '60 min' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByLabelText('Check-in abre (min antes)')).toHaveValue(90)
  })
})

describe('editing a tournament', () => {
  const withWeekly = () => ({ ...state, schedule: [event({ id: 'w', weekly: true })] })

  test('clicking it opens it; a weekly one says changes apply to every week', () => {
    open(withWeekly())
    fireEvent.click(within(day('2026-11-13')).getByRole('button', { name: /19:00 Commander/ }))
    expect(screen.getByRole('dialog', { name: 'Editar Commander' })).toBeInTheDocument()
    expect(screen.getByText(/Repete toda sexta: as alterações valem para todas as semanas/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '19:30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/update', id: 'w', patch: expect.objectContaining({ startTime: '19:30' }) })
  })

  test('it can be deleted, after confirming', () => {
    open(withWeekly())
    fireEvent.click(within(day('2026-11-13')).getByRole('button', { name: /19:00 Commander/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Excluir torneio' }))
    expect(fake.dispatch).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Excluir Commander do calendário?' })).getByRole('button', { name: 'Excluir' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/remove', id: 'w' })
  })
})

describe('entry fee field', () => {
  const field = () => screen.getByLabelText('Inscrição (R$)') as HTMLInputElement
  const type = (value: string) => fireEvent.change(field(), { target: { value } })
  beforeEach(() => {
    open()
    fireEvent.click(screen.getByRole('button', { name: /Agendar torneio em .* 28\/11/ }))
  })

  test('bank style: digits come in from the right, always with two cents', () => {
    type('3')
    expect(field().value).toBe('0,03')
    type('0,030')
    expect(field().value).toBe('0,30')
    type('0,300')
    expect(field().value).toBe('3,00')
    type('3,000')
    expect(field().value).toBe('30,00')
  })

  test('erasing goes back one digit; erasing all leaves it empty (free)', () => {
    type('3000')
    type('30,0')
    expect(field().value).toBe('3,00')
    type('')
    expect(field().value).toBe('')
    expect(field()).toHaveAttribute('placeholder', 'vazio = gratuita')
  })

  test('letters are ignored, big values get thousands dots, 0 is free', () => {
    type('3000a')
    expect(field().value).toBe('30,00')
    type('125000')
    expect(field().value).toBe('1.250,00')
    type('0')
    expect(field().value).toBe('0,00')
  })
})

describe('featured tournaments', () => {
  const openForm = () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: /Agendar torneio em .* 28\/11/ }))
    fireEvent.change(screen.getByLabelText('Formato / tipo de torneio'), { target: { value: 'Standard' } })
  }

  test('a one-off tournament can be featured', () => {
    openForm()
    const star = screen.getByRole('button', { name: '★ Torneio em destaque' })
    expect(star).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/add', event: expect.objectContaining({ featured: true, weekly: false }) })
  })

  test('only one-off: choosing Toda semana hides it and turns it off', () => {
    openForm()
    fireEvent.click(screen.getByRole('button', { name: '★ Torneio em destaque' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Toda semana' }))
    expect(screen.queryByRole('button', { name: '★ Torneio em destaque' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/add', event: expect.objectContaining({ featured: false, weekly: true }) })
  })

  test('on the month grid a featured tournament stands out with a star', () => {
    open({ ...state, schedule: [event({ id: 'big', name: 'Regional', date: '2026-12-12', featured: true })] })
    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }))
    const chip = within(day('2026-12-12')).getByRole('button', { name: /Regional/ })
    expect(chip).toHaveClass('cal__event--featured')
    expect(chip).toHaveTextContent('★')
  })
})

describe('what comes next, beside the month', () => {
  const pokemon = () => state.presets.find((p) => p.name === 'POKEMON')!
  const busy = (): AppState => ({
    ...state,
    schedule: [
      event({ id: 'w', weekly: true }),
      event({ id: 'p', name: 'Pré-release', date: '2026-11-29', startTime: '10:00', priceCents: 3000 }),
      event({ id: 'k', presetId: pokemon().id, name: 'Standard', date: '2026-11-30' })
    ]
  })
  const agenda = () => screen.getByRole('complementary', { name: 'Próximos torneios' })

  test('the next tournament in front, then the days after it; clicking opens it', () => {
    open(busy())
    const next = within(agenda()).getByRole('button', { name: /Próximo torneio/ })
    expect(next).toHaveTextContent('Pré-release')
    expect(next).toHaveTextContent('Amanhã, 10:00')
    expect(next).toHaveTextContent('R$ 30,00')
    expect(within(agenda()).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Segunda · 30/11', 'Sexta · 04/12', 'Sexta · 11/12', 'Sexta · 18/12', 'Sexta · 25/12'])
    fireEvent.click(next)
    expect(screen.getByRole('dialog', { name: 'Editar Pré-release' })).toBeInTheDocument()
  })

  test('one far ahead still shows as the next one', () => {
    open({ ...state, schedule: [event({ id: 'far', name: 'Regional', date: '2027-03-06' })] })
    expect(within(agenda()).getByRole('button', { name: /Próximo torneio/ })).toHaveTextContent('Regional')
  })

  test('choosing a game leaves only its tournaments, on the month and beside it', () => {
    open(busy())
    fireEvent.click(screen.getByRole('button', { name: 'Só POKEMON: 1' }))
    expect(screen.queryByRole('button', { name: /19:00 Commander/ })).not.toBeInTheDocument()
    expect(within(day('2026-11-30')).getByRole('button', { name: /19:00 Standard/ })).toBeInTheDocument()
    expect(within(agenda()).getByRole('button', { name: /Próximo torneio/ })).toHaveTextContent('Standard')
    fireEvent.click(screen.getByRole('button', { name: /^Todos/ }))
    expect(within(day('2026-11-13')).getByRole('button', { name: /19:00 Commander/ })).toBeInTheDocument()
  })

  test('a day with many shows two and how many more; they open beside the month', () => {
    open({ ...state, schedule: ['A', 'B', 'C', 'D'].map((name, i) => event({ id: name, name, date: '2026-11-29', startTime: `1${i}:00` })) })
    expect(within(day('2026-11-29')).queryByRole('button', { name: /12:00 C/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ver os 4 torneios de domingo, 29/11' }))
    const list = screen.getByRole('complementary', { name: 'Torneios do dia' })
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toHaveLength(5)
    fireEvent.click(within(list).getByRole('button', { name: 'Ver próximos' }))
    expect(agenda()).toBeInTheDocument()
  })

  test('an empty calendar invites the first tournament', () => {
    open()
    fireEvent.click(within(agenda()).getByRole('button', { name: 'Agendar torneio' }))
    expect(screen.getByLabelText('Data')).toHaveValue('2026-11-28')
  })

  test('a day cancelled on the live screen is off the calendar', () => {
    open({ ...state, schedule: [event({ id: 'p', date: '2026-11-29' })], scheduleLinks: { 'p@2026-11-29': CANCELLED_LINK } })
    expect(within(day('2026-11-29')).queryByRole('button', { name: /Commander/ })).not.toBeInTheDocument()
  })
})

test('a weekly tournament has no check-in link in the calendar (each week gets its own on the championship)', () => {
  render(<CalendarDialog state={state} now={NOW} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /Agendar torneio em .* 28\/11/ }))
  fireEvent.change(screen.getByLabelText('Formato / tipo de torneio'), { target: { value: 'Standard' } })
  fireEvent.change(screen.getByLabelText('Link do check-in (QR code na TV)'), { target: { value: 'forms.gle/x' } })
  fireEvent.click(screen.getByRole('radio', { name: 'Toda semana' }))
  expect(screen.queryByLabelText('Link do check-in (QR code na TV)')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/add', event: expect.objectContaining({ weekly: true, checkinUrl: '' }) })
})
