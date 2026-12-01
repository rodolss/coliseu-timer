import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { pauseTimer, startTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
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
  fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { lastSeenVersion: '1.6.0' } })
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
