import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { installFakeApi, makeState, makeTv } from '../test-utils'
import { TvSettingsDialog } from './TvSettingsDialog'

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

describe('TvSettingsDialog', () => {

  test('renaming a TV saves on blur', () => {
    render(<TvSettingsDialog tvId={tvId()} state={state} onClose={vi.fn()} />)
    const input = screen.getByLabelText('Nome da TV')
    fireEvent.change(input, { target: { value: 'TV Fundo' } })
    fireEvent.blur(input)
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId(), patch: { name: 'TV Fundo' } })
  })

  test('choosing the screen of a TV', async () => {
    render(<TvSettingsDialog tvId={tvId()} state={state} onClose={vi.fn()} />)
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
    render(<TvSettingsDialog tvId={tvId()} state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Tocar alarme nesta TV'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId(), patch: { alarmOnTv: false } })
  })



  test('removing a TV asks first', () => {
    render(<TvSettingsDialog tvId={tvId()} state={state} onClose={vi.fn()} />)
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
  render(<TvSettingsDialog tvId={second.id} state={s} onClose={vi.fn()} />)
  const select = screen.getByLabelText('Tela da TV')
  expect(await within(select).findByRole('option', { name: 'Tela 2 — SAMSUNG (1920×1080) — em uso: TV Entrada' })).toBeInTheDocument()
})

test('explains that a TV on the notebook output does not repeat the alarm', () => {
  const s = makeState({ tvs: [makeTv({ name: 'TV Entrada', audioDeviceId: '' })] })
  installFakeApi(s)
  render(<TvSettingsDialog tvId={s.tvs[0]!.id} state={s} onClose={vi.fn()} />)
  expect(screen.getByText(/Mesma saída do notebook/)).toBeInTheDocument()
})

test('the picture of a TV can be rotated without touching Windows', () => {
  const s = makeState({ tvs: [makeTv({ name: 'TV Entrada' })] })
  const f = installFakeApi(s)
  render(<TvSettingsDialog tvId={s.tvs[0]!.id} state={s} onClose={vi.fn()} />)
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Girar imagem' })).getByRole('radio', { name: 'Girar 90° para a direita' }))
  expect(f.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: s.tvs[0]!.id, patch: { rotation: 90 } })
})

test('the dialog is titled with the TV name and closes from its button', () => {
  const onClose = vi.fn()
  render(<TvSettingsDialog tvId={tvId()} state={state} onClose={onClose} />)
  expect(screen.getByRole('dialog', { name: 'TV Entrada' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
  expect(onClose).toHaveBeenCalled()
})

test('a TV whose screen is connected cannot be removed (it is that screen)', async () => {
  const connected = makeTv({ name: 'TV Entrada', display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })
  const s2 = makeState({ tvs: [connected] })
  const f2 = installFakeApi(s2)
  f2.api.listDisplays = vi.fn(() => Promise.resolve([notebook, samsung]))
  render(<TvSettingsDialog tvId={connected.id} state={s2} onClose={vi.fn()} />)
  await within(screen.getByLabelText('Tela da TV')).findByRole('option', { name: /SAMSUNG/ })
  expect(screen.queryByRole('button', { name: 'Remover TV Entrada' })).not.toBeInTheDocument()
})

test('the computer screen cannot be removed either', async () => {
  const main = makeTv({ name: 'Tela Principal', display: { id: 1, label: 'Tela integrada', width: 1920, height: 1080 } })
  const s3 = makeState({ tvs: [main] })
  const f3 = installFakeApi(s3)
  f3.api.listDisplays = vi.fn(() => Promise.resolve([notebook, samsung]))
  render(<TvSettingsDialog tvId={main.id} state={s3} onClose={vi.fn()} />)
  await within(screen.getByLabelText('Tela da TV')).findByRole('option', { name: /SAMSUNG/ })
  expect(screen.queryByRole('button', { name: 'Remover Tela Principal' })).not.toBeInTheDocument()
})

test('the calendar slideshow can run on a TV while its tournaments are on', () => {
  const tvId = state.tvs[0]!.id
  render(<TvSettingsDialog tvId={tvId} state={state} onClose={vi.fn()} />)
  const box = screen.getByLabelText('Slideshow do calendário durante os torneios')
  expect(box).not.toBeChecked()
  fireEvent.click(box)
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId, patch: { slideshow: true } })
})

test("the TV's calendar screens can be turned off one by one", () => {
  render(<TvSettingsDialog tvId={tvId()} state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('switch', { name: 'Tela de próximos torneios' }))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId(), patch: { showUpcoming: false } })
  fireEvent.click(screen.getByRole('switch', { name: 'Tela de hoje' }))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId(), patch: { showToday: false } })
})

test('the featured tournament screen can be turned off on a TV', () => {
  render(<TvSettingsDialog tvId={tvId()} state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('switch', { name: 'Tela de torneio em destaque' }))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tvId(), patch: { showFeatured: false } })
})
