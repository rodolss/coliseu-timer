import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ARENA_MS, DRAW_ON_TV_MS } from '@shared/draw'
import type { Championship } from '@shared/model'
import { installFakeApi, makeChampionship, makeState, makeTv } from '../test-utils'
import { TvScreen } from '../views/TvView'
import { ChampionshipCard } from './ChampionshipCard'

const NOW = 1_000_000
const players = ['Ana Souza', 'Bruno Lima', 'Caio Prado'].map((name, i) => ({ id: `p${i}`, name, phone: '', aliases: [] }))
const setup = (partial: Partial<Championship> = {}, enrolled = players) => {
  const c = makeChampionship({ id: 'c', name: 'Standard', startedAt: NOW - 5000, ...partial })
  const state = makeState({ championships: [c], players, rosters: [{ id: 'c', name: 'Standard', game: 'Magic', createdAt: NOW, fee: 20, entries: enrolled.map((p) => ({ playerId: p.id, paidAt: null })) }] })
  return { c, state, fake: installFakeApi(state) }
}
const card = ({ c, state }: ReturnType<typeof setup>, now = NOW) => <ChampionshipCard state={state} championship={c} now={now} tvNames={['TV Entrada']} onEdit={vi.fn()} />
const draw = { winner: 'p1', at: NOW, until: NOW + DRAW_ON_TV_MS }

test('a tournament under way can draw one of its players', () => {
  const s = setup()
  render(card(s))
  fireEvent.click(screen.getByRole('button', { name: 'Sortear' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Sorteio entre os inscritos' }))
  expect(dialog.getByText(/3 participam do sorteio/)).toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Sortear' }))
  const cmd = s.fake.dispatch.mock.calls[0]![0]
  expect(cmd).toMatchObject({ type: 'draw/start', id: 'c' })
  expect(['p0', 'p1', 'p2']).toContain((cmd as { winner: string }).winner)
})

test('the card leaves the list on the TV to the share window', () => {
  render(card(setup()))
  expect(screen.queryByRole('button', { name: 'Mostrar inscritos na TV' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Compartilhar Conteúdo' }))
  expect(screen.getByRole('button', { name: 'Mostrar inscritos na TV' })).toBeEnabled()
})

test('there is no draw before it starts, nor without a list', () => {
  const { rerender } = render(card(setup({ startedAt: null })))
  expect(screen.queryByRole('button', { name: 'Sortear' })).not.toBeInTheDocument()
  rerender(card(setup({}, [])))
  expect(screen.queryByRole('button', { name: 'Sortear' })).not.toBeInTheDocument()
})

test('the name is told only when the arena is over', () => {
  const s = setup({ draw, drawn: ['p0', 'p1'] })
  const { rerender } = render(card(s))
  fireEvent.click(screen.getByRole('button', { name: 'Sortear' }))
  const dialog = screen.getByRole('dialog', { name: 'Sorteio entre os inscritos' })
  expect(dialog).toHaveTextContent('2 participam do sorteio')
  expect(dialog).not.toHaveTextContent('Bruno Lima')
  expect(within(dialog).getByRole('button', { name: 'Sorteando…' })).toBeDisabled()
  rerender(card(s, NOW + ARENA_MS))
  expect(dialog).toHaveTextContent('Este aqui venceu!Bruno Lima')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Sortear outro' }))
  expect(s.fake.dispatch).toHaveBeenCalledWith({ type: 'draw/start', id: 'c', winner: 'p2' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Colocar todos de novo' }))
  expect(s.fake.dispatch).toHaveBeenCalledWith({ type: 'draw/reset', id: 'c' })
})

test('on the TV the draw comes before everything, with the time in sight, and leaves by itself', () => {
  const { c, state } = setup({ draw, drawn: ['p1'], shares: [{ kind: 'roster' }] })
  const tv = makeTv({ slots: ['c'], shares: [{ kind: 'print', file: 'a.png', until: null }] })
  const show = (now: number) => <TvScreen tv={tv} championships={[c]} now={now} state={state} />
  const { rerender } = render(show(NOW + 1000))
  const board = screen.getByTestId('tv-draw')
  expect(board).toHaveTextContent('Sorteio · 3 jogadores na arena')
  expect(board).not.toHaveTextContent('Bruno Lima')
  expect(board).toHaveTextContent('Standard50:00')
  rerender(show(NOW + ARENA_MS))
  expect(screen.getByTestId('tv-draw')).toHaveTextContent('Este aqui venceu!Bruno Lima')
  rerender(show(NOW + DRAW_ON_TV_MS))
  expect(screen.getByTestId('tv-share')).toBeInTheDocument()
})
