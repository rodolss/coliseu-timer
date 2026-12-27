import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { AppState } from '@shared/model'
import { installFakeApi, makeState } from '../test-utils'
import { PresetsDialog } from './PresetsDialog'

let state: AppState
let dispatch: ReturnType<typeof installFakeApi>['dispatch']

beforeEach(() => {
  state = makeState()
  dispatch = installFakeApi(state).dispatch
})

test('lists the presets with their duration and rounds', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  expect(screen.getByText('MAGIC')).toBeInTheDocument()
  expect(screen.getByText('ONE PIECE')).toBeInTheDocument()
  expect(screen.getAllByText('50 min · 4 rodadas')).toHaveLength(4)
  expect(screen.getAllByText('55 min · 4 rodadas')).toHaveLength(2)
  expect(screen.getByText('60 min · 4 rodadas')).toBeInTheDocument() // Riftbound (Riot, March 2026)
  expect(screen.getByText('35 min · 4 rodadas')).toBeInTheDocument()
})

test('editing a preset saves an update', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Editar ONE PIECE' }))
  // The model's own round time is the first line of the formats table.
  const round = screen.getByLabelText('Rodada de Sem formato (min)')
  fireEvent.change(round, { target: { value: '40' } })
  fireEvent.blur(round)
  fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
  const magicId = state.presets[2]!.id
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'preset/update', id: magicId, patch: expect.objectContaining({ durationMs: 2400000 }) })
  )
  expect(screen.getByRole('button', { name: '+ Novo modelo' })).toBeInTheDocument()
})

test('a new preset is created', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '+ Novo modelo' }))
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'LORCANA' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'preset/create', input: expect.objectContaining({ name: 'LORCANA' }) })
  )
})

test('a preset without a name is refused', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '+ Novo modelo' }))
  fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
  expect(screen.getByText('Dê um nome ao modelo.')).toBeInTheDocument()
  expect(dispatch).not.toHaveBeenCalled()
})

test('removing a preset asks first', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Remover MAGIC' }))
  fireEvent.click(screen.getByRole('button', { name: 'Remover modelo' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'preset/remove', id: state.presets[0]!.id })
})

test('a preset sets the messages and how many times the alarm plays', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '+ Novo modelo' }))
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'DIGIMON' } })
  expect(screen.getByLabelText('Mensagem dos resultados')).toHaveValue('REPORTEM OS RESULTADOS')
  expect(screen.getByLabelText('Toques ao fim do tempo')).toHaveValue(1)
  expect(screen.getByLabelText('Toques ao fim do tempo extra')).toHaveValue(2)
  fireEvent.change(screen.getByLabelText('Toques ao fim do tempo'), { target: { value: '3' } })
  fireEvent.change(screen.getByLabelText('Toques ao fim do tempo extra'), { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText('Mensagem dos resultados'), { target: { value: 'Entreguem as súmulas' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'preset/create',
      input: expect.objectContaining({ alarmPlaysTimeUp: 3, alarmPlaysFinal: 5, finalMessage: 'Entreguem as súmulas' })
    })
  )
})

test('without a limit on the extra time, the model has no end-of-extra-time alarm', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '+ Novo modelo' }))
  expect(screen.getByLabelText('Toques ao fim do tempo extra')).toBeInTheDocument()
  fireEvent.click(screen.getByLabelText('Sem limite de tempo extra em Sem formato'))
  expect(screen.queryByLabelText('Toques ao fim do tempo extra')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Mensagem dos resultados')).toHaveValue('REPORTEM OS RESULTADOS')
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'DIGIMON' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
  expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'preset/create', input: expect.objectContaining({ overtimeEnabled: false }) }))
})

test('identity in one band: name, rounds, logo and colour', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Editar MAGIC' }))
  fireEvent.change(screen.getByLabelText('Número de rodadas'), { target: { value: '6' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
  expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'preset/update', patch: expect.objectContaining({ totalRounds: 6 }) }))
})

describe('formats and their times, in the model', () => {
  const openMagic = () => {
    render(<PresetsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar MAGIC' }))
  }

  test("the model lists its game's official formats with their times", () => {
    openMagic()
    expect(screen.getByLabelText('Rodada de Commander (min)')).toHaveValue(90)
    expect(screen.getByLabelText('Sem limite de tempo extra em Commander')).toBeChecked()
    expect(screen.getByLabelText('Rodada de Modern (min)')).toHaveValue(50)
    expect(screen.getByLabelText('Tempo extra de Modern (min)')).toHaveValue(10)
    expect(screen.getByLabelText('Mensagem de Modern')).toHaveValue('TEMPO! 5 TURNOS EXTRAS')
  })

  test("changing a format's round saves the store's own times", () => {
    openMagic()
    const field = screen.getByLabelText('Rodada de Commander (min)')
    fireEvent.change(field, { target: { value: '120' } })
    fireEvent.blur(field)
    expect(dispatch).toHaveBeenCalledWith({ type: 'format/setRule', game: 'magic', name: 'Commander', rule: { minutes: 120, overtimeMinutes: null, endMessage: '', extraTurns: null } })
  })

  test('a changed format says so and can go back to the official times', () => {
    state = { ...state, formatRules: { magic: { Commander: { minutes: 120, overtimeMinutes: null, endMessage: '', extraTurns: null } } } }
    openMagic()
    expect(screen.getByLabelText('Rodada de Commander (min)')).toHaveValue(120)
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao oficial: Commander' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'format/resetRule', game: 'magic', name: 'Commander' })
    expect(screen.queryByRole('button', { name: 'Voltar ao oficial: Modern' })).not.toBeInTheDocument()
  })

  test('the store can create a format of its own for the game', () => {
    openMagic()
    fireEvent.change(screen.getByLabelText('Nome do novo formato deste jogo'), { target: { value: 'Cube' } })
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar formato' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'format/add', game: 'magic', name: 'Cube' })
  })
})

describe("the model's logo is changed by clicking it", () => {
  test('a click on the logo offers the game logos; picking one changes it', () => {
    render(<PresetsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar MAGIC' }))
    fireEvent.click(screen.getByRole('button', { name: 'Alterar logo do jogo' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Disney Lorcana' }))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'preset/update', patch: expect.objectContaining({ image: 'logo:lorcana' }) }))
  })

  test('an image from the computer, or no logo at all', async () => {
    const fake = installFakeApi(state)
    fake.api.pickMedia = vi.fn(() => Promise.resolve({ file: 'minha-logo.png', label: 'minha-logo.png' }))
    render(<PresetsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Novo modelo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Incluir logo do jogo' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Escolher imagem do computador/ }))
    expect(await screen.findByRole('button', { name: 'Alterar logo do jogo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Alterar logo do jogo' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remover logo' }))
    expect(screen.getByRole('button', { name: 'Incluir logo do jogo' })).toBeInTheDocument()
  })
})

test('each format says how many extra turns players get; changing it updates the TV message', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Editar MAGIC' }))
  expect(screen.getByLabelText('Turnos extras de Modern')).toHaveValue(5)
  expect(screen.getByLabelText('Turnos extras de Commander')).toHaveValue(null)
  const field = screen.getByLabelText('Turnos extras de Modern')
  fireEvent.change(field, { target: { value: '3' } })
  fireEvent.blur(field)
  expect(dispatch).toHaveBeenCalledWith({
    type: 'format/setRule',
    game: 'magic',
    name: 'Modern',
    rule: { minutes: 50, overtimeMinutes: 10, endMessage: 'TEMPO! 3 TURNOS EXTRAS', extraTurns: 3 }
  })
})

describe('leaving the model editor with unsaved changes', () => {
  const editMagicName = () => {
    render(<PresetsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar MAGIC' }))
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'MAGIC THE GATHERING' } })
  }

  test('without changes it closes at once', () => {
    render(<PresetsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar MAGIC' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog', { name: 'Salvar as alterações?' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Novo modelo' })).toBeInTheDocument()
  })

  test('with changes it asks; Salvar saves them', () => {
    editMagicName()
    fireEvent.click(screen.getByRole('button', { name: 'Fechar janela' }))
    const ask = screen.getByRole('dialog', { name: 'Salvar as alterações?' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Salvar' }))
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'preset/update', patch: expect.objectContaining({ name: 'MAGIC THE GATHERING' }) }))
  })

  test('Descartar leaves without saving; Continuar editando stays', () => {
    editMagicName()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }))
    expect(screen.getByLabelText('Nome')).toHaveValue('MAGIC THE GATHERING')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'preset/update' }))
    expect(screen.getByRole('button', { name: '+ Novo modelo' })).toBeInTheDocument()
  })
})

describe('the prize of a model', () => {
  const editRift = () => {
    render(<PresetsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar RIFTBOUND' }))
  }
  const savedPrize = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
    const cmd = dispatch.mock.calls.map((call) => call[0]).find((c) => c.type === 'preset/update')
    return cmd && 'patch' in cmd ? cmd.patch.prize : undefined
  }

  test('shows the entry, pass-on and store share it starts with, and an example', () => {
    editRift()
    expect(screen.getByLabelText('Inscrição (R$)')).toHaveValue(35)
    expect(screen.getByLabelText('Repasse por jogador (R$)')).toHaveValue(7)
    expect(screen.getByLabelText('Parte da loja (%)')).toHaveValue(20)
    expect(screen.getByRole('radio', { name: 'Pelas inscrições' })).toBeChecked()
    // 16 players: (35 − 7) × 16 × 80% = R$ 358,40 → R$ 358 in 4 prizes.
    expect(screen.getByText('Exemplo com 16 jogadores')).toBeInTheDocument()
    expect(screen.getByTestId('prize-pot')).toHaveTextContent('Pote R$ 358')
    expect(screen.getByRole('list', { name: 'Premiação' })).toHaveTextContent('1ºR$ 1402ºR$ 873ºR$ 704ºR$ 61')
  })

  test('changes are saved with the model', () => {
    editRift()
    fireEvent.change(screen.getByLabelText('Inscrição (R$)'), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText('Parte da loja (%)'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Valor fixo' }))
    // The example's players are not the tournament's: no pot is suggested on a model.
    expect(screen.getByLabelText('Pote fixo (R$)')).toHaveValue(null)
    fireEvent.change(screen.getByLabelText('Pote fixo (R$)'), { target: { value: '500' } })
    expect(savedPrize()).toEqual({ unit: 'money', entry: 40, passOn: 7, storePercent: 0, fixedPot: 500, places: 'third' })
  })

  test('a prize in boosters may be counted per player, and then has no pass-on', () => {
    editRift()
    fireEvent.click(screen.getByRole('radio', { name: 'Boosters' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Por jogador' }))
    expect(screen.queryByLabelText('Repasse por jogador (R$)')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Boosters por jogador'), { target: { value: '0.5' } })
    expect(savedPrize()).toMatchObject({ unit: 'boosters', entry: 0.5, passOn: 0 })
  })

  test('a model without an entry says the prize is not worked out', () => {
    render(<PresetsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar LORCANA' }))
    expect(screen.getByText('Informe a inscrição para calcular a premiação.')).toBeInTheDocument()
  })
})
