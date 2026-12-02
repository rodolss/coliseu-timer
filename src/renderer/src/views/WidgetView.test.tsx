import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { startTimer } from '@shared/timer'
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
