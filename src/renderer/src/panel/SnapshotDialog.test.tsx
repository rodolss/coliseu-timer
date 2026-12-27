import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { ChampionshipShareDialog } from './ShareDialog'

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
  render(<ChampionshipShareDialog championship={magic} onClose={vi.fn()} />)
  expect(await screen.findByRole('img', { name: /Prévia: Pareamentos - Google Chrome/ })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /Prévia: YouTube - Google Chrome/ })).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /^Ao vivo:/ })).toHaveLength(2)
  expect(screen.getAllByRole('button', { name: /^Print:/ })).toHaveLength(2)
})

test('"Ao vivo" shows that window live on the TV for this championship', async () => {
  const onClose = vi.fn()
  render(<ChampionshipShareDialog championship={magic} onClose={onClose} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Ao vivo: Pareamentos - Google Chrome' }))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { championship: magic.id }, content: { kind: 'live', source: 'w1', name: 'Pareamentos - Google Chrome' }, mode: 'replace' })
  expect(onClose).toHaveBeenCalled()
})

test('"Print" takes the print of the window and shows it on the TV', async () => {
  fake.api.captureWindow = vi.fn(() => Promise.resolve('print-1.png'))
  const onClose = vi.fn()
  render(<ChampionshipShareDialog championship={magic} onClose={onClose} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Print: Pareamentos - Google Chrome' }))
  await vi.waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(fake.api.captureWindow).toHaveBeenCalledWith('w1')
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { championship: magic.id }, content: { kind: 'print', file: 'print-1.png' }, mode: 'replace' })
})

test('the list of players can be shown from here too', async () => {
  const onClose = vi.fn()
  render(<ChampionshipShareDialog championship={magic} enrolled={16} mode="add" onClose={onClose} />)
  expect(await screen.findByText('16 inscritos')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar inscritos na TV' }))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { championship: magic.id }, content: { kind: 'roster' }, mode: 'add' })
  expect(onClose).toHaveBeenCalled()
})

test('the list of players says why it cannot be shown', async () => {
  const { rerender } = render(<ChampionshipShareDialog championship={magic} enrolled={0} onClose={vi.fn()} />)
  expect(await screen.findByText('Ninguém inscrito ainda')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Mostrar inscritos na TV' })).toBeDisabled()
  rerender(<ChampionshipShareDialog championship={{ ...magic, shares: [{ kind: 'roster' }] }} enrolled={16} onClose={vi.fn()} />)
  expect(screen.getByText('16 inscritos · já está na TV')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Mostrar inscritos na TV' })).toBeDisabled()
  rerender(<ChampionshipShareDialog championship={{ ...magic, ended: true }} enrolled={16} onClose={vi.fn()} />)
  expect(screen.queryByRole('button', { name: 'Mostrar inscritos na TV' })).not.toBeInTheDocument()
})

test('a window closed in the meantime gives a message instead of a print', async () => {
  fake.api.captureWindow = vi.fn(() => Promise.resolve(null))
  render(<ChampionshipShareDialog championship={magic} onClose={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Print: Pareamentos - Google Chrome' }))
  expect(await screen.findByText(/Não foi possível tirar o print dessa janela/)).toBeInTheDocument()
  expect(fake.dispatch).not.toHaveBeenCalled()
})

test('says what to do when no window is open', async () => {
  fake.api.listWindows = vi.fn(() => Promise.resolve([]))
  render(<ChampionshipShareDialog championship={magic} onClose={vi.fn()} />)
  expect(await screen.findByText(/Nenhuma janela aberta/)).toBeInTheDocument()
})

test('"Configurar Navegador" opens a step by step for each of the three main browsers', async () => {
  render(<ChampionshipShareDialog championship={magic} onClose={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Configurar Navegador' }))
  const guide = screen.getByRole('dialog', { name: 'Configurar Navegador' })
  expect(guide).toHaveTextContent('edge://flags/#calculate-native-win-occlusion') // opens on Edge
  fireEvent.click(screen.getByRole('tab', { name: 'Google Chrome' }))
  expect(guide).toHaveTextContent('chrome://flags/#calculate-native-win-occlusion')
  fireEvent.click(screen.getByRole('tab', { name: 'Mozilla Firefox' }))
  expect(guide).toHaveTextContent('widget.windows.window_occlusion_tracking.enabled')
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
  expect(screen.queryByRole('dialog', { name: 'Configurar Navegador' })).not.toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: 'Conteúdo para MAGIC' })).toBeInTheDocument() // back on the list
})
