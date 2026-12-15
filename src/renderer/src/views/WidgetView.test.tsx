import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { pauseTimer, startTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { WidgetView } from './WidgetView'

test('the widget shows each running championship with its logo, format and time; a click opens the panel', async () => {
  const base = makeChampionship({ name: 'Commander', image: 'logo:magic', durationMs: 90 * 60_000 })
  const running = { ...base, startedAt: Date.now(), timer: startTimer(base.timer, Date.now()) }
  const { api } = installFakeApi(makeState({ championships: [running] }))
  render(<WidgetView />)
  const widget = await screen.findByRole('button', { name: 'Abrir o painel' })
  expect(widget).toHaveTextContent('Commander')
  expect(widget).toHaveTextContent(/01:(29|30):\d\d/)
  expect(widget.querySelector('img')).toBeInTheDocument()
  fireEvent.click(widget)
  expect(api.focusPanel).toHaveBeenCalled()
})

test('a championship not started yet shows too, with its full time, and says Pronto', async () => {
  const running = makeChampionship({ name: 'Commander' })
  const on = { ...running, startedAt: Date.now(), timer: startTimer(running.timer, Date.now()) }
  const ready = makeChampionship({ name: 'Pauper', durationMs: 50 * 60_000 })
  installFakeApi(makeState({ championships: [ready, on] }))
  render(<WidgetView />)
  const row = (await screen.findByText('Pauper')).closest('.widget__row')!
  expect(row).toHaveTextContent('Pronto')
  expect(row).toHaveTextContent('50:00')
  expect(screen.getAllByTestId('widget-ready')).toHaveLength(1) // only the one not started
})

/** Presses on the widget at (100, 100), moves through the given points, and lets go. */
function dragWidget(widget: HTMLElement, points: [number, number][], options: { release?: boolean } = {}) {
  fireEvent.pointerDown(widget, { pointerId: 1, button: 0, buttons: 1, screenX: 100, screenY: 100 })
  for (const [screenX, screenY] of points) fireEvent.pointerMove(widget, { pointerId: 1, buttons: 1, screenX, screenY })
  if (options.release !== false) {
    const [screenX, screenY] = points.at(-1) ?? [100, 100]
    fireEvent.pointerUp(widget, { pointerId: 1, button: 0, buttons: 0, screenX, screenY })
    fireEvent.click(widget)
  }
}

async function widgetWithOneTimer() {
  const base = makeChampionship({ name: 'Commander' })
  const fake = installFakeApi(makeState({ championships: [{ ...base, startedAt: Date.now(), timer: startTimer(base.timer, Date.now()) }] }))
  render(<WidgetView />)
  return { api: fake.api, widget: await screen.findByRole('button', { name: 'Abrir o painel' }) }
}

test('pressing and moving more than a few pixels drags the widget instead of opening the panel', async () => {
  const { api, widget } = await widgetWithOneTimer()
  dragWidget(widget, [
    [103, 100],
    [130, 140],
    [200, 180]
  ])
  expect(vi.mocked(api.widgetDrag).mock.calls).toEqual([['start'], ['end']])
  expect(api.focusPanel).not.toHaveBeenCalled()
})

test('grabbing the widget by its game logo moves the widget, not a copy of the picture', async () => {
  const base = makeChampionship({ name: 'Commander', image: 'logo:magic' })
  installFakeApi(makeState({ championships: [{ ...base, startedAt: Date.now(), timer: startTimer(base.timer, Date.now()) }] }))
  render(<WidgetView />)
  const logo = (await screen.findByRole('button', { name: 'Abrir o painel' })).querySelector('img')!
  // fireEvent returns false when the page cancelled the browser's own picture drag.
  expect(fireEvent.dragStart(logo)).toBe(false)
})

test('a small wobble while clicking is still a click', async () => {
  const { api, widget } = await widgetWithOneTimer()
  dragWidget(widget, [
    [102, 101],
    [103, 102]
  ])
  expect(api.widgetDrag).not.toHaveBeenCalled()
  expect(api.focusPanel).toHaveBeenCalledTimes(1)
})

test('if the release is missed, the next move with no button pressed ends the drag', async () => {
  const { api, widget } = await widgetWithOneTimer()
  dragWidget(widget, [[160, 160]], { release: false })
  fireEvent.pointerMove(widget, { pointerId: 1, buttons: 0, screenX: 170, screenY: 165 })
  expect(vi.mocked(api.widgetDrag).mock.calls).toEqual([['start'], ['end']])
  // The next press starts afresh: a plain click opens the panel.
  dragWidget(widget, [])
  expect(api.focusPanel).toHaveBeenCalledTimes(1)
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

test('Modo leve marks the widget page too, and leaves it when turned off', async () => {
  const base = makeState()
  const lite = { ...base, settings: { ...base.settings, liteMode: true } }
  const { emit } = installFakeApi(lite)
  render(<WidgetView />)
  await waitFor(() => expect(document.documentElement).toHaveClass('lite'))
  act(() => emit({ ...lite, settings: { ...lite.settings, liteMode: false } }))
  await waitFor(() => expect(document.documentElement).not.toHaveClass('lite'))
})

test('each widget row carries its timer phase', async () => {
  const base = makeChampionship({ name: 'Commander', durationMs: 50 * 60_000 })
  const late = { ...base, startedAt: Date.now(), timer: startTimer(base.timer, Date.now() - 47 * 60_000) }
  installFakeApi(makeState({ championships: [late] }))
  render(<WidgetView />)
  const row = (await screen.findByText('Commander')).closest('.widget__row')!
  expect(row).toHaveAttribute('data-phase', 'warn')
})
