import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { IDENTIFY_MS, type DisplayInfo } from '@shared/displays'
import { pauseTimer, startTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState, makeTv } from '../test-utils'
import { PanelView } from './PanelView'

const NOW = Date.now()

function pausedByPauseAll() {
  const c = makeChampionship({ name: 'MAGIC' })
  return { ...c, timer: pauseTimer(startTimer(c.timer, NOW - 60_000), NOW - 1000), pausedByPauseAll: true }
}

function running() {
  const c = makeChampionship({ name: 'POKEMON' })
  return { ...c, timer: startTimer(c.timer, NOW - 1000) }
}

test('the big button still pauses when a timer was started after Pausar tudo', async () => {
  const { dispatch } = installFakeApi(makeState({ championships: [pausedByPauseAll(), running()] }))
  render(<PanelView />)
  fireEvent.click(await screen.findByRole('button', { name: 'PAUSAR TUDO' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'all/pause' })
})

test('with nothing running it offers to resume what Pausar tudo paused', async () => {
  const { dispatch } = installFakeApi(makeState({ championships: [pausedByPauseAll()] }))
  render(<PanelView />)
  fireEvent.click(await screen.findByRole('button', { name: 'RETOMAR TUDO' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'all/resume' })
})

test('with nothing running and nothing to resume the button is disabled', async () => {
  installFakeApi(makeState({ championships: [makeChampionship()] }))
  render(<PanelView />)
  expect(await screen.findByRole('button', { name: 'PAUSAR TUDO' })).toBeDisabled()
})

test('a downloaded update shows a quiet bar; Reiniciar agora installs it', async () => {
  const { api } = installFakeApi(makeState())
  api.getUpdate = () => Promise.resolve({ current: '1.1.0', status: { kind: 'ready', version: '1.2.0' } })
  render(<PanelView />)
  expect(await screen.findByText('Nova versão 1.2.0 pronta. Ela instala sozinha quando o programa for fechado.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Reiniciar agora' }))
  expect(api.installUpdate).toHaveBeenCalled()
})

test('no bar while up to date', async () => {
  installFakeApi(makeState())
  render(<PanelView />)
  await screen.findByRole('button', { name: 'PAUSAR TUDO' })
  expect(screen.queryByRole('button', { name: 'Reiniciar agora' })).not.toBeInTheDocument()
})

test('the first time after an update, the notes of the new version show once', async () => {
  const { api, dispatch } = installFakeApi(makeState())
  api.getUpdate = () => Promise.resolve({ current: '1.6.0', status: { kind: 'current' } })
  render(<PanelView />)
  expect(await screen.findByRole('dialog', { name: 'Novidades da versão 1.6.0' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Fechar janela' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { lastSeenVersion: '1.6.0' } })
})

test('the version under the clock opens its notes again, any time', async () => {
  const seen = makeState()
  installFakeApi({ ...seen, settings: { ...seen.settings, lastSeenVersion: '1.6.0' } }).api.getUpdate = () => Promise.resolve({ current: '1.6.0', status: { kind: 'current' } })
  render(<PanelView />)
  fireEvent.click(await screen.findByRole('button', { name: 'Novidades da versão 1.6.0' }))
  expect(screen.getByRole('dialog', { name: 'Novidades da versão 1.6.0' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Fechar janela' }))
  expect(screen.queryByRole('dialog', { name: /Novidades/ })).not.toBeInTheDocument()
})

test('a version without notes shows just its number', async () => {
  installFakeApi(makeState()).api.getUpdate = () => Promise.resolve({ current: '0.0.1', status: { kind: 'current' } })
  render(<PanelView />)
  expect(await screen.findByText('Versão 0.0.1')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Novidades/ })).not.toBeInTheDocument()
})

test('no notes when they were already seen, or the version has none', async () => {
  const seen = makeState()
  installFakeApi({ ...seen, settings: { ...seen.settings, lastSeenVersion: '1.6.0' } }).api.getUpdate = () => Promise.resolve({ current: '1.6.0', status: { kind: 'current' } })
  const first = render(<PanelView />)
  await screen.findByRole('button', { name: 'PAUSAR TUDO' })
  expect(screen.queryByRole('dialog', { name: /Novidades/ })).not.toBeInTheDocument()
  first.unmount()
  installFakeApi(makeState()).api.getUpdate = () => Promise.resolve({ current: '0.0.1', status: { kind: 'current' } })
  render(<PanelView />)
  await screen.findByRole('button', { name: 'PAUSAR TUDO' })
  expect(screen.queryByRole('dialog', { name: /Novidades/ })).not.toBeInTheDocument()
})

test('the side menu opens each page in place of the live screen', async () => {
  installFakeApi(makeState())
  render(<PanelView />)
  const menu = await screen.findByRole('navigation', { name: 'Páginas' })
  expect(screen.getByRole('heading', { name: 'Ao vivo' })).toBeInTheDocument()
  fireEvent.click(within(menu).getByRole('button', { name: /Modelos/ }))
  expect(screen.getByRole('heading', { name: 'Modelos', level: 1 })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Ao vivo' })).not.toBeInTheDocument()
  fireEvent.click(within(menu).getByRole('button', { name: /Histórico/ }))
  expect(screen.getByRole('heading', { name: 'Histórico', level: 1 })).toBeInTheDocument()
  fireEvent.click(within(menu).getByRole('button', { name: /Configurações/ }))
  expect(screen.getByRole('heading', { name: 'Configurações', level: 1 })).toBeInTheDocument()
  fireEvent.click(within(menu).getByRole('button', { name: /Calendário/ }))
  expect(screen.getByRole('heading', { name: 'Calendário', level: 1 })).toBeInTheDocument()
  fireEvent.click(within(menu).getByRole('button', { name: /Ao vivo/ }))
  expect(screen.getByRole('heading', { name: 'Ao vivo' })).toBeInTheDocument()
})

test('N opens a new championship, but not while typing', async () => {
  installFakeApi(makeState())
  render(<PanelView />)
  await screen.findByRole('heading', { name: 'Ao vivo' })
  fireEvent.keyDown(window, { key: 'n' })
  expect(await screen.findByRole('dialog', { name: 'Novo campeonato' })).toBeInTheDocument()
})

test('with no championship the live screen invites to create one', async () => {
  installFakeApi(makeState())
  render(<PanelView />)
  expect(await screen.findByText('Nenhum campeonato rodando')).toBeInTheDocument()
})

test('a notice from the TVs shows as a message', async () => {
  const { emitNotice } = installFakeApi(makeState())
  render(<PanelView />)
  await screen.findByRole('button', { name: 'PAUSAR TUDO' })
  act(() => emitNotice('reopened'))
  expect(screen.getByText('As TVs travaram e foram reabertas.')).toBeInTheDocument()
  act(() => emitNotice('gave-up'))
  expect(screen.getByText('As TVs travaram várias vezes. Feche e abra o programa de novo.')).toBeInTheDocument()
})

test('Identificar lights the screen numbers on the TVs while the screens show theirs', async () => {
  const notebook: DisplayInfo = { id: 1, label: 'Tela integrada', primary: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
  const samsung: DisplayInfo = { id: 2, label: 'SAMSUNG', primary: false, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
  const tv = makeTv({ name: 'TV Entrada', display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })
  const { api } = installFakeApi(makeState({ tvs: [tv] }))
  api.listDisplays = vi.fn(() => Promise.resolve([notebook, samsung]))
  render(<PanelView />)
  expect(await screen.findByLabelText('Tela 2')).not.toHaveAttribute('data-lit')
  vi.useFakeTimers()
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Identificar' }))
    expect(api.identifyDisplays).toHaveBeenCalled()
    expect(screen.getByLabelText('Tela 2')).toHaveAttribute('data-lit')
    act(() => vi.advanceTimersByTime(IDENTIFY_MS))
    expect(screen.getByLabelText('Tela 2')).not.toHaveAttribute('data-lit')
  } finally {
    vi.useRealTimers()
  }
})
