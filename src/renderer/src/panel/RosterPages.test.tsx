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

  test('each tournament says its game, and the name opens the whole history', () => {
    render(<PendingPage state={state} now={NOW} />)
    expect(screen.getByText('Pokémon · Commander')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Bruno' }))
    const dialog = screen.getByRole('dialog', { name: 'Bruno' })
    expect(within(dialog).getAllByRole('row')).toHaveLength(3)
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pagos' }))
    expect(within(dialog).getByText('Nada por aqui.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pagou tudo (R$ 40)' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'y', playerId: 'b', paid: true })
  })

  test('who paid a tournament called off waits for the money back', () => {
    render(<PendingPage state={{ ...state, rosters: [{ ...state.rosters[0]!, cancelledAt: NOW }] }} now={NOW} />)
    fireEvent.click(within(screen.getByRole('region', { name: 'A devolver' })).getByRole('button', { name: 'Devolvido' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'x', playerId: 'a', paid: false })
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
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Ana' }))
    expect(screen.getByRole('dialog', { name: 'Ana' })).toHaveTextContent('Paga no dia0 de 1 vezes')
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar Bruno' }))
    fireEvent.change(screen.getByLabelText('Telefone'), { target: { value: '99' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'player/update', id: 'b', name: 'Bruno', phone: '99', aliases: '' })
  })
})
