import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { SnapshotDialog } from './SnapshotDialog'

let fake: ReturnType<typeof installFakeApi>
const magic = makeChampionship({ name: 'MAGIC' })

beforeEach(() => {
  fake = installFakeApi(makeState({ championships: [magic] }))
  fake.api.listWindows = vi.fn(() =>
    Promise.resolve([
      { id: 'w1', name: 'Pareamentos - Google Chrome', thumbnail: 'data:image/png;base64,AAA', icon: null },
      { id: 'w2', name: 'YouTube - Google Chrome', thumbnail: 'data:image/png;base64,BBB', icon: null }
    ])
  )
})

test('shows the open windows with their preview', async () => {
  render(<SnapshotDialog championship={magic} onClose={vi.fn()} />)
  expect(await screen.findByRole('button', { name: /Pareamentos - Google Chrome/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /YouTube - Google Chrome/ })).toBeInTheDocument()
  expect(screen.getAllByRole('img')).toHaveLength(2)
})

test('picking a window takes its print and shows it on the TV for this championship', async () => {
  fake.api.captureWindow = vi.fn(() => Promise.resolve('print-1.png'))
  const onClose = vi.fn()
  render(<SnapshotDialog championship={magic} onClose={onClose} />)
  fireEvent.click(await screen.findByRole('button', { name: /Pareamentos - Google Chrome/ }))
  await vi.waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(fake.api.captureWindow).toHaveBeenCalledWith('w1')
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'championship/setSnapshot', id: magic.id, file: 'print-1.png' })
})

test('a window closed in the meantime gives a message instead', async () => {
  fake.api.captureWindow = vi.fn(() => Promise.resolve(null))
  render(<SnapshotDialog championship={magic} onClose={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: /Pareamentos - Google Chrome/ }))
  expect(await screen.findByText(/Não foi possível tirar o print dessa janela/)).toBeInTheDocument()
  expect(fake.dispatch).not.toHaveBeenCalled()
})

test('says what to do when no window is open', async () => {
  fake.api.listWindows = vi.fn(() => Promise.resolve([]))
  render(<SnapshotDialog championship={magic} onClose={vi.fn()} />)
  expect(await screen.findByText(/Nenhuma janela aberta/)).toBeInTheDocument()
})
