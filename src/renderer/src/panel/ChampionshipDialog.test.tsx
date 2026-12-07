import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { AppState } from '@shared/model'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { ChampionshipDialog } from './ChampionshipDialog'

let state: AppState
let dispatch: ReturnType<typeof installFakeApi>['dispatch']

beforeEach(() => {
  state = makeState()
  dispatch = installFakeApi(state).dispatch
})

const pokemon = () => state.presets.find((p) => p.name === 'POKEMON')!

/** The game is picked by its logo; the timings are summarised until asked to open. */
const pickGame = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))
const adjust = () => fireEvent.click(screen.getByRole('button', { name: 'Ajustar tempos' }))

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('ChampionshipDialog — create', () => {
  test('picking a preset fills in its values', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    adjust()
    pickGame('POKEMON')
    expect(screen.getByLabelText('Formato / tipo de torneio')).toHaveValue('')
    expect(screen.getByLabelText('Minutos')).toHaveValue(50)
  })

  test('changes apply to this championship only, not to the preset', () => {
    const onClose = vi.fn()
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={onClose} />)
    adjust()
    pickGame('POKEMON')
    fill('Minutos', '40')
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    expect(dispatch).toHaveBeenCalledTimes(1)
    const cmd = dispatch.mock.calls[0]![0]
    expect(cmd.type).toBe('championship/create')
    if (cmd.type !== 'championship/create') return
    expect(cmd.input.durationMs).toBe(2400000)
    expect(cmd.input.presetId).toBe(pokemon().id)
    expect(cmd.input.name).toBe('POKEMON')
    expect(onClose).toHaveBeenCalled()
  })

  test('can also save the variation as a new preset', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    adjust()
    pickGame('POKEMON')
    fill('Formato / tipo de torneio', 'Expanded')
    fill('Minutos', '25')
    fireEvent.click(screen.getByLabelText('Salvar também como novo modelo'))
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    const types = dispatch.mock.calls.map((c) => c[0].type)
    expect(types).toEqual(['championship/create', 'preset/create'])
    const presetCmd = dispatch.mock.calls[1]![0]
    if (presetCmd.type !== 'preset/create') throw new Error('expected preset/create')
    expect(presetCmd.input).toMatchObject({ name: 'POKEMON Expanded', durationMs: 1500000 })
  })

  test('a zero duration is refused with a message', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    adjust()
    fill('Horas', '0')
    fill('Minutos', '0')
    fill('Segundos', '0')
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    expect(screen.getByText('Defina uma duração maior que zero.')).toBeInTheDocument()
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('duration shortcuts set the minutes', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    adjust()
    fireEvent.click(screen.getByRole('button', { name: '30 min' }))
    expect(screen.getByLabelText('Minutos')).toHaveValue(30)
    expect(screen.getByLabelText('Horas')).toHaveValue(0)
  })

  test('the overtime limit can be turned off', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    adjust()
    fireEvent.click(screen.getByLabelText('Limitar tempo extra'))
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    const cmd = dispatch.mock.calls[0]![0]
    if (cmd.type !== 'championship/create') throw new Error('expected create')
    expect(cmd.input.overtimeEnabled).toBe(false)
  })
})

describe('ChampionshipDialog — edit', () => {
  test('saving dispatches an update', () => {
    const c = makeChampionship({ name: 'MAGIC', round: 2 })
    render(<ChampionshipDialog mode={{ kind: 'edit', championship: c }} state={state} onClose={vi.fn()} />)
    adjust()
    expect(screen.queryByRole('radiogroup', { name: 'Jogo' })).not.toBeInTheDocument()
    fill('Rodada atual', '3')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    const cmd = dispatch.mock.calls[0]![0]
    expect(cmd).toMatchObject({ type: 'championship/update', id: c.id, patch: { round: 3, name: 'MAGIC' } })
  })

  test('the players can be corrected later, and the rounds follow (20 players → 5 rounds)', () => {
    const c = makeChampionship({ name: 'MAGIC', players: 12, totalRounds: 4 })
    render(<ChampionshipDialog mode={{ kind: 'edit', championship: c }} state={state} onClose={vi.fn()} />)
    expect(screen.getByLabelText('Jogadores')).toHaveValue(12)
    fill('Jogadores', '20')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(dispatch.mock.calls[0]![0]).toMatchObject({ type: 'championship/update', id: c.id, patch: { players: 20, totalRounds: 5 } })
  })

  test('fewer players never take the rounds below the round being played', () => {
    const c = makeChampionship({ name: 'MAGIC', players: 30, totalRounds: 5, round: 4 })
    render(<ChampionshipDialog mode={{ kind: 'edit', championship: c }} state={state} onClose={vi.fn()} />)
    fill('Jogadores', '6') // 3 rounds would be suggested, but round 4 is on
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(dispatch.mock.calls[0]![0]).toMatchObject({ patch: { players: 6, totalRounds: 4 } })
  })

  test('the first table can be corrected later', () => {
    const c = makeChampionship({ name: 'MAGIC', players: 16, firstTable: 1 })
    render(<ChampionshipDialog mode={{ kind: 'edit', championship: c }} state={state} onClose={vi.fn()} />)
    expect(screen.getByLabelText('Primeira mesa')).toHaveValue(1)
    fill('Primeira mesa', '9')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(dispatch.mock.calls[0]![0]).toMatchObject({ type: 'championship/update', id: c.id, patch: { players: 16, firstTable: 9 } })
  })

  test('saving it as a preset does not take the players along', () => {
    const c = makeChampionship({ name: 'MAGIC', players: 12 })
    render(<ChampionshipDialog mode={{ kind: 'edit', championship: c }} state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Salvar também como novo modelo'))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    const presetCmd = dispatch.mock.calls.map((call) => call[0]).find((cmd) => cmd.type === 'preset/create')
    expect(presetCmd && 'input' in presetCmd ? presetCmd.input : {}).not.toHaveProperty('players')
  })
})

test('without overtime the form still explains the wait for results', () => {
  render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
  adjust()
  fireEvent.click(screen.getByLabelText('Limitar tempo extra'))
  expect(screen.getByText(/o relógio continua contando/)).toBeInTheDocument()
})

test('what belongs to the game is set in the preset only, and the championship takes it from there', () => {
  render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
  adjust()
  for (const label of ['Cor', 'Mensagem ao fim do tempo', 'Mensagem ao fim do tempo extra', 'Som', 'Toques ao fim do tempo', 'Toques ao fim do tempo extra']) {
    expect(screen.queryByLabelText(label)).not.toBeInTheDocument()
  }
  expect(screen.queryByText(/Volume do alarme/)).not.toBeInTheDocument()
  pickGame('POKEMON')
  fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
  const cmd = dispatch.mock.calls[0]![0]
  if (cmd.type !== 'championship/create') throw new Error('expected create')
  const p = pokemon()
  expect(cmd.input).toMatchObject({
    color: p.color,
    endMessage: p.endMessage,
    finalMessage: p.finalMessage,
    sound: p.sound,
    volume: p.volume,
    alarmPlaysTimeUp: p.alarmPlaysTimeUp,
    alarmPlaysFinal: p.alarmPlaysFinal
  })
})

describe('tournament format', () => {
  const formatSelect = () => screen.getByLabelText('Formato / tipo de torneio') as HTMLSelectElement
  const options = () => Array.from(formatSelect().options).map((o) => o.textContent)

  test('the official formats of the chosen game are offered', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    pickGame('MAGIC')
    expect(options()).toEqual(expect.arrayContaining(['Commander', 'Standard', 'Modern', 'Pauper']))
    pickGame('POKEMON')
    expect(options()).toEqual(expect.arrayContaining(['Standard', 'Expanded']))
    expect(options()).not.toContain('Commander')
  })

  test('the chosen format is the title of the championship', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    pickGame('MAGIC')
    fill('Formato / tipo de torneio', 'Commander')
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'championship/create', input: expect.objectContaining({ name: 'Commander' }) }))
  })

  test('a new format can be created, kept for that game and used right away', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    pickGame('MAGIC')
    fill('Formato / tipo de torneio', '__new__')
    fireEvent.change(screen.getByLabelText('Nome do novo formato'), { target: { value: 'Cube' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar formato' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'format/add', game: 'magic', name: 'Cube' })
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'championship/create', input: expect.objectContaining({ name: 'Cube' }) }))
  })

  test('formats you created show up and can be deleted', () => {
    const withCube = { ...state, customFormats: { magic: ['Cube'] } }
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={withCube} onClose={vi.fn()} />)
    pickGame('MAGIC')
    expect(screen.getByRole('group', { name: 'Criados por você' })).toHaveTextContent('Cube')
    fill('Formato / tipo de torneio', 'Cube')
    fireEvent.click(screen.getByRole('button', { name: 'Excluir este formato' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'format/remove', game: 'magic', name: 'Cube' })
  })

  test('editing a championship keeps a title that is not in the list', () => {
    const c = makeChampionship({ name: 'Liga de Sexta' })
    render(<ChampionshipDialog mode={{ kind: 'edit', championship: c }} state={state} onClose={vi.fn()} />)
    expect(formatSelect()).toHaveValue('Liga de Sexta')
  })
})

test('the logo is not chosen when creating a championship: it comes from the preset', () => {
  render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
  expect(screen.queryByLabelText('Logo do jogo')).not.toBeInTheDocument()
  pickGame('POKEMON')
  fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
  const cmd = dispatch.mock.calls[0]![0]
  if (cmd.type !== 'championship/create') throw new Error('expected create')
  expect(cmd.input.image).toBe('logo:pokemon')
})

describe('the format sets the round time and overtime', () => {

  test('Flesh and Blood Blitz: 35 minutes, 3 minutes of extra time', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    adjust()
    pickGame('FLESH AND BLOOD')
    fill('Formato / tipo de torneio', 'Blitz')
    expect(screen.getByLabelText('Minutos')).toHaveValue(35)
    expect(screen.getByLabelText('Limitar tempo extra')).toBeChecked()
    expect(screen.getByLabelText('Limite do tempo extra (min)')).toHaveValue(3)
  })

  test('Magic Commander: 90 minutes, no limit on the extra time', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    adjust()
    pickGame('MAGIC')
    fill('Formato / tipo de torneio', 'Commander')
    expect(screen.getByLabelText('Horas')).toHaveValue(1)
    expect(screen.getByLabelText('Minutos')).toHaveValue(30)
    expect(screen.getByLabelText('Limitar tempo extra')).not.toBeChecked()
  })

  test('the extra-turns message of the format goes with the championship', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    pickGame('POKEMON')
    fill('Formato / tipo de torneio', 'Pré-release')
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ durationMs: 30 * 60000, endMessage: 'TEMPO! 3 TURNOS EXTRAS' }) })
    )
  })
})

test("the format brings the store's own times when it changed them", () => {
  const changed = { ...state, formatRules: { magic: { Commander: { minutes: 120, overtimeMinutes: null, endMessage: '', extraTurns: null } } } }
  render(<ChampionshipDialog mode={{ kind: 'create' }} state={changed} onClose={vi.fn()} />)
  pickGame('MAGIC')
  fill('Formato / tipo de torneio', 'Commander')
  adjust()
  expect(screen.getByLabelText('Horas')).toHaveValue(2)
  expect(screen.getByLabelText('Minutos')).toHaveValue(0)
})
