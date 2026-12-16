import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { installFakeApi, makeChampionship, makeState, makeTv } from '../test-utils'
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

test('dragging a TV by its title onto another one puts it in that place', () => {
  const third = makeTv({ name: 'TV Lateral', display: { id: 3, label: 'LG', width: 1920, height: 1080 } })
  const lg: DisplayInfo = { id: 3, label: 'LG', primary: false, bounds: { x: 3840, y: 0, width: 1920, height: 1080 } }
  board(makeState({ tvs: [connected, third] }), [notebook, samsung, lg])
  // Lay the two cards side by side for the hit test.
  const cards = [...document.querySelectorAll<HTMLElement>('[data-tv-id]')]
  cards.forEach((el, i) => {
    el.getBoundingClientRect = () => ({ left: i * 420, right: i * 420 + 400, top: 0, bottom: 500, width: 400, height: 500, x: i * 420, y: 0, toJSON: () => ({}) }) as DOMRect
  })
  const title = screen.getByRole('heading', { name: 'TV Lateral' })
  fireEvent.pointerDown(title, { clientX: 500, clientY: 20, pointerId: 1, button: 0 })
  fireEvent.pointerMove(title, { clientX: 300, clientY: 30, pointerId: 1 })
  fireEvent.pointerMove(title, { clientX: 100, clientY: 40, pointerId: 1 })
  fireEvent.pointerUp(title, { clientX: 100, clientY: 40, pointerId: 1 })
  expect(dispatch).toHaveBeenCalledWith({ type: 'tv/move', id: third.id, toIndex: 0 })
})

test('a click on the title without moving does not move the TV, and the gear still opens its settings', () => {
  const onTvSettings = vi.fn()
  render(<TvBoard state={makeState({ tvs: [connected] })} now={0} displays={[notebook, samsung]} onOpenSettings={vi.fn()} onTvSettings={onTvSettings} />)
  const title = screen.getByRole('heading', { name: 'TV Entrada' })
  fireEvent.pointerDown(title, { clientX: 10, clientY: 10, pointerId: 1, button: 0 })
  fireEvent.pointerUp(title, { clientX: 11, clientY: 10, pointerId: 1 })
  expect(dispatch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Configurações da TV Entrada' }))
  expect(onTvSettings).toHaveBeenCalledWith(connected.id)
})

test('while dragging, the card that makes room glides from its old place (it does not jump)', () => {
  const third = makeTv({ name: 'TV Lateral', display: { id: 3, label: 'LG', width: 1920, height: 1080 } })
  const lg: DisplayInfo = { id: 3, label: 'LG', primary: false, bounds: { x: 3840, y: 0, width: 1920, height: 1080 } }
  // Lay the cards out by their place in the board, as the browser would.
  const slotOf = (el: HTMLElement) => Array.from(el.parentElement?.children ?? []).indexOf(el)
  const offsetLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.tvId ? slotOf(this) * 420 : 0
    }
  })
  try {
    board(makeState({ tvs: [connected, third] }), [notebook, samsung, lg])
    for (const el of document.querySelectorAll<HTMLElement>('[data-tv-id]')) {
      el.getBoundingClientRect = () => {
        const left = slotOf(el) * 420
        return { left, right: left + 400, top: 0, bottom: 500, width: 400, height: 500, x: left, y: 0, toJSON: () => ({}) } as DOMRect
      }
    }
    const title = screen.getByRole('heading', { name: 'TV Lateral' })
    fireEvent.pointerDown(title, { clientX: 500, clientY: 20, pointerId: 1, button: 0 })
    fireEvent.pointerMove(title, { clientX: 300, clientY: 30, pointerId: 1 })
    fireEvent.pointerMove(title, { clientX: 100, clientY: 40, pointerId: 1 })
    const moved = document.querySelector<HTMLElement>(`[data-tv-id="${connected.id}"]`)!
    // It now sits in the second place and slides there from the first one, slowly.
    expect(slotOf(moved)).toBe(1)
    expect(moved.style.transition).toContain('840ms')
  } finally {
    if (offsetLeft) Object.defineProperty(HTMLElement.prototype, 'offsetLeft', offsetLeft)
  }
})

const mainTv = () => makeTv({ name: 'Tela Principal', display: { id: 1, label: 'Tela integrada', width: 1920, height: 1080 } })

test('only the computer screen card has a hide button, and it hides the card from the panel', () => {
  board(makeState({ tvs: [mainTv(), connected] }))
  expect(screen.getAllByRole('button', { name: /Ocultar/ })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Ocultar Tela Principal' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { hideMainTv: true } })
})

test('with the computer screen hidden its card is gone and a line brings it back', () => {
  const s = makeState({ tvs: [mainTv(), connected] })
  board({ ...s, settings: { ...s.settings, hideMainTv: true } })
  expect(screen.queryByRole('heading', { name: 'Tela Principal' })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'TV Entrada' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar Tela Principal' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { hideMainTv: false } })
})

describe('with more than two TVs the list is compact', () => {
  const lg: DisplayInfo = { id: 3, label: 'LG', primary: false, bounds: { x: 3840, y: 0, width: 1920, height: 1080 } }
  const aoc: DisplayInfo = { id: 4, label: 'AOC', primary: false, bounds: { x: 5760, y: 0, width: 1920, height: 1080 } }
  const tvA = makeTv({ name: 'TV Entrada', display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })
  const tvB = makeTv({ name: 'TV Lateral', display: { id: 3, label: 'LG', width: 1920, height: 1080 } })
  const tvC = makeTv({ name: 'TV Balcão', display: { id: 4, label: 'AOC', width: 1920, height: 1080 } })

  test('each TV is one line with what it shows; opening one closes the other', () => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const a = { ...tvA, slots: [magic.id] }
    board(makeState({ tvs: [a, tvB, tvC], championships: [magic] }), [notebook, samsung, lg, aoc])
    // Closed: no message fields, but the championship and its time are there.
    expect(screen.queryAllByLabelText('Mensagem na TV')).toHaveLength(0)
    expect(screen.getByRole('button', { name: /Abrir TV Entrada: MAGIC/ })).toHaveTextContent('50:00')
    expect(screen.getByRole('button', { name: /Abrir TV Balcão: tela de descanso/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir TV Entrada' }))
    expect(screen.getAllByLabelText('Mensagem na TV')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir TV Lateral' }))
    expect(screen.getAllByLabelText('Mensagem na TV')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Recolher TV Lateral' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Abrir TV Entrada' })).toHaveAttribute('aria-expanded', 'false')
  })

  test('with two TVs both stay open', () => {
    board(makeState({ tvs: [tvA, tvB] }), [notebook, samsung, lg])
    expect(screen.getAllByLabelText('Mensagem na TV')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /^Abrir/ })).not.toBeInTheDocument()
  })
})

test('each TV shows the number its screen gets from Identificar; one without a screen has none', () => {
  board(makeState({ settings: { ...makeState().settings, testMode: true }, tvs: [connected, phantom] }))
  expect(screen.getByLabelText('Tela 2')).toHaveTextContent(/^2$/)
  expect(screen.getAllByTestId('tv-card-number')).toHaveLength(1)
})

test('while the screens show their numbers, the numbers on the TVs light up too', () => {
  render(<TvBoard state={makeState({ tvs: [connected] })} now={0} displays={[notebook, samsung]} onOpenSettings={vi.fn()} onTvSettings={vi.fn()} identifying />)
  expect(screen.getByLabelText('Tela 2')).toHaveAttribute('data-lit')
})
