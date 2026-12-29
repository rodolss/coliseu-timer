import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { RosterDialog } from './RosterDialog'

const NOW = new Date(2026, 11, 10, 14).getTime()
const champ = makeChampionship({ id: 'c1', name: 'Commander', players: 2, totalRounds: 4, registrationClosedAt: null })
const players = [
  { id: 'a', name: 'Ana Souza', phone: '', aliases: [] },
  { id: 'b', name: 'Bruno Lima', phone: '', aliases: [] }
]
const roster = { id: 'c1', name: 'Commander', game: 'Magic: The Gathering', createdAt: NOW, fee: 20, entries: [{ playerId: 'a', paidAt: NOW, signedUpAt: NOW }, { playerId: 'b', paidAt: null }] }
const old = { ...roster, id: 'old', createdAt: NOW - 7 * 86_400_000, entries: [{ playerId: 'b', paidAt: null }] }
const state = makeState({ championships: [champ], players, rosters: [roster, old] })

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
beforeEach(() => {
  dispatch = installFakeApi(state).dispatch
})
const open = () => render(<RosterDialog id="c1" state={state} now={NOW} onClose={vi.fn()} />)
const row = (name: string) => within(screen.getByRole('listitem', { name }))

describe('the list of a tournament', () => {
  test('counts who is registered and paid, and what came in', () => {
    open()
    expect(screen.getByTestId('roster-summary')).toHaveTextContent('2 inscritos · 1 pago · 1 no app · Entrada R$ 20')
  })

  test('names are always in alphabetical order, whoever came first and whatever the accents', () => {
    const people = ['Érica', 'bruno', 'Zeca', 'Ana', 'Eva'].map((name, i) => ({ id: `n${i}`, name, phone: '', aliases: [] }))
    const list = { ...roster, entries: people.map((p) => ({ playerId: p.id, paidAt: null })) }
    render(<RosterDialog id="c1" state={{ ...state, players: people, rosters: [list] }} now={NOW} onClose={vi.fn()} />)
    expect(screen.getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(['Ana', 'bruno', 'Érica', 'Eva', 'Zeca'])
  })

  test('one switch marks and unmarks the payment', () => {
    open()
    expect(row('Bruno Lima').getByRole('switch', { name: 'Pago' })).not.toBeChecked()
    fireEvent.click(row('Bruno Lima').getByRole('switch', { name: 'Pago' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'c1', playerId: 'b', paid: true })
    expect(row('Ana Souza').getByRole('switch', { name: 'Pago' })).toBeChecked()
    fireEvent.click(row('Ana Souza').getByRole('switch', { name: 'Pago' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'c1', playerId: 'a', paid: false })
  })

  test('another switch marks who already signed up in the official app', () => {
    open()
    expect(row('Bruno Lima').getByRole('switch', { name: 'Inscrito no app' })).not.toBeChecked()
    fireEvent.click(row('Bruno Lima').getByRole('switch', { name: 'Inscrito no app' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/signup', id: 'c1', playerId: 'b', signedUp: true })
    expect(row('Ana Souza').getByRole('switch', { name: 'Inscrito no app' })).toBeChecked()
    fireEvent.click(row('Ana Souza').getByRole('switch', { name: 'Inscrito no app' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/signup', id: 'c1', playerId: 'a', signedUp: false })
  })

  test('says who owes from before, and clears it right there', () => {
    open()
    const debt = row('Bruno Lima').getByRole('button', { name: /deve R\$ 20 de 03\/12/ })
    fireEvent.click(debt)
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'old', playerId: 'b', paid: true })
  })

  test('adds a typed name, and pasted names after showing them', () => {
    open()
    const input = screen.getByLabelText('Nome do jogador')
    fireEvent.change(input, { target: { value: 'Caio Reis' } })
    fireEvent.submit(input.closest('form')!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/add', id: 'c1', people: [{ name: 'Caio Reis' }] })
    fireEvent.click(screen.getByRole('button', { name: 'Colar lista' }))
    fireEvent.change(screen.getByLabelText('Lista copiada do site'), { target: { value: '1. Duda\n2. Edu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar 2 nomes' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/add', id: 'c1', people: [{ name: 'Duda' }, { name: 'Edu' }] })
  })

  test('removes who gave up, and offers the rounds the count asks for', () => {
    open()
    fireEvent.click(row('Ana Souza').getByRole('button', { name: 'Remover Ana Souza' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/remove', id: 'c1', playerId: 'a' })
    fireEvent.click(screen.getByRole('button', { name: 'Usar 1 rodada' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: 'c1', patch: { totalRounds: 1 } })
  })
})

describe('the store is full', () => {
  const show = (storeCapacity: number) => render(<RosterDialog id="c1" state={{ ...state, settings: { ...state.settings, storeCapacity } }} now={NOW} onClose={vi.fn()} />)

  test('nobody else gets in, and it says why', () => {
    show(2)
    expect(screen.getByRole('alert')).toHaveTextContent('Lista cheia: a loja comporta 2 jogadores')
    expect(screen.getByLabelText('Nome do jogador')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Colar lista' })).toBeDisabled()
    expect(screen.getByLabelText('Arquivo do TOM')).toBeDisabled()
  })

  test('a pasted list that does not fit names who stays out before adding', () => {
    show(3)
    fireEvent.click(screen.getByRole('button', { name: 'Colar lista' }))
    fireEvent.change(screen.getByLabelText('Lista copiada do site'), { target: { value: 'Duda\nEdu\nFabi' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Não cabem na loja (3 jogadores): Edu, Fabi')
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar 1 nome' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/add', id: 'c1', people: [{ name: 'Duda' }] })
    // Still there after adding: nobody is dropped in silence.
    expect(screen.getByRole('alert')).toHaveTextContent('Edu, Fabi')
  })
})

describe('closing the registrations', () => {
  const show = (over: object) => {
    const onClose = vi.fn()
    render(<RosterDialog id="c1" state={{ ...state, championships: [{ ...champ, ...over }] }} now={NOW} onClose={onClose} />)
    return onClose
  }

  test('closed: names are locked, payments are not, and they can be reopened', () => {
    const onClose = show({ registrationClosedAt: NOW })
    expect(screen.queryByLabelText('Nome do jogador')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover Ana Souza' })).not.toBeInTheDocument()
    expect(row('Bruno Lima').getByRole('switch', { name: 'Pago' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir inscrições' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/reopen', id: 'c1' })
    // Back to the steps, from the card.
    expect(onClose).toHaveBeenCalled()
  })

  test('once started, late players still get in', () => {
    show({ registrationClosedAt: NOW, startedAt: NOW })
    expect(screen.getByLabelText('Nome do jogador')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reabrir inscrições' })).not.toBeInTheDocument()
  })
})
