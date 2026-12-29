import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { AppState, Championship } from '@shared/model'
import { NO_PRIZE } from '@shared/prize'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { TournamentSetupDialog } from './TournamentSetupDialog'

const NOW = 1_000_000
const FEE = 'Taxa de inscrição (R$)'
const PLAYERS = 'Quantos jogadores fizeram check-in?'
const FIRST = 'Primeira mesa'
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

async function open(c: Championship = makeChampionship({ name: 'Standard', registrationClosedAt: null }), over: Partial<AppState> = {}) {
  const state = makeState({ championships: [c], ...over })
  const { dispatch } = installFakeApi(state)
  const onClose = vi.fn()
  render(<TournamentSetupDialog championship={c} now={NOW} onClose={onClose} />)
  // The state comes a moment later.
  await act(async () => undefined)
  return { c, dispatch, onClose }
}

/** Goes on without a list, to the rounds and tables, telling how many play. */
async function withPlayers(players: string, ...args: Parameters<typeof open>) {
  const opened = await open(...args)
  click('Continuar')
  click('Continuar')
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

const current = () => screen.getByRole('list', { name: 'Etapas' }).querySelector('[aria-current="step"]')

describe('step by step', () => {
  test('the fee and the prizes, the tables, the names and payments, then the rounds; the last one closes the registrations', async () => {
    const { c, dispatch, onClose } = await open()
    expect(current()).toHaveTextContent('Taxa e premiação')
    click('Continuar')
    expect(current()).toHaveTextContent('Mesas')
    expect(screen.getByLabelText(FIRST)).toHaveValue(1)
    click('Continuar')
    expect(current()).toHaveTextContent('Inscritos e pagamentos')
    click('Continuar sem lista')
    expect(current()).toHaveTextContent('Rodadas')
    type(PLAYERS, '12')
    expect(screen.getByLabelText('Rodadas')).toHaveValue(4)
    click('Finalizar inscrições')
    expect(dispatch.mock.calls).toEqual([
      [{ type: 'championship/update', id: c.id, patch: { firstTable: 1 } }],
      [{ type: 'championship/update', id: c.id, patch: { players: 12, totalRounds: 4, firstTable: 1 } }],
      [{ type: 'roster/close', id: c.id }]
    ])
    expect(onClose).toHaveBeenCalled()
  })

  test('with names already on the list, it opens on them', async () => {
    const { dispatch } = await open(listed(), people)
    expect(current()).toHaveTextContent('Inscritos e pagamentos')
    expect(screen.getByText('2 inscritos · 1 pago · 0 no app')).toBeInTheDocument()
    expect(screen.getByText('Entrada R$ 20')).toBeInTheDocument()
    // The pot and the prizes stay beside the names.
    const pot = within(screen.getByRole('complementary', { name: 'Pote e premiação' }))
    expect(pot.getByTestId('prize-pot')).toHaveTextContent('Pote R$ 40')
    expect(pot.getByRole('list', { name: 'Premiação' })).toHaveTextContent('1ºR$ 40')
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Bruno Lima' })).getByRole('switch', { name: 'Pago' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/pay', id: 'c1', playerId: 'b', paid: true })
    click('Continuar')
    expect(screen.queryByLabelText(PLAYERS)).not.toBeInTheDocument()
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesa 1')
  })

  test('Voltar and the steps already seen go back; the ones ahead wait', async () => {
    await open()
    expect(screen.getByRole('button', { name: /Rodadas/ })).toBeDisabled()
    click('Continuar')
    click('Voltar')
    expect(screen.getByLabelText(FEE)).toBeInTheDocument()
    click(/Mesas/)
    expect(screen.getByLabelText(FIRST)).toBeInTheDocument()
  })

  test('Finalizar sem mesas goes on with the rounds already planned', async () => {
    const { c, dispatch } = await open()
    click('Continuar')
    type(FIRST, '')
    click('Continuar')
    click('Continuar sem lista')
    expect(screen.getByRole('button', { name: 'Finalizar inscrições' })).toBeDisabled()
    click('Finalizar sem mesas')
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
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 9 a 16')
    click('Começar na mesa 5')
    expect(screen.getByText('Mesas 5 a 8 já estão com Commander.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finalizar inscrições' })).toBeEnabled()
  })

  test('the last table may not go past the store, and it says why', async () => {
    const c = makeChampionship({ registrationClosedAt: null })
    await withPlayers('16', c, { settings: { ...makeState().settings, storeCapacity: 20 } })
    click('Começar na mesa 5')
    expect(screen.getByRole('alert')).toHaveTextContent('A última mesa seria a 12, mas a loja tem 10 mesas (20 jogadores).')
    expect(screen.getByRole('button', { name: 'Finalizar inscrições' })).toBeDisabled()
    type(PLAYERS, '30')
    expect(screen.getByRole('alert')).toHaveTextContent('30 jogadores precisam de 15 mesas, mas a loja tem 10 (20 jogadores).')
  })

  test('the tables are told right after the fee, on the field or on the map, and kept for the TV', async () => {
    const { c, dispatch } = await open()
    click('Continuar')
    click('Começar na mesa 13')
    expect(screen.getByLabelText(FIRST)).toHaveValue(13)
    expect(screen.getByText('A partir da mesa 13')).toBeInTheDocument()
    click('Continuar')
    expect(dispatch.mock.calls).toEqual([[{ type: 'championship/update', id: c.id, patch: { firstTable: 13 } }]])
    click('Continuar sem lista')
    type(PLAYERS, '16')
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 13 a 20')
  })

  test('left empty, the tables wait until one is picked at the end', async () => {
    await open()
    click('Continuar')
    type(FIRST, '')
    click('Continuar')
    click('Continuar sem lista')
    type(PLAYERS, '16')
    expect(screen.getByText('Informe a primeira mesa.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finalizar inscrições' })).toBeDisabled()
    click('Começar na mesa 13')
    expect(screen.getByTestId('tables-range')).toHaveTextContent('Mesas 13 a 20')
    expect(screen.getByRole('button', { name: 'Finalizar inscrições' })).toBeEnabled()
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

describe('the fee and the prizes', () => {
  test('the first step asks the fee and what the prize is, and keeps the fee for the payments and the prizes', async () => {
    const { c, dispatch } = await open()
    expect(screen.getByLabelText(FEE)).toHaveValue(20)
    expect(screen.getByRole('radio', { name: 'Reais' })).toBeChecked()
    expect(screen.queryByTestId('prize-pot')).not.toBeInTheDocument()
    type(FEE, '25')
    click('Continuar')
    expect(dispatch.mock.calls).toEqual([
      [{ type: 'championship/update', id: c.id, patch: { prize: { ...c.prize, entry: 25 } } }],
      [{ type: 'roster/fee', id: c.id, fee: 25 }]
    ])
  })

  test('Enter goes on; closing the window keeps what was typed', async () => {
    const { c, dispatch, onClose } = await open()
    type(FEE, '25')
    fireEvent.submit(screen.getByLabelText(FEE).closest('form')!)
    expect(screen.getByLabelText(FIRST)).toBeInTheDocument()
    click('Voltar')
    dispatch.mockClear()
    type(FEE, '30')
    click('Fechar janela')
    expect(dispatch).toHaveBeenCalledWith({ type: 'roster/fee', id: c.id, fee: 30 })
    expect(onClose).toHaveBeenCalled()
  })

  test('the names step only shows how what came in is shared out, following the first step', async () => {
    const { c, dispatch } = await open(listed(), people)
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Parte da loja (%)')).not.toBeInTheDocument()
    click(/Taxa e premiação/)
    type('Parte da loja (%)', '50')
    click('Continuar')
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: 'c1', patch: { prize: { ...c.prize, storePercent: 50 } } })
    click('Continuar')
    const pot = within(screen.getByRole('complementary', { name: 'Pote e premiação' }))
    expect(pot.getByTestId('prize-pot')).toHaveTextContent('Pote R$ 20')
    expect(pot.getByText('Loja R$ 20')).toBeInTheDocument()
  })

  test('a tournament without prizes still has a fee', async () => {
    const { c, dispatch } = await open(makeChampionship({ name: 'Lorcana', prize: NO_PRIZE, registrationClosedAt: null }))
    expect(screen.getByRole('radio', { name: 'Sem prêmio' })).toBeChecked()
    type(FEE, '25')
    click('Continuar')
    click('Continuar')
    expect(screen.getByText('Este torneio não tem premiação.')).toBeInTheDocument()
    expect(dispatch.mock.calls[0]).toEqual([{ type: 'roster/fee', id: c.id, fee: 25 }])
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ patch: expect.objectContaining({ prize: expect.anything() }) }))
  })

  test('a prize in reais chosen before the fee follows the fee typed after it', async () => {
    const { c, dispatch } = await open(makeChampionship({ name: 'Lorcana', prize: NO_PRIZE, registrationClosedAt: null }))
    fireEvent.click(screen.getByRole('radio', { name: 'Reais' }))
    type(FEE, '25')
    click('Continuar')
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { prize: { ...NO_PRIZE, unit: 'money', entry: 25 } } })
  })

  test('prizes in boosters keep the fee in reais apart', async () => {
    const { c, dispatch } = await open(listed(), people)
    click(/Taxa e premiação/)
    fireEvent.click(screen.getByRole('radio', { name: 'Boosters' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Por jogador' }))
    type('Boosters por jogador', '2')
    expect(screen.getByLabelText(FEE)).toHaveValue(20)
    click('Continuar')
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: 'c1', patch: { prize: { ...c.prize, unit: 'boosters', entry: 2 } } })
    click('Continuar')
    expect(screen.getByTestId('prize-pot')).toHaveTextContent('Pote 4 boosters')
  })

  test('trying boosters and going back to reais changes nothing', async () => {
    const c = makeChampionship({ name: 'Standard', registrationClosedAt: null })
    const { dispatch } = await open({ ...c, prize: { ...c.prize, passOn: 5 } })
    fireEvent.click(screen.getByRole('radio', { name: 'Boosters' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Reais' }))
    expect(screen.getByLabelText('Repasse por jogador (R$)')).toHaveValue(5)
    click('Continuar')
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('boosters without how many say what is missing', async () => {
    await open()
    fireEvent.click(screen.getByRole('radio', { name: 'Boosters' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Por jogador' }))
    click('Continuar')
    click('Continuar')
    expect(screen.getByText('Informe os boosters por jogador na etapa 1 para calcular os prêmios.')).toBeInTheDocument()
  })

  test('boosters by value: several kinds, each with its price, follow the fee and what came in', async () => {
    const { dispatch } = await open(listed(), people)
    click(/Taxa e premiação/)
    fireEvent.click(screen.getByRole('radio', { name: 'Boosters' }))
    expect(screen.getByRole('radio', { name: 'Pelo valor' })).toBeChecked()
    type('Nome do booster 1', 'Play')
    type('Preço do booster 1 (R$)', '18')
    click('Adicionar booster 1')
    type('Nome do booster 2', 'Set')
    type('Preço do booster 2 (R$)', '10')
    type(FEE, '25')
    // R$ 50, half for each kind: the cheaper comes in greater number.
    expect(screen.getByTestId('packs-result')).toHaveTextContent('R$ 50 = 1 Play + 3 Set')
    expect(screen.getByTestId('packs-result')).toHaveTextContent('Sobram R$ 2 para a loja')
    fireEvent.click(screen.getByRole('radio', { name: 'Para cima' }))
    expect(screen.getByTestId('packs-result')).toHaveTextContent('2 Play + 2 Set')
    expect(screen.getByTestId('packs-result')).toHaveTextContent('A loja completa R$ 6')
    type(FEE, '30')
    expect(screen.getByTestId('packs-result')).toHaveTextContent('R$ 60 = 2 Play + 3 Set')
    expect(screen.getByTestId('packs-result')).toHaveTextContent('A loja completa R$ 6')
    type(FEE, '25')
    click('Continuar')
    const prize = { unit: 'boosters', entry: 25, passOn: 0, storePercent: 0, fixedPot: null, places: 'third', packs: { kinds: [{ name: 'Play', price: 18 }, { name: 'Set', price: 10 }], round: 'up' } }
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: 'c1', patch: { prize } })
    click('Continuar')
    expect(screen.getByTestId('prize-pot')).toHaveTextContent('Pote 4 boosters')
    expect(screen.getByRole('list', { name: 'Premiação' })).toHaveTextContent('1º2× Play · 2× SetR$ 56')
  })

  test('a kind of booster can be taken out; without a price it says what is missing', async () => {
    await open(listed(), people)
    click(/Taxa e premiação/)
    fireEvent.click(screen.getByRole('radio', { name: 'Boosters' }))
    // The "+" of the last line turns into its "×", and a new line opens, ready to type.
    expect(screen.queryByRole('button', { name: 'Remover booster 1' })).not.toBeInTheDocument()
    // The "+" only comes once the line has both its name and its price.
    const plus = (n: number) => screen.queryByRole('button', { name: `Adicionar booster ${n}` })
    expect(plus(1)).not.toBeInTheDocument()
    type('Preço do booster 1 (R$)', '18')
    expect(plus(1)).not.toBeInTheDocument()
    type('Nome do booster 1', 'Play')
    const button = screen.getByRole('button', { name: 'Adicionar booster 1' })
    expect(button).toHaveTextContent('+')
    fireEvent.click(button)
    expect(screen.getByRole('button', { name: 'Remover booster 1' })).toHaveTextContent('×')
    expect(screen.getByLabelText('Nome do booster 2')).toHaveFocus()
    expect(plus(2)).not.toBeInTheDocument()
    // The line just opened can be given up, empty or filled, and the "+" goes back to the one above.
    click('Remover booster 2')
    expect(screen.queryByLabelText('Nome do booster 2')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Preço do booster 1 (R$)')).toHaveValue(18)
    click('Adicionar booster 1')
    type('Preço do booster 2 (R$)', '10')
    click('Remover booster 2')
    expect(screen.queryByLabelText('Nome do booster 2')).not.toBeInTheDocument()
    // The only line stays.
    expect(screen.queryByRole('button', { name: 'Remover booster 1' })).not.toBeInTheDocument()
    click('Adicionar booster 1')
    // The second click of a double click does not take the line away.
    fireEvent.click(screen.getByRole('button', { name: 'Remover booster 1' }), { detail: 2 })
    expect(screen.getByLabelText('Nome do booster 2')).toBeInTheDocument()
    click('Remover booster 1')
    expect(screen.queryByLabelText('Nome do booster 2')).not.toBeInTheDocument()
    click('Continuar')
    click('Continuar')
    expect(screen.getByText('Informe o preço dos boosters na etapa 1 para calcular os prêmios.')).toBeInTheDocument()
  })

  test('the pass-on and the store share are told once, before the prize, and what is left is the pot of any prize', async () => {
    const { dispatch } = await open(listed(), people)
    click(/Taxa e premiação/)
    type('Repasse por jogador (R$)', '2')
    type('Parte da loja (%)', '10')
    const left = () => screen.getByTestId('prize-left')
    // (20 − 2) × 2 players, less 10%.
    expect(left()).toHaveTextContent('Sobra para o pote R$ 32,40')
    expect(left().compareDocumentPosition(screen.getByRole('radiogroup', { name: 'O prêmio é em' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const kind of ['Boosters', 'Sem prêmio', 'Reais', 'Boosters']) {
      fireEvent.click(screen.getByRole('radio', { name: kind }))
      expect(screen.getByLabelText('Repasse por jogador (R$)')).toHaveValue(2)
      expect(screen.getByLabelText('Parte da loja (%)')).toHaveValue(10)
    }
    fireEvent.click(screen.getByRole('radio', { name: 'Por jogador' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Pelo valor' }))
    expect(left()).toHaveTextContent('R$ 32,40')
    type('Preço do booster 1 (R$)', '10')
    click('Continuar')
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ patch: { prize: expect.objectContaining({ unit: 'boosters', entry: 20, passOn: 2, storePercent: 10 }) } }))
  })

  test('the pass-on and the store share are in a tray, closed until wanted, that says what comes off', async () => {
    await open(listed(), people)
    click(/Taxa e premiação/)
    const tray = screen.getByTestId('prize-tray')
    expect(tray).not.toHaveAttribute('open')
    expect(tray).toContainElement(screen.getByLabelText('Repasse por jogador (R$)'))
    expect(tray).toContainElement(screen.getByLabelText('Parte da loja (%)'))
    const head = tray.querySelector('summary')!
    expect(head).toHaveTextContent('Repasse e parte da lojaNada é descontado')
    // What is left for the pot stays in sight.
    expect(tray).not.toContainElement(screen.getByTestId('prize-left'))
    fireEvent.click(head)
    expect(tray).toHaveAttribute('open')
    type('Repasse por jogador (R$)', '2')
    type('Parte da loja (%)', '10')
    // 2 players: R$ 4, and 10% of the other R$ 36.
    expect(head).toHaveTextContent('R$ 2 por jogador · 10% para a loja− R$ 7,60')
    fireEvent.click(head)
    expect(tray).not.toHaveAttribute('open')
    expect(screen.getByTestId('prize-left')).toHaveTextContent('R$ 32,40')
  })

  test('with no players yet, what is left is told per player', async () => {
    await open()
    type('Parte da loja (%)', '25')
    expect(screen.getByTestId('prize-left')).toHaveTextContent('R$ 15 por jogador')
  })

  test('each choice has a "?" that says what its options mean; Esc closes only the explanation', async () => {
    const { onClose } = await open(listed(), people)
    click(/Taxa e premiação/)
    fireEvent.click(screen.getByRole('radio', { name: 'Boosters' }))
    const topics = { 'O prêmio é em': 'Sem prêmio', 'Contar os boosters': 'Por jogador', 'O pote é definido': 'Valor fixo', 'Boosters e preços': 'Preço', 'Se der quebrado, arredondar': 'Para cima' }
    for (const [topic, option] of Object.entries(topics)) {
      const ask = screen.getByRole('button', { name: `Ajuda: ${topic}` })
      fireEvent.click(ask)
      // One at a time.
      expect(screen.getAllByRole('note')).toHaveLength(1)
      expect(within(screen.getByRole('note', { name: topic })).getByText(option)).toBeInTheDocument()
    }
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    const ask = screen.getByRole('button', { name: 'Ajuda: O prêmio é em' })
    fireEvent.pointerDown(ask)
    fireEvent.click(ask)
    expect(screen.getByRole('note')).toBeInTheDocument()
    fireEvent.pointerDown(ask)
    fireEvent.click(ask)
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
    fireEvent.click(ask)
    fireEvent.pointerDown(screen.getByLabelText(FEE))
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  test('a guide says how many players each top takes, with this tournament marked', async () => {
    await open(makeChampionship({ id: 'c1', name: 'Standard', players: 24, registrationClosedAt: null }))
    click(/Taxa e premiação/)
    const guide = within(screen.getByRole('table', { name: 'Quantos ganham' }))
    expect(guide.getByRole('row', { name: /Top 3 até 11/ })).toBeInTheDocument()
    expect(guide.getByRole('row', { name: /Top 4 12 a 23/ })).not.toHaveAttribute('aria-current')
    expect(guide.getByRole('row', { name: /Top 8 24 a 47/ })).toHaveAttribute('aria-current', 'true')
    expect(guide.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Quantos ganham', 'Jogadores'])
    fireEvent.click(screen.getByRole('radio', { name: 'Sem prêmio' }))
    expect(screen.queryByRole('table', { name: 'Quantos ganham' })).not.toBeInTheDocument()
  })
})
