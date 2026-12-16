import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { Championship, Tv } from '@shared/model'
import { pauseTimer, startTimer } from '@shared/timer'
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
    fireEvent.click(screen.getByRole('button', { name: 'Pular' }))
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


describe('adding championships to a TV', () => {
  test('there are no layout buttons: the TV arranges itself', () => {
    renderTv(makeTv(), [])
    expect(screen.queryByRole('button', { name: '2 espaços' })).not.toBeInTheDocument()
  })

  test('a new championship is picked from a menu of those not on the TV yet, each with its game', () => {
    const onTv = makeChampionship({ name: 'Commander', image: 'logo:magic' })
    const magic = makeChampionship({ name: 'Standard', image: 'logo:magic', round: 2, totalRounds: 4 })
    const lorcana = makeChampionship({ name: 'Standard', image: 'logo:lorcana' })
    const tv = makeTv({ slots: [onTv.id] })
    renderTv(tv, [onTv, magic, lorcana])
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar campeonato nesta TV' }))
    const menu = screen.getByRole('menu', { name: 'Campeonatos para esta TV' })
    const items = within(menu).getAllByRole('menuitem')
    expect(items).toHaveLength(2) // Commander is already on the TV
    expect(items[0]).toHaveTextContent('Standard')
    expect(items[0]).toHaveTextContent('Magic: The Gathering')
    expect(items[0]).toHaveTextContent(/rodada 2 de 4/i)
    expect(items[0]!.querySelector('img')).toHaveAttribute('src', expect.stringContaining('magic'))
    expect(items[1]).toHaveTextContent('Disney Lorcana')
    fireEvent.click(items[1]!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/addChampionship', tvId: tv.id, championshipId: lorcana.id })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  test('each championship says how it is going', () => {
    const ready = makeChampionship({ name: 'A' })
    const ended = { ...makeChampionship({ name: 'B' }), ended: true }
    renderTv(makeTv(), [ready, ended])
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar campeonato nesta TV' }))
    const [a, b] = screen.getAllByRole('menuitem')
    expect(a).toHaveTextContent('Pronto')
    expect(b).toHaveTextContent('Encerrado')
  })

  test('Esc closes the menu without adding anything', () => {
    renderTv(makeTv(), [makeChampionship()])
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar campeonato nesta TV' }))
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('says so when every championship is already on the TV', () => {
    const magic = makeChampionship()
    renderTv(makeTv({ slots: [magic.id] }), [magic])
    expect(screen.getByRole('button', { name: 'Todos os campeonatos já estão nesta TV' })).toBeDisabled()
  })

  test('a TV with four championships is full', () => {
    const cs = [makeChampionship(), makeChampionship(), makeChampionship(), makeChampionship()]
    renderTv(makeTv({ layout: 4, slots: cs.map((c) => c.id) }), [...cs, makeChampionship()])
    expect(screen.queryByRole('button', { name: '+ Adicionar campeonato nesta TV' })).not.toBeInTheDocument()
    expect(screen.getByText('TV cheia: até 4 campeonatos por TV')).toBeInTheDocument()
  })

  test('dropping a championship on the add area adds it', () => {
    const magic = makeChampionship()
    const tv = makeTv()
    renderTv(tv, [magic])
    fireEvent.drop(screen.getByTestId('tv-add'), { dataTransfer: { types: [DRAG_TYPE], getData: () => magic.id } })
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/addChampionship', tvId: tv.id, championshipId: magic.id })
  })

  test('dropping a championship on a shown one replaces it', () => {
    const magic = makeChampionship()
    const poke = makeChampionship()
    const tv = makeTv({ slots: [magic.id] })
    renderTv(tv, [magic, poke])
    fireEvent.drop(screen.getByTestId('mini-slot'), { dataTransfer: { types: [DRAG_TYPE], getData: () => poke.id } })
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/assignSlot', tvId: tv.id, slot: 0, championshipId: poke.id })
  })

  test('dropping a championship already on the TV does nothing', () => {
    const magic = makeChampionship()
    const tv = makeTv({ slots: [magic.id] })
    renderTv(tv, [magic])
    fireEvent.drop(screen.getByTestId('tv-add'), { dataTransfer: { types: [DRAG_TYPE], getData: () => magic.id } })
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('a championship in a light color gets dark text on its buttons in the preview', () => {
    const magic = makeChampionship({ color: '#ffffff' })
    renderTv(makeTv({ layout: 1, slots: [magic.id] }), [magic])
    expect(screen.getByTestId('mini-slot').style.getPropertyValue('--on-c')).toBe('#111111')
  })

  test('the preview shows only the championships on the TV, and a resting screen when none', () => {
    const magic = makeChampionship()
    const { unmount } = renderTv(makeTv({ layout: 1, slots: [magic.id] }), [magic])
    expect(screen.getAllByTestId('mini-slot')).toHaveLength(1)
    unmount()
    renderTv(makeTv(), [])
    expect(screen.queryByTestId('mini-slot')).not.toBeInTheDocument()
    expect(screen.getByText('Tela de descanso')).toBeInTheDocument()
  })
})

test('with no championship created yet, the add list says so', () => {
  renderTv(makeTv(), [])
  expect(screen.getByRole('button', { name: 'Nenhum campeonato criado ainda' })).toBeDisabled()
})

describe('TV messages', () => {
  test('a ready-made message goes to the TV in one click, and a second click takes it off', () => {
    const tv = makeTv({ name: 'TV Fundo' })
    const { rerender } = renderTv(tv, [])
    fireEvent.click(screen.getByRole('button', { name: 'Pausa de 10 minutos' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tv.id, patch: { message: 'Pausa de 10 minutos' } })
    rerender(<TvCard tv={{ ...tv, message: 'Pausa de 10 minutos' }} championships={[]} now={NOW} display={samsung} />)
    fireEvent.click(screen.getByRole('button', { name: 'Pausa de 10 minutos' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'tv/update', id: tv.id, patch: { message: '' } })
  })

  test('a message on the TV can be cleared', () => {
    const tv = makeTv({ name: 'TV Fundo', message: 'Volta às 15h' })
    renderTv(tv, [])
    fireEvent.click(screen.getByRole('button', { name: 'Tirar a mensagem da TV Fundo' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/update', id: tv.id, patch: { message: '' } })
  })
})

test('the TV chips carry the timer phase; an ended tournament has none', () => {
  const base = makeChampionship({ name: 'MAGIC', durationMs: 50 * 60_000 })
  const late = { ...base, timer: startTimer(base.timer, NOW - 47 * 60_000) }
  const done = { ...makeChampionship({ name: 'POKEMON' }), ended: true }
  const tv = makeTv({ layout: 2, slots: [late.id, done.id] })
  const { container } = render(<TvCard tv={tv} championships={[late, done]} now={NOW} display={samsung} collapsible open={false} />)
  const chips = [...container.querySelectorAll('.tv-chip')]
  expect(chips.map((c) => c.getAttribute('data-phase'))).toEqual(['warn', null])
})

test('a chip paused in extra time stays red and says it is paused', () => {
  const base = makeChampionship({ name: 'MAGIC', durationMs: 50 * 60_000 })
  const paused = { ...base, timer: pauseTimer(startTimer(base.timer, NOW - 52 * 60_000), NOW) }
  const running = { ...makeChampionship({ name: 'POKEMON', durationMs: 50 * 60_000 }), timer: startTimer(base.timer, NOW - 52 * 60_000) }
  const tv = makeTv({ layout: 2, slots: [paused.id, running.id] })
  const { container } = render(<TvCard tv={tv} championships={[paused, running]} now={NOW} display={samsung} collapsible open={false} />)
  const chips = [...container.querySelectorAll('.tv-chip')]
  expect(chips.map((c) => [c.getAttribute('data-phase'), c.hasAttribute('data-paused')])).toEqual([
    ['over', true],
    ['over', false]
  ])
})

describe('sharing content on a screen', () => {
  const source = { id: 'window:1', name: 'Pareamento', thumbnail: 'data:,', icon: null }
  const two = [{ id: 'a', name: 'TV A' }, { id: 'b', name: 'TV B' }]
  const open = async () => {
    const fake = installFakeApi(makeState())
    fake.api.listWindows = async () => [source]
    dispatch = fake.dispatch
    render(<TvCard tv={makeTv({ id: 'a', name: 'TV A' })} championships={[]} now={NOW} display={samsung} shareTargets={two} />)
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar Conteúdo' }))
    await screen.findByRole('button', { name: 'Ao vivo: Pareamento' })
  }

  test('the clicked screen comes checked', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Ao vivo: Pareamento' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { tvs: ['a'] }, content: { kind: 'live', source: 'window:1', name: 'Pareamento' }, mode: 'replace' })
  })

  test('"Todas" shares on every screen, and with none checked nothing can be picked', async () => {
    await open()
    fireEvent.click(screen.getByRole('checkbox', { name: 'TV A' }))
    expect(screen.getByRole('button', { name: 'Ao vivo: Pareamento' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Todas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ao vivo: Pareamento' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { tvs: ['a', 'b'] }, content: { kind: 'live', source: 'window:1', name: 'Pareamento' }, mode: 'replace' })
  })

  test('the card says what is shared and takes it off', () => {
    render(<TvCard tv={makeTv({ id: 'a', shares: [{ kind: 'print', file: 'p.png', until: null }] })} championships={[]} now={NOW} display={samsung} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/remove', target: { tvs: ['a'] }, key: 'print:p.png' })
  })
})

describe('two things shared on a screen', () => {
  const source = { id: 'window:2', name: 'Classificação', thumbnail: 'data:,', icon: null }
  const one = { kind: 'print' as const, file: 'p.png', until: null }
  const two = [one, { kind: 'live' as const, source: 'w1', name: 'Pareamento' }]
  const render2 = (shares: Tv['shares']) => {
    const fake = installFakeApi(makeState())
    fake.api.listWindows = async () => [source]
    dispatch = fake.dispatch
    render(<TvCard tv={makeTv({ id: 'a', shares })} championships={[]} now={NOW} display={samsung} />)
  }
  const pickLive = async () => fireEvent.click(await screen.findByRole('button', { name: 'Ao vivo: Classificação' }))
  const content = { kind: 'live', source: 'window:2', name: 'Classificação' }

  test('a second one is added beside the first', async () => {
    render2([one])
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar outro' }))
    await pickLive()
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { tvs: ['a'] }, content, mode: 'add' })
  })

  test('with two, each has its own swap and remove, and no third fits', async () => {
    render2(two)
    expect(screen.queryByRole('button', { name: 'Adicionar outro' })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remover' })[1]!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/remove', target: { tvs: ['a'] }, key: 'live:w1' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Trocar Conteúdo' })[0]!)
    await pickLive()
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { tvs: ['a'] }, content, mode: { swap: 'print:p.png' } })
  })
})
