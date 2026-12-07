import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Championship } from '@shared/model'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { PrizeDialog } from './PrizeDialog'

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
let writeText: ReturnType<typeof vi.fn>
beforeEach(() => {
  dispatch = installFakeApi(makeState()).dispatch
  writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
})

/** A Riftbound Standard with 7 players: R$ 35 entry, R$ 7 passed on, 20% to the store. */
const rift = (extra: Partial<Championship> = {}) =>
  makeChampionship({ name: 'Standard', image: 'logo:riftbound', players: 7, prize: { unit: 'money', entry: 35, passOn: 7, storePercent: 20, fixedPot: null }, ...extra })

const rows = () => within(screen.getByRole('list', { name: 'Premiação' })).getAllByRole('listitem').map((li) => li.textContent)

test('shows the prizes and where the entries went', () => {
  render(<PrizeDialog championship={rift()} onClose={vi.fn()} />)
  expect(screen.getByText('7 jogadores')).toBeInTheDocument()
  expect(rows()).toEqual(['1ºR$ 94', '2ºR$ 62'])
  expect(screen.getByTestId('prize-breakdown')).toHaveTextContent('Arrecadado R$ 245 · Repasse R$ 49 · Prêmios R$ 156 · Loja R$ 40')
})

test('Copiar puts the prizes in the clipboard, ready to paste in the group', async () => {
  render(<PrizeDialog championship={rift()} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Copiar' }))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('Premiação · Riftbound · Standard\n7 jogadores · pote R$ 156\n1º lugar: R$ 94\n2º lugar: R$ 62'))
})

test('the prize can be adjusted for this tournament and saved', () => {
  const c = rift()
  const onClose = vi.fn()
  render(<PrizeDialog championship={c} onClose={onClose} />)
  expect(screen.getByRole('button', { name: 'Salvar ajustes' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Pote fixo (R$)'), { target: { value: '300' } })
  expect(rows()).toEqual(['1ºR$ 150', '2ºR$ 90', '3ºR$ 60'])
  fireEvent.click(screen.getByRole('button', { name: 'Salvar ajustes' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { prize: { ...c.prize, fixedPot: 300 } } })
  expect(onClose).toHaveBeenCalled()
})

test('without the players there is nothing to share yet', () => {
  render(<PrizeDialog championship={rift({ players: null })} onClose={vi.fn()} />)
  expect(screen.getByText(/Informe quantos jogadores/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Copiar' })).toBeDisabled()
})
