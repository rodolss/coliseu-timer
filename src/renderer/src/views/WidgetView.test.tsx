import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { pauseTimer, startTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { WidgetView } from './WidgetView'

test('the widget shows each running championship with its logo, format and time; a click opens the panel', async () => {
  const base = makeChampionship({ name: 'Commander', image: 'logo:magic', durationMs: 90 * 60_000 })
  const running = { ...base, startedAt: Date.now(), timer: startTimer(base.timer, Date.now()) }
  const idle = makeChampionship({ name: 'Pauper' }) // ready: nothing to watch yet
  const { api } = installFakeApi(makeState({ championships: [running, idle] }))
  render(<WidgetView />)
  const widget = await screen.findByRole('button', { name: 'Abrir o painel' })
  expect(widget).toHaveTextContent('Commander')
  expect(widget).not.toHaveTextContent('Pauper')
  expect(widget).toHaveTextContent(/01:(29|30):\d\d/)
  expect(widget.querySelector('img')).toBeInTheDocument()
  fireEvent.click(widget)
  expect(api.focusPanel).toHaveBeenCalled()
})

test('a paused timer says so in the widget', async () => {
  const base = makeChampionship({ name: 'Pauper', durationMs: 50 * 60_000 })
  const paused = { ...base, startedAt: Date.now() - 60_000, timer: pauseTimer(startTimer(base.timer, Date.now() - 60_000), Date.now() - 1000) }
  const running = makeChampionship({ name: 'Commander' })
  const on = { ...running, startedAt: Date.now(), timer: startTimer(running.timer, Date.now()) }
  installFakeApi(makeState({ championships: [paused, on] }))
  render(<WidgetView />)
  expect(await screen.findByTestId('widget-paused')).toHaveTextContent('Pausado')
  expect(screen.getAllByTestId('widget-paused')).toHaveLength(1) // only the paused one
})

test('paused during the extra time it still says paused', async () => {
  const base = makeChampionship({ name: 'ONE PIECE', durationMs: 30 * 60_000 })
  const t0 = Date.now() - 31 * 60_000 // 1 min into the extra time
  const pausedInExtra = { ...base, startedAt: t0, timer: pauseTimer(startTimer(base.timer, t0), Date.now() - 1000) }
  installFakeApi(makeState({ championships: [pausedInExtra] }))
  render(<WidgetView />)
  expect(await screen.findByTestId('widget-paused')).toHaveTextContent('Pausado · extra')
})
