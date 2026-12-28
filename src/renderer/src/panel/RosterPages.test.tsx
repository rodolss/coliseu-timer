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
  test('one line for each person: what they owe and what they get back', () => {
    const called = { ...roster('z', NOW, [{ playerId: 'a', paidAt: NOW }, { playerId: 'b', paidAt: NOW }]), cancelledAt: NOW }
    render(<PendingPage state={{ ...state, rosters: [...state.rosters, called] }} now={NOW} />)
    expect(screen.getByText('2 pessoas · R$ 40 devidos à loja · R$ 40 a devolver')).toBeInTheDocument()
    expect(screen.getAllByRole('row').slice(1).map((r) => r.textContent)).toEqual(['BrunoR$ 40R$ 20', 'Ana—R$ 20'])
    expect(screen.queryByRole('button', { name: 'Pago' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Ana' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Ana' })).getByRole('button', { name: 'Devolvido' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'z', playerId: 'a', paid: false })
  })

  test('the icon opens the whole history, where it is paid', () => {
    render(<PendingPage state={state} now={NOW} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Bruno' }))
    const dialog = screen.getByRole('dialog', { name: 'Bruno' })
    expect(within(dialog).getByText('Pokémon')).toBeInTheDocument()
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Pago' })[0]!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'x', playerId: 'b', paid: true })
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pagos' }))
    expect(within(dialog).getByText('Nada por aqui.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pagou tudo (R$ 40)' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'y', playerId: 'b', paid: true })
  })

  test('the search narrows by name', () => {
    render(<PendingPage state={state} now={NOW} />)
    fireEvent.change(screen.getByLabelText('Buscar nome'), { target: { value: 'ana' } })
    expect(screen.queryByText('Bruno')).not.toBeInTheDocument()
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
