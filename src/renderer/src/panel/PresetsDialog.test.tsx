import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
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
  expect(screen.getAllByText('50 min · 4 rodadas')).toHaveLength(2)
  expect(screen.getByText('35 min · 4 rodadas')).toBeInTheDocument()
})

test('editing a preset saves an update', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Editar ONE PIECE' }))
  fireEvent.change(screen.getByLabelText('Minutos'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar preset' }))
  const magicId = state.presets[2]!.id
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'preset/update', id: magicId, patch: expect.objectContaining({ durationMs: 2400000 }) })
  )
  expect(screen.getByRole('button', { name: '+ Novo preset' })).toBeInTheDocument()
})

test('a new preset is created', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '+ Novo preset' }))
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'LORCANA' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar preset' }))
  expect(dispatch).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'preset/create', input: expect.objectContaining({ name: 'LORCANA' }) })
  )
})

test('a preset without a name is refused', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '+ Novo preset' }))
  fireEvent.click(screen.getByRole('button', { name: 'Salvar preset' }))
  expect(screen.getByText('Dê um nome ao preset.')).toBeInTheDocument()
  expect(dispatch).not.toHaveBeenCalled()
})

test('removing a preset asks first', () => {
  render(<PresetsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Remover MAGIC' }))
  fireEvent.click(screen.getByRole('button', { name: 'Remover preset' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'preset/remove', id: state.presets[0]!.id })
})
