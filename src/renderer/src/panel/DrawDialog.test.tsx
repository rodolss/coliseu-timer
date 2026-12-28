import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { newDraw } from '@shared/draw'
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
const MIN = 60_000
const draw = newDraw(['p0', 'p1', 'p2'], 'p1', 30 * MIN, NOW)

test('a tournament under way can draw one of its players', () => {
  const s = setup()
  render(card(s))
  fireEvent.click(screen.getByRole('button', { name: 'Sortear' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Sorteio entre os inscritos' }))
  expect(dialog.getByText(/3 participam do sorteio/)).toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Sortear' }))
  const cmd = s.fake.dispatch.mock.calls[0]![0]
  expect(cmd).toMatchObject({ type: 'draw/start', id: 'c', lengthMs: MIN })
  expect(['p0', 'p1', 'p2']).toContain((cmd as { winner: string }).winner)
})

test('the time until the winner is told is chosen: one of the usual, or any other', () => {
  const s = setup()
  render(card(s))
  fireEvent.click(screen.getByRole('button', { name: 'Sortear' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Sorteio entre os inscritos' }))
  expect(dialog.getByRole('radio', { name: '1 min' })).toBeChecked()
  fireEvent.click(dialog.getByRole('radio', { name: '30 min' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Sortear' }))
  expect(s.fake.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ lengthMs: 30 * MIN }))
  fireEvent.change(dialog.getByLabelText('Outro tempo, em minutos'), { target: { value: '25' } })
  expect(within(dialog.getByRole('radiogroup', { name: 'Tempo até sair o sorteado' })).queryByRole('radio', { checked: true })).not.toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Sortear' }))
  expect(s.fake.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ lengthMs: 25 * MIN }))
})

test('the draw is a battle, ships or chariots, as chosen; the TV shows it and says who won in its own words', () => {
  const s = setup()
  render(card(s))
  fireEvent.click(screen.getByRole('button', { name: 'Sortear' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Sorteio entre os inscritos' }))
  expect(dialog.getByRole('radio', { name: /Gladiadores/ })).toBeChecked()
  fireEvent.click(dialog.getByRole('radio', { name: /Batalha naval/ }))
  fireEvent.click(dialog.getByRole('button', { name: 'Sortear' }))
  expect(s.fake.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'draw/start', kind: 'naval' }))
})

test.each([
  ['naval', 'Naufragados', 'O capitão vencedor éBruno Lima'],
  ['race', 'Fora da corrida', 'O campeão da corrida éBruno Lima']
] as const)('%s on the TV: who is out, and the winner only at the end', (kind, out, told) => {
  const d = newDraw(['p0', 'p1', 'p2'], 'p1', MIN, NOW, kind)
  const s = setup({ draw: d, drawn: ['p1'] })
  const show = (now: number) => <TvScreen tv={makeTv({ slots: ['c'], shares: [{ kind: 'print', file: 'a.png', until: null }] })} championships={[s.c]} now={now} state={s.state} />
  const { rerender } = render(show(NOW + 40_000))
  expect(screen.getByTestId(`draw-${kind}`)).toHaveTextContent(out)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  rerender(show(NOW + MIN + 1000))
  expect(screen.getByRole('status')).toHaveTextContent(told)
})

test('the sounds have their own volume, also during the fight', () => {
  const s = setup({ draw, drawn: ['p1'] })
  render(card(s, NOW + MIN))
  fireEvent.click(screen.getByRole('button', { name: /^Sorteio/ }))
  fireEvent.change(screen.getByLabelText('Sons do sorteio: 70%'), { target: { value: '0' } })
  expect(s.fake.dispatch).toHaveBeenLastCalledWith({ type: 'settings/update', patch: { drawVolume: 0 } })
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

test('the name is told only when the time is up', () => {
  const s = setup({ draw, drawn: ['p0', 'p1'] })
  const { rerender } = render(card(s, NOW + 10 * MIN))
  // The card says how long is left, with the window closed.
  fireEvent.click(screen.getByRole('button', { name: 'Sorteio · 20:00' }))
  const dialog = screen.getByRole('dialog', { name: 'Sorteio entre os inscritos' })
  expect(dialog).toHaveTextContent('20:00')
  expect(dialog).not.toHaveTextContent('Bruno Lima')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Terminar agora' }))
  expect(s.fake.dispatch).toHaveBeenLastCalledWith({ type: 'draw/finish', id: 'c' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar sorteio' }))
  expect(s.fake.dispatch).toHaveBeenLastCalledWith({ type: 'draw/stop', id: 'c' })
  rerender(card(s, NOW + 30 * MIN))
  expect(dialog).toHaveTextContent('O gladiador vencedor éBruno Lima')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Sortear outro' }))
  expect(s.fake.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'draw/start', winner: 'p2' }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Colocar todos de novo' }))
  expect(s.fake.dispatch).toHaveBeenLastCalledWith({ type: 'draw/reset', id: 'c' })
})

test('on the TV the draw comes before everything, tells who is out, and leaves by itself', () => {
  const { c, state } = setup({ draw, drawn: ['p1'], shares: [{ kind: 'roster' }] })
  const nameOf = (id: string) => players.find((p) => p.id === id)!.name
  const tv = makeTv({ slots: ['c'], shares: [{ kind: 'print', file: 'a.png', until: null }] })
  const show = (now: number) => <TvScreen tv={tv} championships={[c]} now={now} state={state} />
  const { rerender } = render(show(NOW + 1000))
  const board = screen.getByTestId('tv-draw')
  expect(board).toHaveTextContent('Sorteio · 3 na arena29:59')
  expect(board).toHaveTextContent('Standard50:00')
  expect(board).not.toHaveTextContent('Eliminados')
  // Two leave in 30 minutes: the first about halfway.
  rerender(show(NOW + 16 * MIN))
  expect(board).toHaveTextContent('Sorteio · restam 2')
  expect(board).toHaveTextContent(`Eliminados${nameOf(draw.out[0]!)}`)
  expect(board).not.toHaveTextContent('Bruno Lima')
  rerender(show(NOW + 30 * MIN))
  expect(board).toHaveTextContent('O gladiador vencedor éBruno Lima')
  rerender(show(draw.until))
  expect(screen.getByTestId('tv-share')).toBeInTheDocument()
})
