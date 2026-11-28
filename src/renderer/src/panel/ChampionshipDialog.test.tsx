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

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('ChampionshipDialog — create', () => {
  test('picking a preset fills in its values', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    fill('Preset', pokemon().id)
    expect(screen.getByLabelText('Formato / tipo de torneio')).toHaveValue('POKEMON')
    expect(screen.getByLabelText('Minutos')).toHaveValue(50)
    expect(screen.getByLabelText('Mensagem ao fim do tempo')).toHaveValue('TEMPO! 3 turnos extras')
  })

  test('changes apply to this championship only, not to the preset', () => {
    const onClose = vi.fn()
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={onClose} />)
    fill('Preset', pokemon().id)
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
    fill('Preset', pokemon().id)
    fill('Formato / tipo de torneio', 'POKEMON Rápido')
    fill('Minutos', '25')
    fireEvent.click(screen.getByLabelText('Salvar também como novo preset'))
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    const types = dispatch.mock.calls.map((c) => c[0].type)
    expect(types).toEqual(['championship/create', 'preset/create'])
    const presetCmd = dispatch.mock.calls[1]![0]
    if (presetCmd.type !== 'preset/create') throw new Error('expected preset/create')
    expect(presetCmd.input).toMatchObject({ name: 'POKEMON Rápido', durationMs: 1500000 })
  })

  test('a zero duration is refused with a message', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    fill('Horas', '0')
    fill('Minutos', '0')
    fill('Segundos', '0')
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    expect(screen.getByText('Defina uma duração maior que zero.')).toBeInTheDocument()
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('duration shortcuts set the minutes', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '30 min' }))
    expect(screen.getByLabelText('Minutos')).toHaveValue(30)
    expect(screen.getByLabelText('Horas')).toHaveValue(0)
  })

  test('the overtime limit can be turned off', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Permitir tempo extra negativo (Overtime)'))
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
    expect(screen.queryByLabelText('Preset')).not.toBeInTheDocument()
    fill('Rodada atual', '3')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    const cmd = dispatch.mock.calls[0]![0]
    expect(cmd).toMatchObject({ type: 'championship/update', id: c.id, patch: { round: 3, name: 'MAGIC' } })
  })
})

describe('ChampionshipDialog — end of overtime and alarm plays', () => {
  test('the message after overtime and the alarm play counts come from the preset and can be changed', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    expect(screen.getByLabelText('Mensagem ao fim do tempo extra')).toHaveValue('REPORTEM OS RESULTADOS')
    expect(screen.getByLabelText('Toques ao fim do tempo')).toHaveValue(1)
    expect(screen.getByLabelText('Toques ao fim do tempo extra')).toHaveValue(2)
    fill('Toques ao fim do tempo', '3')
    fill('Toques ao fim do tempo extra', '5')
    fill('Mensagem ao fim do tempo extra', 'Entreguem as súmulas')
    fireEvent.click(screen.getByRole('button', { name: 'Criar campeonato' }))
    const cmd = dispatch.mock.calls[0]![0]
    if (cmd.type !== 'championship/create') throw new Error('expected create')
    expect(cmd.input).toMatchObject({ alarmPlaysTimeUp: 3, alarmPlaysFinal: 5, finalMessage: 'Entreguem as súmulas' })
  })

  test('without overtime there is no end-of-overtime setting', () => {
    render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Permitir tempo extra negativo (Overtime)'))
    expect(screen.queryByLabelText('Toques ao fim do tempo extra')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Mensagem ao fim do tempo extra')).not.toBeInTheDocument()
  })
})

test('the title field suggests tournament formats', () => {
  render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
  expect(screen.getByLabelText('Formato / tipo de torneio')).toHaveAttribute('placeholder', 'Ex.: Commander, Standard, Pauper')
})

test('without overtime the form explains the wait for results and edits that message', () => {
  render(<ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByLabelText('Permitir tempo extra negativo (Overtime)'))
  expect(screen.getByText(/o relógio continua contando/)).toBeInTheDocument()
  expect(screen.getByLabelText('Mensagem ao zerar o tempo')).toHaveValue('REPORTEM OS RESULTADOS')
  expect(screen.queryByLabelText('Mensagem ao fim do tempo')).not.toBeInTheDocument()
})
