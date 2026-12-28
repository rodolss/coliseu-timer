import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { installFakeApi, makeState } from '../test-utils'
import { PlayersPage } from './PlayersPage'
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

describe('Jogadores', () => {
  const rows = () => screen.getAllByRole('row').slice(1).map((r) => r.textContent)
  const called = { ...state, rosters: [...state.rosters, { ...roster('z', NOW, [{ playerId: 'a', paidAt: NOW }]), cancelledAt: NOW }] }

  test('everyone, also who paid it all: tournaments, spent, last time, owes and gets back', () => {
    render(<PlayersPage state={called} now={NOW} />)
    expect(rows()).toEqual(['Bruno2R$ 0há 7 diasR$ 40—', 'Ana1R$ 20há 7 dias—R$ 20'])
  })

  test('only who owes, or by another column', () => {
    render(<PlayersPage state={called} now={NOW} />)
    fireEvent.click(screen.getByRole('button', { name: 'Gastou' }))
    expect(rows()[0]).toMatch(/^Ana/)
    fireEvent.click(screen.getByRole('radio', { name: 'Devendo (1)' }))
    expect(rows()).toHaveLength(1)
    fireEvent.click(screen.getByRole('radio', { name: 'A receber (1)' }))
    expect(rows()[0]).toMatch(/^Ana/)
  })

  test('the search narrows by name', () => {
    render(<PlayersPage state={state} now={NOW} />)
    fireEvent.change(screen.getByLabelText('Buscar nome'), { target: { value: 'ana' } })
    expect(screen.queryByText('Bruno')).not.toBeInTheDocument()
  })

  test('in the history, paid is the same switch as on the lists', () => {
    render(<PlayersPage state={state} now={NOW} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Bruno' }))
    const dialog = screen.getByRole('dialog', { name: 'Bruno' })
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Pago: Magic, 03/12/2026' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'x', playerId: 'b', paid: true })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pagou tudo (R$ 40)' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'y', playerId: 'b', paid: true })
  })

  test('a payment marked by mistake is switched off; money of a tournament called off is given back', () => {
    render(<PlayersPage state={called} now={NOW} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Ana' }))
    const dialog = screen.getByRole('dialog', { name: 'Ana' })
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Pago: Magic, 03/12/2026' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'x', playerId: 'a', paid: false })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Devolvi o dinheiro' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'z', playerId: 'a', paid: false })
  })

  test('their details are edited from the history', () => {
    render(<PlayersPage state={state} now={NOW} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Bruno' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar cadastro' }))
    fireEvent.change(screen.getByLabelText('Telefone'), { target: { value: '99' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'player/update', id: 'b', name: 'Bruno', phone: '99', aliases: '' })
  })
})

describe('Relatórios', () => {
  test('the month by game, and the month before', () => {
    render(<ReportsPage state={state} now={NOW} />)
    expect(screen.getByRole('row', { name: /Magic/ })).toHaveTextContent('Magic22R$ 20')
    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByRole('row', { name: /Pokémon/ })).toHaveTextContent('Pokémon11R$ 0')
  })
})
