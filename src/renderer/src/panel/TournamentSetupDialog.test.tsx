import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { AppState, Championship } from '@shared/model'
import { NO_PRIZE } from '@shared/prize'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { TournamentSetupDialog } from './TournamentSetupDialog'

const NOW = 1_000_000
const PLAYERS = 'Quantos jogadores fizeram check-in?'
const FIRST = 'Primeira mesa'
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

async function open(c: Championship = makeChampionship({ name: 'Standard', registrationClosedAt: null }), over: Partial<AppState> = {}) {
  const state = makeState({ championships: [c], ...over })
  const { dispatch } = installFakeApi(state)
  const onClose = vi.fn()
  render(<TournamentSetupDialog championship={c} now={NOW} onClose={onClose} />)
  await screen.findByLabelText('Nome do jogador')
  return { c, dispatch, onClose }
}

/** Goes on without a list, to the rounds and tables, telling how many play. */
async function withPlayers(players: string, ...args: Parameters<typeof open>) {
  const opened = await open(...args)
  click('Continuar sem lista')
  type(PLAYERS, players)
  return opened
}

const people = {
  players: [
    { id: 'a', name: 'Ana Souza', phone: '', aliases: [] },
    { id: 'b', name: 'Bruno Lima', phone: '', aliases: [] }
  ],
  rosters: [{ id: 'c1', name: 'Standard', game: 'Magic', createdAt: NOW, fee: 20, entries: [{ playerId: 'a', paidAt: NOW }, { playerId: 'b', paidAt: null }] }]
}
const listed = () => makeChampionship({ id: 'c1', name: 'Standard', players: 2, registrationClosedAt: null })

describe('step by step', () => {
  test('names and payments, then tables, then prizes; the last one closes the registrations', async () => {
    const { dispatch, onClose } = await open(listed(), people)
    const current = () => screen.getByRole('list', { name: 'Etapas' }).querySelector('[aria-current="step"]')
    expect(current()).toHaveTextContent('Inscritos e pagamentos')
    expect(screen.getByText('2 inscritos · 1 pago · Entrada R$ 20')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Bruno Lima' })).getByRole('switch', { name: 'Pago' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'c1', playerId: 'b', paid: true })
    click('Continuar')
    expect(current()).toHaveTextContent('Rodadas e mesas')
    expect(screen.queryByLabelText(PLAYERS)).not.toBeInTheDocument()
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesa 1')
    click('Continuar')
    expect(current()).toHaveTextContent('Premiação')
    dispatch.mockClear()
    click('Finalizar inscrições')
    expect(dispatch.mock.calls).toEqual([
      [{ type: 'championship/update', id: 'c1', patch: { players: 2, totalRounds: 1, firstTable: 1 } }],
      [{ type: 'roster/close', id: 'c1' }]
    ])
    expect(onClose).toHaveBeenCalled()
  })

  test('Voltar and the steps already seen go back; the ones ahead wait', async () => {
    await open(listed(), people)
    expect(screen.getByRole('button', { name: /Premiação/ })).toBeDisabled()
    click('Continuar')
    click('Voltar')
    expect(screen.getByLabelText('Nome do jogador')).toBeInTheDocument()
    click(/Rodadas e mesas/)
    expect(screen.getByLabelText('Rodadas')).toBeInTheDocument()
  })

  test('without a list, the number of players is asked', async () => {
    const { c, dispatch } = await withPlayers('12')
    expect(screen.getByLabelText('Rodadas')).toHaveValue(4)
    click('Continuar')
    click('Finalizar inscrições')
    expect(dispatch.mock.calls).toEqual([
      [{ type: 'championship/update', id: c.id, patch: { players: 12, totalRounds: 4, firstTable: 1 } }],
      [{ type: 'roster/close', id: c.id }]
    ])
  })

  test('Pular mesas goes on with the rounds already planned', async () => {
    const { c, dispatch } = await open()
    click('Continuar sem lista')
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
    click('Pular mesas')
    click('Finalizar inscrições')
    expect(dispatch.mock.calls).toEqual([[{ type: 'roster/close', id: c.id }]])
  })
})

describe('rounds and tables', () => {
  const commander = () => makeChampionship({ id: 'cmd', name: 'Commander', players: 16, firstTable: 1, startedAt: NOW - 60_000 })

  test('rounds typed by the organizer win over the suggestion', async () => {
    await withPlayers('12')
    type('Rodadas', '5')
    type(PLAYERS, '13')
    expect(screen.getByLabelText('Rodadas')).toHaveValue(5)
  })

  test('a tournament set to begin at a later round never gets fewer rounds than that', async () => {
    await withPlayers('4', makeChampionship({ round: 3, registrationClosedAt: null }))
    expect(screen.getByLabelText('Rodadas')).toHaveValue(3)
  })

  test('the first table comes after the ones in use; running into them warns but does not block', async () => {
    const c = makeChampionship({ name: 'Standard', registrationClosedAt: null })
    await withPlayers('16', c, { championships: [c, commander()] })
    expect(screen.getByLabelText(FIRST)).toHaveValue(9)
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 9 a 16')
    type(FIRST, '5')
    expect(screen.getByText('Mesas 5 a 8 já estão com Commander.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled()
  })

  test('the last table may not go past the store, and it says why', async () => {
    const c = makeChampionship({ registrationClosedAt: null })
    await withPlayers('16', c, { settings: { ...makeState().settings, storeCapacity: 20 } })
    type(FIRST, '5')
    expect(screen.getByRole('alert')).toHaveTextContent('A última mesa seria a 12, mas a loja tem 10 mesas (20 jogadores).')
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
    type(PLAYERS, '30')
    expect(screen.getByRole('alert')).toHaveTextContent('30 jogadores precisam de 15 mesas, mas a loja tem 10 (20 jogadores).')
  })

  test('clicking a table on the map makes it the first one; without one, Continuar waits', async () => {
    await withPlayers('16')
    click('Começar na mesa 13')
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 13 a 20')
    type(FIRST, '')
    expect(screen.getByText('Informe a primeira mesa.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  })

  test('the map shows the store as it is: long tables of 6, left to right, numbered from the bottom', async () => {
    await withPlayers('16')
    const longTables = screen.getAllByTestId('store-table')
    expect(longTables).toHaveLength(9)
    const names = (el: HTMLElement) => within(el).getAllByRole('button').map((b) => b.textContent)
    expect(names(longTables[0]!)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(names(longTables[8]!)).toEqual(['49', '50', '51', '52', '53', '54'])
  })
})

describe('the prizes', () => {
  const prizeRows = () => within(screen.getByRole('list', { name: 'Premiação' })).getAllByRole('listitem').map((li) => li.textContent)

  test('12 players at R$ 20 share a R$ 240 pot, and it can be adjusted for this tournament', async () => {
    const { c, dispatch } = await withPlayers('12')
    click('Continuar')
    expect(screen.getByTestId('prize-pot')).toHaveTextContent('Pote R$ 240')
    expect(prizeRows()).toEqual(['1ºR$ 96', '2ºR$ 60', '3ºR$ 48', '4ºR$ 36'])
    type('Inscrição (R$)', '25')
    expect(prizeRows()[0]).toBe('1ºR$ 120')
    click('Finalizar inscrições')
    expect(dispatch).toHaveBeenCalledWith({
      type: 'championship/update',
      id: c.id,
      patch: { players: 12, totalRounds: 4, firstTable: 1, prize: { ...c.prize, entry: 25 } }
    })
  })

  test('a game without prize settings says so', async () => {
    await withPlayers('12', makeChampionship({ name: 'Lorcana', prize: NO_PRIZE, registrationClosedAt: null }))
    click('Continuar')
    expect(screen.getByText(/Sem premiação configurada/)).toBeInTheDocument()
  })
})
