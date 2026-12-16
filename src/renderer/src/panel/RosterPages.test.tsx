import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { installFakeApi, makeState } from '../test-utils'
import { PendingPage } from './PendingPage'
import { ReportsPage } from './ReportsPage'

const NOW = new Date(2026, 11, 10, 14).getTime()
const DAY = 86_400_000
const players = [
  { id: 'a', name: 'Ana', phone: '', aliases: [] },
  { id: 'b', name: 'Bruno', phone: '', aliases: [] }
]
const roster = (id: string, createdAt: number, entries: { playerId: string; paidAt: number | null }[], game = 'Magic') => ({ id, name: 'Commander', game, createdAt, fee: 20, entries })
const state = makeState({
  players,
  rosters: [roster('x', NOW - 7 * DAY, [{ playerId: 'a', paidAt: NOW }, { playerId: 'b', paidAt: null }]), roster('y', NOW - 20 * DAY, [{ playerId: 'b', paidAt: null }], 'Pokémon')]
})

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
beforeEach(() => {
  dispatch = installFakeApi(state).dispatch
})

describe('Pendências', () => {
  test('each person once, with the total and each tournament to pay', () => {
    render(<PendingPage state={state} now={NOW} />)
    expect(screen.getByText('1 pessoa · R$ 40 a receber')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Bruno' })).getAllByRole('button', { name: 'Pago' })[0]!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'x', playerId: 'b', paid: true })
  })

  test('the search narrows by name', () => {
    render(<PendingPage state={state} now={NOW} />)
    fireEvent.change(screen.getByLabelText('Buscar nome'), { target: { value: 'ana' } })
    expect(screen.queryByRole('listitem', { name: 'Bruno' })).not.toBeInTheDocument()
  })
})

describe('Relatórios', () => {
  test('the month by game, and the month before', () => {
    render(<ReportsPage state={state} now={NOW} />)
    expect(screen.getByRole('row', { name: /Magic/ })).toHaveTextContent('Magic22R$ 20')
    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByRole('row', { name: /Pokémon/ })).toHaveTextContent('Pokémon11R$ 0')
  })

  test('the players, and their details are edited there', () => {
    render(<ReportsPage state={state} now={NOW} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Jogadores' }))
    expect(screen.getByRole('row', { name: /Bruno/ })).toHaveTextContent('2')
    fireEvent.click(screen.getByRole('button', { name: 'Editar Bruno' }))
    fireEvent.change(screen.getByLabelText('Telefone'), { target: { value: '99' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'player/update', id: 'b', name: 'Bruno', phone: '99', aliases: '' })
  })
})
