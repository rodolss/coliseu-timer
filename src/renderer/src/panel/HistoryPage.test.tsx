import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import type { AppState, TournamentRecord } from '@shared/model'
import { installFakeApi, makeState } from '../test-utils'
import { HistoryPage, historyStats } from './HistoryPage'

const NOW = new Date(2026, 11, 15, 20, 0).getTime() // 15 Dec 2026
const at = (month: number, day: number, h: number) => new Date(2026, month, day, h).getTime()
const record = (id: string, game: string, name: string, month: number, day: number, hours: number): TournamentRecord => ({
  id,
  name,
  game,
  rounds: 4,
  startedAt: at(month, day, 14),
  endedAt: at(month, day, 14) + hours * 3_600_000,
  durationMs: hours * 3_600_000,
  players: null
})

const history = [
  record('r1', 'magic', 'Commander', 10, 20, 4),
  record('r2', 'magic', 'Standard', 11, 5, 3),
  record('r3', 'pokemon', 'Standard', 11, 12, 2)
]

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
let state: AppState
beforeEach(() => {
  state = makeState({ history })
  dispatch = installFakeApi(state).dispatch
})

test('the numbers a store owner asks about', () => {
  const stats = historyStats(history, NOW)
  expect(stats.total).toBe(3)
  expect(stats.thisMonth).toBe(2)
  expect(stats.averageMs).toBe(3 * 3_600_000)
  expect(stats.top).toMatchObject({ game: 'magic', count: 2 })
})

test('the page shows the totals, the games and the list, newest first', () => {
  render(<HistoryPage state={state} now={NOW} />)
  expect(screen.getByText('Torneios encerrados').nextSibling).toHaveTextContent('3')
  expect(screen.getByText('Este mês').nextSibling).toHaveTextContent('2')
  const rows = screen.getAllByTestId('history-row').map((r) => r.textContent)
  expect(rows[0]).toContain('12/12/2026')
  expect(rows).toHaveLength(3)
})

test('the list can be filtered by game', () => {
  render(<HistoryPage state={state} now={NOW} />)
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Filtrar por jogo' })).getByRole('radio', { name: 'Pokémon TCG' }))
  expect(screen.getAllByTestId('history-row')).toHaveLength(1)
})

test('a tournament is deleted from the history after a confirmation', () => {
  render(<HistoryPage state={state} now={NOW} />)
  fireEvent.click(screen.getByRole('button', { name: 'Excluir Commander de 20/11/2026' }))
  expect(dispatch).not.toHaveBeenCalled()
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'history/remove', id: 'r1' })
})

test('with no tournament ended yet it says how the list fills up', () => {
  render(<HistoryPage state={makeState()} now={NOW} />)
  expect(screen.getByText('Nenhum torneio encerrado ainda')).toBeInTheDocument()
})

test('a tournament whose players were told shows them in the list', () => {
  const withPlayers = makeState({ history: [{ ...record('r9', 'magic', 'Modern', 11, 20, 3), players: 12 }, record('r8', 'magic', 'Legacy', 11, 19, 3)] })
  render(<HistoryPage state={withPlayers} now={NOW} />)
  const rows = screen.getAllByTestId('history-row').map((r) => r.textContent)
  expect(rows[0]).toContain('12 jogadores')
  expect(rows[1]).not.toContain('jogador')
})
