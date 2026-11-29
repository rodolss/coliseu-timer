import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { AppState } from '@shared/model'
import { installFakeApi, makeState } from '../test-utils'
import { CalendarDialog } from './CalendarDialog'

let state: AppState
let fake: ReturnType<typeof installFakeApi>
const NOW = new Date(2026, 10, 28, 14, 0).getTime()

beforeEach(() => {
  state = makeState()
  fake = installFakeApi(state)
})

const magic = () => state.presets.find((p) => p.name === 'MAGIC')!

describe('CalendarDialog', () => {
  test('a new event: game, format, date, time, check-in, note, weekly', () => {
    render(<CalendarDialog state={state} now={NOW} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Novo torneio no calendário' }))
    fireEvent.change(screen.getByLabelText('Jogo'), { target: { value: magic().id } })
    fireEvent.change(screen.getByLabelText('Formato / tipo de torneio'), { target: { value: 'Commander' } })
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-04' } })
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '19:00' } })
    fireEvent.change(screen.getByLabelText('Check-in abre (min antes)'), { target: { value: '45' } })
    fireEvent.change(screen.getByLabelText('Inscrição (R$)'), { target: { value: '30,00' } })
    fireEvent.change(screen.getByLabelText('Observação na TV'), { target: { value: 'Premiação em booster' } })
    fireEvent.click(screen.getByLabelText('Repetir toda semana'))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).toHaveBeenCalledWith({
      type: 'schedule/add',
      event: { presetId: magic().id, name: 'Commander', date: '2026-12-04', startTime: '19:00', checkinMinutes: 45, note: 'Premiação em booster', priceCents: 3000, weekly: true, until: null }
    })
  })

  test('a format is required', () => {
    render(<CalendarDialog state={state} now={NOW} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Novo torneio no calendário' }))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha o formato')
  })

  test('events are listed by their next date; each can be edited or removed', () => {
    const withEvents: AppState = {
      ...state,
      schedule: [
        { id: 'e1', presetId: magic().id, name: 'Commander', date: '2026-11-06', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: true, until: null },
        { id: 'e2', presetId: magic().id, name: 'Pré-release', date: '2026-11-29', startTime: '10:00', checkinMinutes: 60, note: '', priceCents: null, weekly: false, until: null },
        { id: 'e3', presetId: magic().id, name: 'Antigo', date: '2026-10-01', startTime: '10:00', checkinMinutes: 60, note: '', priceCents: null, weekly: false, until: null }
      ]
    }
    render(<CalendarDialog state={withEvents} now={NOW} onClose={vi.fn()} />)
    const rows = screen.getAllByTestId('calendar-row')
    expect(rows.map((r) => within(r).getByTestId('calendar-name').textContent)).toEqual(['Pré-release', 'Commander', 'Antigo'])
    expect(rows[1]).toHaveTextContent('Toda sexta')
    expect(rows[1]).toHaveTextContent('04/12')
    expect(rows[2]).toHaveTextContent('Acontecendo agora')
    fireEvent.click(within(rows[1]!).getByRole('button', { name: 'Excluir Commander' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/remove', id: 'e1' })
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Editar Pré-release' }))
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '11:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar no calendário' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'schedule/update', id: 'e2', patch: expect.objectContaining({ startTime: '11:00', name: 'Pré-release' }) })
  })
})

describe('entry fee field', () => {
  const field = () => screen.getByLabelText('Inscrição (R$)') as HTMLInputElement
  const type = (value: string) => fireEvent.change(field(), { target: { value } })
  beforeEach(() => {
    render(<CalendarDialog state={state} now={NOW} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Novo torneio no calendário' }))
  })

  test('takes only a money value: digits, one comma, two decimals', () => {
    type('30')
    expect(field().value).toBe('30')
    type('30a')
    expect(field().value).toBe('30')
    type('30,5')
    expect(field().value).toBe('30,5')
    type('30,555')
    expect(field().value).toBe('30,5')
    type('30,5,')
    expect(field().value).toBe('30,5')
    type('123456')
    expect(field().value).toBe('30,5')
  })

  test('a dot is taken as the comma', () => {
    type('12.5')
    expect(field().value).toBe('12,5')
  })

  test('leaving the field completes the cents', () => {
    type('30')
    fireEvent.blur(field())
    expect(field().value).toBe('30,00')
    type('15,5')
    fireEvent.blur(field())
    expect(field().value).toBe('15,50')
  })
})
