import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { Championship, Tv } from '@shared/model'
import { installFakeApi, makeChampionship, makeState, makeTv } from '../test-utils'
import { DRAG_TYPE, TvCard } from './TvCard'

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
beforeEach(() => {
  dispatch = installFakeApi(makeState()).dispatch
})

const NOW = 1_000_000
const samsung: DisplayInfo = { id: 2, label: 'SAMSUNG', primary: false, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }

function renderTv(tv: Tv, championships: Championship[], display: DisplayInfo | null | undefined = samsung) {
  return render(<TvCard tv={tv} championships={championships} now={NOW} display={display} />)
}

describe('TvCard', () => {
  test('layout buttons change how many slots the TV has', () => {
    const tv = makeTv()
    renderTv(tv, [])
    fireEvent.click(screen.getByRole('button', { name: '2 espaços' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/setLayout', id: tv.id, layout: 2 })
  })

  test('an empty slot lets you pick a championship', () => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const tv = makeTv()
    renderTv(tv, [magic])
    fireEvent.change(screen.getByRole('combobox', { name: 'Escolher campeonato para o espaço 1' }), {
      target: { value: magic.id }
    })
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/assignSlot', tvId: tv.id, slot: 0, championshipId: magic.id })
  })

  test('dropping a championship card on a slot assigns it', () => {
    const magic = makeChampionship()
    const tv = makeTv({ layout: 2, slots: [null, null] })
    renderTv(tv, [magic])
    const slot = screen.getAllByTestId('mini-slot')[1]!
    fireEvent.drop(slot, { dataTransfer: { types: [DRAG_TYPE], getData: () => magic.id } })
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/assignSlot', tvId: tv.id, slot: 1, championshipId: magic.id })
  })

  test('a filled slot can be cleared', () => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const tv = makeTv({ slots: [magic.id] })
    renderTv(tv, [magic])
    fireEvent.click(screen.getByRole('button', { name: 'Tirar MAGIC desta TV' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/assignSlot', tvId: tv.id, slot: 0, championshipId: null })
  })

  test('the TV message is saved when leaving the field', () => {
    const tv = makeTv()
    renderTv(tv, [])
    const input = screen.getByRole('textbox', { name: 'Mensagem na TV' })
    fireEvent.change(input, { target: { value: 'Pareamentos no mural' } })
    fireEvent.blur(input)
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tv.id, patch: { message: 'Pareamentos no mural' } })
  })

  test('warns when the TV screen is disconnected', () => {
    renderTv(makeTv({ name: 'TV Fundo' }), [], null)
    expect(screen.getByText('Tela desconectada')).toBeInTheDocument()
  })

  test('a filled slot can start its timer from the mini view', () => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const tv = makeTv({ slots: [magic.id] })
    renderTv(tv, [magic])
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar MAGIC' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'timer/toggle', id: magic.id })
  })
})

describe('Liberar tela', () => {
  test('releases a TV that is on top of its screen', () => {
    const tv = makeTv({ name: 'TV Fundo' })
    renderTv(tv, [])
    fireEvent.click(screen.getByRole('button', { name: 'Liberar tela' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tv.id, patch: { released: true } })
  })

  test('a released TV can be put back on top', () => {
    const tv = makeTv({ released: true })
    renderTv(tv, [])
    expect(screen.getByText('Tela liberada: outras janelas podem ficar na frente do timer')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Manter por cima' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tv.id, patch: { released: false } })
  })

  test('no button when the TV is not fullscreen on its own screen', () => {
    renderTv(makeTv(), [], null)
    expect(screen.queryByRole('button', { name: 'Liberar tela' })).not.toBeInTheDocument()
  })
})

describe('rotated TVs in the panel', () => {
  const portraitScreen: DisplayInfo = { ...samsung, bounds: { x: 0, y: 0, width: 1080, height: 1920 } }

  test('a landscape screen turned 90° shows a standing preview', () => {
    const { container } = renderTv(makeTv({ rotation: 90 }), [])
    expect(container.querySelector('.mini-screen--portrait')).not.toBeNull()
  })

  test('a portrait screen turned 90° shows a lying preview', () => {
    const { container } = renderTv(makeTv({ rotation: 270 }), [], portraitScreen)
    expect(container.querySelector('.mini-screen--portrait')).toBeNull()
  })
})

test('the gear opens the settings of that TV', () => {
  const onSettings = vi.fn()
  const tv = makeTv({ name: 'TV Fundo' })
  render(<TvCard tv={tv} championships={[]} now={NOW} display={samsung} onSettings={onSettings} />)
  fireEvent.click(screen.getByRole('button', { name: 'Configurações da TV Fundo' }))
  expect(onSettings).toHaveBeenCalled()
})

describe('choosing a championship for an empty slot', () => {
  test('the list leaves out championships already on this TV', () => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const poke = makeChampionship({ name: 'POKEMON' })
    const tv = makeTv({ layout: 2, slots: [magic.id, null] })
    renderTv(tv, [magic, poke])
    const select = screen.getByRole('combobox', { name: 'Escolher campeonato para o espaço 2' })
    const names = Array.from((select as HTMLSelectElement).options).map((o) => o.textContent)
    expect(names.some((n) => n?.startsWith('POKEMON'))).toBe(true)
    expect(names.some((n) => n?.startsWith('MAGIC'))).toBe(false)
  })

  test('says so when every championship is already on this TV', () => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const tv = makeTv({ layout: 2, slots: [magic.id, null] })
    renderTv(tv, [magic])
    expect(screen.getByRole('option', { name: 'Todos os campeonatos já estão nesta TV' })).toBeInTheDocument()
  })

  test('dropping a championship that is already on this TV does nothing', () => {
    const magic = makeChampionship()
    const tv = makeTv({ layout: 2, slots: [magic.id, null] })
    renderTv(tv, [magic])
    const empty = screen.getAllByTestId('mini-slot')[1]!
    fireEvent.drop(empty, { dataTransfer: { types: [DRAG_TYPE], getData: () => magic.id } })
    expect(dispatch).not.toHaveBeenCalled()
  })
})
