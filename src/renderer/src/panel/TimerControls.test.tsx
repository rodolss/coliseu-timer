import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { pauseTimer, startTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { TimerControls } from './TimerControls'

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
beforeEach(() => {
  dispatch = installFakeApi(makeState()).dispatch
})

const NOW = 1_000_000

test('with the registrations closed, Iniciar starts right away and the TVs show the tables', () => {
  const c = makeChampionship({ players: 8, firstTable: 1 })
  render(<TimerControls championship={c} now={NOW} />)
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
  expect(dispatch.mock.calls).toEqual([[{ type: 'timer/toggle', id: c.id }], [{ type: 'championship/showTables', id: c.id }]])
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('a tournament already started is paused and resumed without asking again', () => {
  const base = makeChampionship()
  const c = { ...base, startedAt: NOW - 5000, timer: pauseTimer(startTimer(base.timer, NOW - 5000), NOW - 1000) }
  render(<TimerControls championship={c} now={NOW} />)
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'timer/toggle', id: c.id })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('with the registrations open, the small controls on a TV card open the steps instead', () => {
  render(<TimerControls championship={makeChampionship({ name: 'Standard', registrationClosedAt: null })} compact now={NOW} />)
  expect(screen.queryByRole('button', { name: 'Iniciar Standard' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Adicionar 1 minuto/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Abrir inscrições de Standard' }))
  expect(screen.getByRole('dialog', { name: 'Standard' })).toBeInTheDocument()
  expect(dispatch).not.toHaveBeenCalled()
})
