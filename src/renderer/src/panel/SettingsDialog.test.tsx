import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { installFakeApi, makeState, makeTv } from '../test-utils'
import { SettingsDialog } from './SettingsDialog'

const notebook: DisplayInfo = { id: 1, label: 'Tela integrada', primary: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
const samsung: DisplayInfo = {
  id: 2,
  label: 'SAMSUNG',
  primary: false,
  bounds: { x: 1920, y: 0, width: 1920, height: 1080 },
  taskbar: true
}

let state: AppState
let fake: ReturnType<typeof installFakeApi>

beforeEach(() => {
  state = makeState({ tvs: [makeTv({ name: 'TV Entrada' })] })
  fake = installFakeApi(state)
  fake.api.listDisplays = vi.fn(() => Promise.resolve([notebook, samsung]))
})

const tvId = () => state.tvs[0]!.id

describe('SettingsDialog', () => {
  test('Adicionar TV creates a TV on the first free screen', async () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    await screen.findAllByRole('option', { name: /SAMSUNG/ })
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar TV' }))
    expect(fake.dispatch).toHaveBeenCalledWith({
      type: 'tv/create',
      name: 'TV 2',
      display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 }
    })
  })

  test('renaming a TV saves on blur', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    const input = screen.getByLabelText('Nome da TV')
    fireEvent.change(input, { target: { value: 'TV Fundo' } })
    fireEvent.blur(input)
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId(), patch: { name: 'TV Fundo' } })
  })

  test('choosing the screen of a TV', async () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    const select = screen.getByLabelText('Tela da TV')
    expect(await within(select).findByRole('option', { name: 'Tela 2 — SAMSUNG (1920×1080)' })).toBeInTheDocument()
    fireEvent.change(select, { target: { value: '2' } })
    expect(fake.dispatch).toHaveBeenCalledWith({
      type: 'tv/update',
      id: tvId(),
      patch: { display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } }
    })
  })

  test('the alarm can be turned off for one TV', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Tocar alarme nesta TV'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId(), patch: { alarmOnTv: false } })
  })

  test('start with Windows and test mode', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Iniciar com o Windows'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { openAtLogin: false } })
    fireEvent.click(screen.getByLabelText('Modo de teste (TVs em janelas)'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { testMode: true } })
  })

  test('warns when the Windows taskbar shows on a TV', async () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    expect(await screen.findByText(/Mostrar minha barra de tarefas em todas as telas/)).toBeInTheDocument()
  })

  test('removing a TV asks first', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remover TV Entrada' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remover TV' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/remove', id: tvId() })
  })
})

test('a screen already used by another TV is marked in the list', async () => {
  const first = makeTv({ name: 'TV Entrada', display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })
  const second = makeTv({ name: 'TV Fundo' })
  const s = makeState({ tvs: [first, second] })
  const f = installFakeApi(s)
  f.api.listDisplays = vi.fn(() => Promise.resolve([notebook, samsung]))
  render(<SettingsDialog state={s} onClose={vi.fn()} />)
  const selects = screen.getAllByLabelText('Tela da TV')
  expect(await within(selects[1]!).findByRole('option', { name: 'Tela 2 — SAMSUNG (1920×1080) — em uso: TV Entrada' })).toBeInTheDocument()
  expect(within(selects[0]!).getByRole('option', { name: 'Tela 2 — SAMSUNG (1920×1080)' })).toBeInTheDocument()
})

test('explains that a TV on the notebook output does not repeat the alarm', () => {
  const s = makeState({ tvs: [makeTv({ name: 'TV Entrada', audioDeviceId: '' })] })
  installFakeApi(s)
  render(<SettingsDialog state={s} onClose={vi.fn()} />)
  expect(screen.getByText(/Mesma saída do notebook/)).toBeInTheDocument()
})

test('the picture of a TV can be rotated without touching Windows', () => {
  const s = makeState({ tvs: [makeTv({ name: 'TV Entrada' })] })
  const f = installFakeApi(s)
  render(<SettingsDialog state={s} onClose={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Girar imagem'), { target: { value: '90' } })
  expect(f.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: s.tvs[0]!.id, patch: { rotation: 90 } })
})
