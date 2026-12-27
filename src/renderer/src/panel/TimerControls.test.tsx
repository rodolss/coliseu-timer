import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { Championship } from '@shared/model'
import { NO_PRIZE } from '@shared/prize'
import { pauseTimer, startTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { TimerControls } from './TimerControls'

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
beforeEach(() => {
  dispatch = installFakeApi(makeState()).dispatch
})

const NOW = 1_000_000
const PLAYERS = 'Quantos jogadores fizeram check-in?'

function startFresh(c: Championship = makeChampionship({ name: 'Standard' })) {
  render(<TimerControls championship={c} now={NOW} />)
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
  return c
}

test('starting a tournament for the first time asks how many players checked in', () => {
  startFresh()
  expect(screen.getByRole('dialog', { name: /Standard/ })).toBeInTheDocument()
  expect(screen.getByLabelText(PLAYERS)).toHaveFocus()
  expect(dispatch).not.toHaveBeenCalled()
})

test('the rounds follow the players (12 players → 4 rounds) and the tournament starts with both', () => {
  const c = startFresh()
  fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '12' } })
  expect(screen.getByLabelText('Rodadas')).toHaveValue(4)
  fireEvent.click(screen.getByRole('button', { name: 'Começar torneio' }))
  expect(vi.mocked(dispatch).mock.calls).toEqual([
    [{ type: 'championship/update', id: c.id, patch: { players: 12, totalRounds: 4, firstTable: 1 } }],
    [{ type: 'timer/toggle', id: c.id }]
  ])
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('rounds typed by the organizer win over the suggestion', () => {
  const c = startFresh()
  fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '12' } })
  fireEvent.change(screen.getByLabelText('Rodadas'), { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '13' } })
  expect(screen.getByLabelText('Rodadas')).toHaveValue(5)
  fireEvent.click(screen.getByRole('button', { name: 'Começar torneio' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { players: 13, totalRounds: 5, firstTable: 1 } })
})

test('Pular starts with the rounds already planned', () => {
  const c = startFresh()
  fireEvent.click(screen.getByRole('button', { name: 'Pular' }))
  expect(vi.mocked(dispatch).mock.calls).toEqual([[{ type: 'timer/toggle', id: c.id }]])
})

test('without a valid number of players, Começar torneio waits', () => {
  startFresh()
  const start = screen.getByRole('button', { name: 'Começar torneio' })
  expect(start).toBeDisabled()
  fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '0' } })
  expect(start).toBeDisabled()
  fireEvent.submit(start.closest('form') ?? start)
  expect(dispatch).not.toHaveBeenCalled()
})

test('a tournament already started is paused and resumed without asking again', () => {
  const base = makeChampionship()
  const c = { ...base, startedAt: NOW - 5000, timer: pauseTimer(startTimer(base.timer, NOW - 5000), NOW - 1000) }
  render(<TimerControls championship={c} now={NOW} />)
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'timer/toggle', id: c.id })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('the small controls on a TV card ask too', () => {
  render(<TimerControls championship={makeChampionship({ name: 'MAGIC' })} compact now={NOW} />)
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar MAGIC' }))
  expect(screen.getByLabelText(PLAYERS)).toBeInTheDocument()
  expect(dispatch).not.toHaveBeenCalled()
})

test('a tournament set to begin at a later round never gets fewer rounds than that', () => {
  const c = startFresh(makeChampionship({ name: 'Standard', round: 3 }))
  fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '4' } }) // 2 rounds for 4 players
  expect(screen.getByLabelText('Rodadas')).toHaveValue(3)
  fireEvent.click(screen.getByRole('button', { name: 'Começar torneio' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { players: 4, totalRounds: 3, firstTable: 1 } })
})

describe('the prizes, once the players are told', () => {
  const prizeRows = () => within(screen.getByRole('list', { name: 'Premiação' })).getAllByRole('listitem').map((li) => li.textContent)

  test('12 players at R$ 20 share a R$ 240 pot: 96/60/48/36', () => {
    startFresh()
    expect(screen.getByText('Informe os jogadores para ver a premiação.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '12' } })
    expect(screen.getByTestId('prize-pot')).toHaveTextContent('Pote R$ 240')
    expect(prizeRows()).toEqual(['1ºR$ 96', '2ºR$ 60', '3ºR$ 48', '4ºR$ 36'])
  })

  test('the prize settings come open, and can be folded away', () => {
    startFresh()
    expect(screen.getByLabelText('Inscrição (R$)')).toHaveValue(20)
    const fold = screen.getByRole('button', { name: 'Recolher' })
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(fold)
    expect(screen.queryByLabelText('Inscrição (R$)')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ajustar premiação' })).toHaveAttribute('aria-expanded', 'false')
  })

  test('the prize can be adjusted for this tournament and is saved with it', () => {
    const c = startFresh()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('Inscrição (R$)'), { target: { value: '25' } })
    expect(prizeRows()[0]).toBe('1ºR$ 120')
    fireEvent.click(screen.getByRole('button', { name: 'Começar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({
      type: 'championship/update',
      id: c.id,
      patch: { players: 12, totalRounds: 4, firstTable: 1, prize: { ...c.prize, entry: 25 } }
    })
  })

  test('a game without prize settings says so', () => {
    startFresh(makeChampionship({ name: 'Lorcana', prize: NO_PRIZE }))
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '12' } })
    expect(screen.getByText(/Sem premiação configurada/)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Premiação' })).not.toBeInTheDocument()
  })
})

describe('the tables, two players to a table', () => {
  const FIRST = 'Primeira mesa'
  const commander = () => makeChampionship({ id: 'cmd', name: 'Commander', players: 16, firstTable: 1, startedAt: NOW - 60_000 })

  test('16 players at the first free table use tables 1 to 8, and the tournament starts with them', () => {
    const c = startFresh()
    expect(screen.getByText('Informe os jogadores para ver as mesas.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '16' } })
    expect(screen.getByLabelText(FIRST)).toHaveValue(1)
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 1 a 8')
    expect(within(screen.getByRole('complementary', { name: 'Resumo' })).getByText('Mesas 1 a 8')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Começar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { players: 16, totalRounds: 4, firstTable: 1 } })
  })

  test('the first table suggested comes after the tables another tournament is using', async () => {
    dispatch = installFakeApi(makeState({ championships: [commander()] })).dispatch
    startFresh()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '16' } })
    await waitFor(() => expect(screen.getByLabelText(FIRST)).toHaveValue(9))
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 9 a 16')
  })

  test('the organizer may pick another first table; running into another tournament warns but does not block', async () => {
    dispatch = installFakeApi(makeState({ championships: [commander()] })).dispatch
    const c = startFresh()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '16' } })
    await waitFor(() => expect(screen.getByLabelText(FIRST)).toHaveValue(9))
    fireEvent.change(screen.getByLabelText(FIRST), { target: { value: '5' } })
    expect(screen.getByText('Mesas 5 a 8 já estão com Commander.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Começar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { players: 16, totalRounds: 4, firstTable: 5 } })
  })

  test('the last table may not go past the store: Começar torneio waits and says why', async () => {
    const state = makeState()
    dispatch = installFakeApi({ ...state, settings: { ...state.settings, storeCapacity: 20 } }).dispatch
    startFresh()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '16' } })
    fireEvent.change(screen.getByLabelText(FIRST), { target: { value: '5' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('A última mesa seria a 12, mas a loja tem 10 mesas (20 jogadores).')
    expect(screen.getByRole('button', { name: 'Começar torneio' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText(FIRST), { target: { value: '3' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Começar torneio' })).toBeEnabled()
  })

  test('more players than the store seats: it says to raise the capacity', async () => {
    const state = makeState()
    installFakeApi({ ...state, settings: { ...state.settings, storeCapacity: 20 } })
    startFresh()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '30' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('30 jogadores precisam de 15 mesas, mas a loja tem 10 (20 jogadores).')
    expect(screen.getByRole('button', { name: 'Começar torneio' })).toBeDisabled()
  })

  test('the map shows the store as it is: long tables of 6, left to right, numbered from the bottom', () => {
    startFresh()
    const longTables = screen.getAllByTestId('store-table')
    expect(longTables).toHaveLength(9)
    const names = (el: HTMLElement) => within(el).getAllByRole('button').map((b) => b.textContent)
    expect(names(longTables[0]!)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(names(longTables[8]!)).toEqual(['49', '50', '51', '52', '53', '54'])
  })

  test('clicking a table on the map makes it the first one', () => {
    const c = startFresh()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '16' } })
    fireEvent.click(screen.getByRole('button', { name: 'Começar na mesa 13' }))
    expect(screen.getByLabelText(FIRST)).toHaveValue(13)
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 13 a 20')
    fireEvent.click(screen.getByRole('button', { name: 'Começar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { players: 16, totalRounds: 4, firstTable: 13 } })
  })

  test('without a first table, Começar torneio waits', () => {
    startFresh()
    fireEvent.change(screen.getByLabelText(PLAYERS), { target: { value: '16' } })
    fireEvent.change(screen.getByLabelText(FIRST), { target: { value: '' } })
    expect(screen.getByText('Informe a primeira mesa.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Começar torneio' })).toBeDisabled()
  })
})

test.each([false, true])('with the registrations open, the list comes before the start (compact: %s)', async (compact) => {
  const c = makeChampionship({ name: 'Standard', registrationClosedAt: null })
  dispatch = installFakeApi(makeState({ championships: [c] })).dispatch
  render(<TimerControls championship={c} now={NOW} compact={compact} />)
  expect(screen.queryByRole('button', { name: /^Iniciar/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^Finalizar inscrições/ }))
  expect(await screen.findByRole('dialog', { name: 'Inscritos · Standard' })).toBeInTheDocument()
  expect(dispatch).not.toHaveBeenCalled()
})
