import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { installFakeApi, makeState, makeTv } from '../test-utils'
import { TvBoard } from './TvBoard'

const notebook: DisplayInfo = { id: 1, label: 'Tela integrada', primary: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
const samsung: DisplayInfo = { id: 2, label: 'SAMSUNG', primary: false, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
beforeEach(() => {
  dispatch = installFakeApi(makeState()).dispatch
})

const connected = makeTv({ name: 'TV Entrada', display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })
const unplugged = makeTv({ name: 'TV Fundo', display: { id: 9, label: 'LG', width: 1920, height: 1080 } })
const phantom = makeTv({ name: 'TV 3', display: null })

function board(state: AppState, displays: DisplayInfo[] | null = [notebook, samsung]) {
  return render(<TvBoard state={state} now={0} displays={displays} onOpenSettings={vi.fn()} onTvSettings={vi.fn()} />)
}

test('only TVs whose screen is connected are shown', () => {
  board(makeState({ tvs: [connected, unplugged, phantom] }))
  expect(screen.getByRole('heading', { name: 'TV Entrada' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'TV Fundo' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'TV 3' })).not.toBeInTheDocument()
})

test('TVs without a screen are listed and can be forgotten', () => {
  board(makeState({ tvs: [connected, unplugged, phantom] }))
  expect(screen.getByText(/Sem tela conectada: TV Fundo, TV 3/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Esquecer TV 3' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'tv/remove', id: phantom.id })
})

test('a TV comes back by itself when its screen is connected again', () => {
  const { rerender } = board(makeState({ tvs: [connected, unplugged] }))
  expect(screen.queryByRole('heading', { name: 'TV Fundo' })).not.toBeInTheDocument()
  const lg: DisplayInfo = { id: 9, label: 'LG', primary: false, bounds: { x: 3840, y: 0, width: 1920, height: 1080 } }
  rerender(<TvBoard state={makeState({ tvs: [connected, unplugged] })} now={0} displays={[notebook, samsung, lg]} onOpenSettings={vi.fn()} onTvSettings={vi.fn()} />)
  expect(screen.getByRole('heading', { name: 'TV Fundo' })).toBeInTheDocument()
})

test('in test mode every TV shows (as a window)', () => {
  const s = makeState({ tvs: [connected, phantom] })
  board({ ...s, settings: { ...s.settings, testMode: true } })
  expect(screen.getByRole('heading', { name: 'TV 3' })).toBeInTheDocument()
})

test('with no TV screen connected the panel says how to get one', () => {
  board(makeState({ tvs: [unplugged] }))
  expect(screen.getByText(/Nenhuma tela de TV conectada/)).toBeInTheDocument()
})

test('the computer screen is shown too, saying the timer does not open there', () => {
  const main = makeTv({ name: 'Tela Principal', display: { id: 1, label: 'Tela integrada', width: 1920, height: 1080 } })
  board(makeState({ tvs: [main, connected] }))
  expect(screen.getByRole('heading', { name: 'Tela Principal' })).toBeInTheDocument()
  expect(screen.getByText(/Tela do gerenciador · o timer não abre aqui/)).toBeInTheDocument()
  expect(screen.queryByText(/Sem tela conectada/)).not.toBeInTheDocument()
})

test('dragging a TV card onto another one puts it in that place', () => {
  const third = makeTv({ name: 'TV Lateral', display: { id: 3, label: 'LG', width: 1920, height: 1080 } })
  const lg: DisplayInfo = { id: 3, label: 'LG', primary: false, bounds: { x: 3840, y: 0, width: 1920, height: 1080 } }
  const s = makeState({ tvs: [connected, third] })
  board(s, [notebook, samsung, lg])
  const data = new Map<string, string>()
  const dataTransfer = {
    types: [] as string[],
    setData: (k: string, v: string) => {
      data.set(k, v)
      dataTransfer.types.push(k)
    },
    getData: (k: string) => data.get(k) ?? '',
    effectAllowed: '',
    dropEffect: ''
  }
  fireEvent.dragStart(screen.getByRole('button', { name: 'Arrastar TV Lateral para mudar a ordem' }), { dataTransfer })
  fireEvent.drop(screen.getByRole('heading', { name: 'TV Entrada' }).closest('section')!, { dataTransfer })
  expect(dispatch).toHaveBeenCalledWith({ type: 'tv/move', id: third.id, toIndex: 0 })
})
