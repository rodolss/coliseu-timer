import { act, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { installFakeApi, makeState, makeTv } from '../test-utils'
import { PanelView } from './PanelView'

// What matters here is which TVs the panel sounds for; the sounding itself is TvAudio's own test.
vi.mock('../audio/TvAudio', () => ({
  TvAudio: ({ tv }: { tv: { id: string } }) => <i data-testid={`tv-audio-${tv.id}`} />
}))

test('the panel sounds the alarms of a TV that has no live window', async () => {
  const lost = makeTv({ id: 'lost', name: 'TV Fundo' })
  const shown = makeTv({ id: 'shown', name: 'TV Entrada' })
  const { api } = installFakeApi(makeState({ tvs: [lost, shown] }))
  api.getLiveTvs = vi.fn(() => Promise.resolve(['shown']))
  render(<PanelView />)
  expect(await screen.findByTestId('tv-audio-lost')).toBeInTheDocument()
  expect(screen.queryByTestId('tv-audio-shown')).toBeNull()
})

test('... and leaves it to the TV once its window is live', async () => {
  const lost = makeTv({ id: 'lost', name: 'TV Fundo' })
  const { api, emitLiveTvs } = installFakeApi(makeState({ tvs: [lost] }))
  api.getLiveTvs = vi.fn(() => Promise.resolve([]))
  render(<PanelView />)
  expect(await screen.findByTestId('tv-audio-lost')).toBeInTheDocument()
  act(() => emitLiveTvs(['lost']))
  await waitFor(() => expect(screen.queryByTestId('tv-audio-lost')).toBeNull())
})

test('nothing is sounded for the TVs until the main process says which windows are live', async () => {
  const { api } = installFakeApi(makeState({ tvs: [makeTv({ id: 'tv' })] }))
  api.getLiveTvs = vi.fn(() => new Promise<string[]>(() => undefined))
  render(<PanelView />)
  await screen.findByRole('button', { name: 'PAUSAR TUDO' })
  expect(screen.queryByTestId('tv-audio-tv')).toBeNull()
})
