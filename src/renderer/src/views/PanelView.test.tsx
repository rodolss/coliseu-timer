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
