import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { installFakeApi, makeState } from '../test-utils'
import { PlayersPage } from './PlayersPage'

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
  const rows = (table: string) => within(screen.getByRole('region', { name: table })).getAllByRole('row').slice(1).map((r) => r.textContent)
  const everyone = () => fireEvent.click(screen.getByRole('button', { name: /^Ver mais/ }))
  const called = { ...state, rosters: [...state.rosters, { ...roster('z', NOW, [{ playerId: 'a', paidAt: NOW }]), cancelledAt: NOW }] }

  test('only who owes is listed, and the others come with "Ver mais"', () => {
    render(<PlayersPage state={called} now={NOW} />)
    expect(rows('Devendo')).toEqual(['BrunoR$ 402há 7 dias'])
    expect(screen.queryByRole('region', { name: 'Todos os jogadores' })).not.toBeInTheDocument()
    everyone()
    expect(rows('Todos os jogadores')).toEqual(['Bruno2R$ 0há 7 diasR$ 40—', 'Ana1R$ 20há 7 dias—R$ 20'])
    fireEvent.click(screen.getByRole('button', { name: 'Ver menos' }))
    expect(screen.queryByRole('region', { name: 'Todos os jogadores' })).not.toBeInTheDocument()
  })

  test('all of them by another column, or only who gets money back', () => {
    render(<PlayersPage state={called} now={NOW} />)
    everyone()
    fireEvent.click(screen.getByRole('button', { name: 'Gastou' }))
    expect(rows('Todos os jogadores')[0]).toMatch(/^Ana/)
    fireEvent.click(screen.getByRole('radio', { name: 'A receber (1)' }))
    expect(rows('Todos os jogadores')).toHaveLength(1)
  })

  test('the search narrows by name', () => {
    render(<PlayersPage state={state} now={NOW} />)
    everyone()
    fireEvent.change(screen.getByLabelText('Buscar nome'), { target: { value: 'ana' } })
    expect(rows('Todos os jogadores')).toHaveLength(1)
  })

  test('beside them, who spent and came the most, at most ten, and the new ones by month', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `Pessoa ${String(i).padStart(2, '0')}`, phone: '', aliases: [] }))
    const many = makeState({ players: crowd, rosters: [roster('1', NOW - DAY, crowd.map((p) => ({ playerId: p.id, paidAt: NOW }))), roster('2', NOW - 40 * DAY, [{ playerId: 'p5', paidAt: NOW }])] })
    render(<PlayersPage state={many} now={NOW} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Todo o período' }))
    const spent = within(screen.getByRole('region', { name: 'Quem mais gastou' })).getAllByRole('listitem')
    expect(spent).toHaveLength(10)
    expect(spent[0]).toHaveTextContent('1ºPessoa 05R$ 40')
    expect(screen.getByRole('region', { name: 'Quem mais participa' })).toHaveTextContent('1ºPessoa 052 torneios')
    expect(screen.getByRole('img', { name: /out: 1, nov: 0, dez: 11|nov: 1, dez: 11/ })).toBeInTheDocument()
    expect(screen.getByText('Ninguém devendo.')).toBeInTheDocument()
  })

  test('the period changes who came and spent, never who owes', () => {
    render(<PlayersPage state={state} now={NOW + 22 * DAY} />)
    const rank = () => screen.getByRole('region', { name: 'Quem mais participa' })
    // It opens on the last 30 days.
    expect(screen.getByRole('radio', { name: '30 dias' })).toBeChecked()
    expect(rank()).toHaveTextContent('Bruno1 torneio')
    fireEvent.click(screen.getByRole('radio', { name: 'Todo o período' }))
    expect(rank()).toHaveTextContent('1ºBruno2 torneios')
    expect(rows('Devendo')[0]).toMatch(/^BrunoR\$ 402/)
  })

  test('nobody came in the period: the ranks say so', () => {
    render(<PlayersPage state={state} now={NOW + 60 * DAY} />)
    fireEvent.click(screen.getByRole('radio', { name: '30 dias' }))
    expect(screen.getByText('Jogadores que vieram').nextSibling).toHaveTextContent('0')
    expect(screen.getAllByText('Ninguém neste período.')).toHaveLength(2)
    expect(rows('Devendo')).toHaveLength(1)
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
    everyone()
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
