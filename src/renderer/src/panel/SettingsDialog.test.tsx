import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { installFakeApi, makeState, makeTv } from '../test-utils'
import { AlarmPlayer } from '../audio/AlarmPlayer'
import { SettingsDialog } from './SettingsDialog'

const notebook: DisplayInfo = { id: 1, label: 'Tela integrada', primary: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
const samsung: DisplayInfo = {
  id: 2,
  label: 'SAMSUNG',
  primary: false,
  bounds: { x: 1920, y: 0, width: 1920, height: 1080 },
  taskbar: true
}

let state: AppState
let fake: ReturnType<typeof installFakeApi>

beforeEach(() => {
  state = makeState({ tvs: [makeTv({ name: 'TV Entrada' })] })
  fake = installFakeApi(state)
  fake.api.listDisplays = vi.fn(() => Promise.resolve([notebook, samsung]))
})

/** The settings show one section at a time: open the one with this name. */
const goTo = (name: string) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(name) }))

describe('SettingsDialog', () => {
  test('TVs are not added by hand: every connected screen shows up on its own', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: '+ Adicionar TV' })).not.toBeInTheDocument()
  })

  test('start with Windows and test mode', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    goTo('Computador')
    fireEvent.click(screen.getByLabelText('Iniciar com o Windows'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { openAtLogin: false } })
    fireEvent.click(screen.getByLabelText(/Modo de teste/))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { testMode: true } })
  })

  test('warns when the Windows taskbar shows on a TV', async () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    expect(await screen.findByText(/Mostrar minha barra de tarefas em todas as telas/)).toBeInTheDocument()
  })

  test('turns every TV picture at once', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Girar imagem de todas as TVs' })).getByRole('radio', { name: 'Girar 90° para a direita' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tvs/updateAll', patch: { rotation: 90 } })
  })

  test('turns the alarm off on every TV at once', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Tocar alarme em todas as TVs'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tvs/updateAll', patch: { alarmOnTv: false } })
  })

  test('sends one message to every TV', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Mensagem em todas as TVs'), { target: { value: 'Pausa de 10 minutos' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar para todas' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tvs/updateAll', patch: { message: 'Pausa de 10 minutos' } })
  })

  test('says when the TVs are set differently', () => {
    const s = makeState({ tvs: [makeTv({ rotation: 0 }), makeTv({ rotation: 90 })] })
    installFakeApi(s)
    render(<SettingsDialog state={s} onClose={vi.fn()} />)
    const picker = screen.getByRole('radiogroup', { name: 'Girar imagem de todas as TVs' })
    expect(within(picker).queryByRole('radio', { checked: true })).not.toBeInTheDocument()
    expect(screen.getByText('Cada TV de um jeito. Escolha uma para igualar.')).toBeInTheDocument()
  })
})

describe('the store', () => {
  const CAPACITY = 'Capacidade da loja (jogadores ao mesmo tempo)'

  test('its capacity, in players: 108 is 54 tables of two', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    goTo('Sua loja')
    const input = screen.getByLabelText(CAPACITY)
    expect(input).toHaveValue(108)
    expect(screen.getByText(/54 mesas de 2 jogadores/)).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '80' } })
    fireEvent.blur(input)
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { storeCapacity: 80 } })
  })

  test('a capacity that is not a number of players goes back to the saved one', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    goTo('Sua loja')
    const input = screen.getByLabelText(CAPACITY)
    fireEvent.change(input, { target: { value: '1' } })
    fireEvent.blur(input)
    expect(fake.dispatch).not.toHaveBeenCalled()
    expect(input).toHaveValue(108)
  })
})

describe('tournaments', () => {
  test('the usual break between rounds, in minutes', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    const input = screen.getByLabelText('Intervalo entre rodadas (min)')
    expect(input).toHaveValue(10)
    fireEvent.change(input, { target: { value: '15' } })
    fireEvent.blur(input)
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { roundBreakMs: 15 * 60_000 } })
  })

  test('the history of ended tournaments lists them, newest first, and each can be deleted', () => {
    const day = (d: number, h: number) => new Date(2026, 10, d, h, 0).getTime()
    const withHistory = {
      ...state,
      history: [
        { id: 'r1', name: 'Standard', game: 'magic', rounds: 4, startedAt: day(20, 14), endedAt: day(20, 18), durationMs: 4 * 3_600_000, players: null },
        { id: 'r2', name: 'Pré-release', game: 'pokemon', rounds: 5, startedAt: day(27, 9), endedAt: day(27, 14), durationMs: (5 * 60 + 12) * 60_000, players: null }
      ]
    }
    render(<SettingsDialog state={withHistory} onClose={vi.fn()} />)
    goTo('Torneios')
    fireEvent.click(screen.getByRole('button', { name: 'Histórico de torneios (2)' }))
    const rows = screen.getAllByTestId('history-row').map((r) => r.textContent)
    expect(rows[0]).toContain('27/11/2026')
    expect(rows[0]).toContain('Pokémon TCG · Pré-release')
    expect(rows[0]).toContain('5 rodadas')
    expect(rows[0]).toContain('5h 12min')
    expect(rows[1]).toContain('Magic: The Gathering · Standard')
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Standard de 20/11/2026' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'history/remove', id: 'r1' })
  })

  test('empty history', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    goTo('Torneios')
    fireEvent.click(screen.getByRole('button', { name: 'Histórico de torneios (0)' }))
    expect(screen.getByText(/Nenhum torneio encerrado ainda/)).toBeInTheDocument()
  })
})

test('settings show the version and how updates are going', async () => {
  render(<SettingsDialog state={state} onClose={vi.fn()} />)
  expect(await screen.findByText('Versão 1.1.0 · atualizado')).toBeInTheDocument()
})

describe('your store', () => {
  test('the store name shown on the TVs and the panel', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    const name = screen.getByLabelText('Nome da loja')
    expect(name).toHaveValue('ColiseuTCG')
    fireEvent.change(name, { target: { value: 'Loja do Zé' } })
    fireEvent.blur(name)
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { storeName: 'Loja do Zé' } })
  })

  test('a logo of their own, and back to the Coliseu one', async () => {
    fake.api.pickMedia = vi.fn(() => Promise.resolve({ file: 'logo-ze.png', label: 'logo-ze.png' }))
    const { rerender } = render(<SettingsDialog state={state} onClose={vi.fn()} />)
    goTo('Sua loja')
    fireEvent.click(screen.getByRole('button', { name: 'Escolher logo da loja…' }))
    await vi.waitFor(() => expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { storeLogo: 'logo-ze.png' } }))
    rerender(<SettingsDialog state={{ ...state, settings: { ...state.settings, storeLogo: 'logo-ze.png' } }} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Usar o logo do Coliseu' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { storeLogo: null } })
  })
})

test("the store's usual check-in link, used when a tournament has none", () => {
  render(<SettingsDialog state={state} onClose={vi.fn()} />)
  const field = screen.getByLabelText('Link padrão do check-in')
  fireEvent.change(field, { target: { value: 'coliseu.gg/checkin' } })
  fireEvent.blur(field)
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { checkinUrl: 'https://coliseu.gg/checkin' } })
})

test('spoken announcements can be turned off (on by default)', () => {
  render(<SettingsDialog state={state} onClose={vi.fn()} />)
  goTo('Computador')
  goTo('Alarmes')
  const box = screen.getByRole('switch', { name: 'Avisos falados' })
  expect(box).toBeChecked()
  fireEvent.click(box)
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { voiceAnnouncements: false } })
})

test('the calendar screens can be turned off on every TV at once', () => {
  render(<SettingsDialog state={state} onClose={vi.fn()} />)
  fireEvent.click(screen.getByLabelText('Próximos torneios'))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tvs/updateAll', patch: { showUpcoming: false } })
})

test('the desktop widget can be turned off (on by default)', () => {
  render(<SettingsDialog state={state} onClose={vi.fn()} />)
  goTo('Computador')
  const box = screen.getByRole('switch', { name: 'Widget do timer na área de trabalho' })
  expect(box).toBeChecked()
  fireEvent.click(box)
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { showWidget: false } })
})

test('the desktop widget can go back to its corner once it was dragged away', () => {
  const moved = { ...state, settings: { ...state.settings, widgetPlace: { x: 40, y: 60, anchor: 'top' as const } } }
  const { rerender } = render(<SettingsDialog state={moved} onClose={vi.fn()} />)
  goTo('Computador')
  fireEvent.click(screen.getByRole('button', { name: 'Voltar o widget para o canto' }))
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { widgetPlace: null } })
  rerender(<SettingsDialog state={state} onClose={vi.fn()} />)
  expect(screen.getByRole('button', { name: 'Voltar o widget para o canto' })).toBeDisabled()
})

test('Modo leve can be turned on in Computador, and says how much memory this computer has', async () => {
  render(<SettingsDialog state={state} onClose={vi.fn()} />)
  goTo('Computador')
  const box = screen.getByRole('switch', { name: 'Modo leve' })
  expect(box).not.toBeChecked()
  expect(await screen.findByText(/este tem 8 GB\./)).toBeInTheDocument()
  fireEvent.click(box)
  expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { liteMode: true } })
})

describe('alarm settings', () => {
  const open = (s = state) => {
    render(<SettingsDialog state={s} onClose={vi.fn()} />)
    goTo('Alarmes')
  }

  test('each situation is chosen in its own field, for every game', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Mais toques ao fim do tempo' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'alarms/set', timeUp: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Menos toques ao fim do tempo extra' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'alarms/set', final: 1 })
    expect(screen.queryByRole('button', { name: 'Igualar todos' })).not.toBeInTheDocument()
  })

  test('a model with its own numbers is pointed out, and can be made equal', () => {
    open({ ...state, presets: state.presets.map((p, i) => (i === 0 ? { ...p, alarmPlaysTimeUp: 5 } : p)) })
    fireEvent.click(screen.getByRole('button', { name: 'Igualar todos' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'alarms/set', timeUp: 1, final: 2, sound: { kind: 'builtin', id: 'classic' }, volume: 1 })
  })
})

describe('everything about the alarms is in one place', () => {
  // jsdom plays no sound.
  beforeEach(() => {
    vi.spyOn(AlarmPlayer.prototype, 'preview').mockImplementation(() => {})
  })

  const open = () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    goTo('Alarmes')
  }

  test('sound and volume for every game', () => {
    open()
    fireEvent.click(screen.getByRole('radio', { name: 'Sino' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'alarms/set', sound: { kind: 'builtin', id: 'bell' } })
    // Chosen by ear: picking it plays it.
    expect(AlarmPlayer.prototype.preview).toHaveBeenCalledWith({ kind: 'builtin', id: 'bell' }, 1, '')
    const volume = screen.getByRole('slider', { name: /Volume do alarme/ })
    fireEvent.pointerUp(volume)
    expect(fake.dispatch).toHaveBeenCalledTimes(1) // letting go without moving changes nothing
    fireEvent.change(volume, { target: { value: '40' } })
    fireEvent.pointerUp(volume)
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'alarms/set', volume: 0.4 })
    expect(screen.getByRole('button', { name: 'Testar som' })).toBeInTheDocument()
  })

  test('the outputs, the TVs and the spoken notices are here, once', () => {
    open()
    expect(screen.getByRole('combobox', { name: 'Saída de som do notebook' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Saída de som de todas as TVs' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Tocar alarme em todas as TVs' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Avisos falados' })).toBeInTheDocument()
    expect(screen.getAllByText('Saída de som do notebook')).toHaveLength(1)
  })
})

describe('the settings are clear and answer every change', () => {
  test('a change says it was saved', () => {
    const { rerender } = render(<SettingsDialog state={state} onClose={vi.fn()} />)
    expect(screen.queryByText('Salvo')).not.toBeInTheDocument()
    rerender(<SettingsDialog state={{ ...state, settings: { ...state.settings, lockMouse: false } }} onClose={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Salvo')
  })

  test('a ready-made message goes to every TV in one click', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Última rodada' }))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tvs/updateAll', patch: { message: 'Última rodada' } })
  })

  test('TVs that differ say so, and one click makes them alike', () => {
    render(<SettingsDialog state={{ ...state, tvs: [makeTv({ showToday: true }), makeTv({ showToday: false })] }} onClose={vi.fn()} />)
    const box = screen.getByRole('switch', { name: 'Torneios de hoje' })
    expect(box).not.toBeChecked()
    expect(screen.getByText(/Cada TV de um jeito/)).toBeInTheDocument()
    fireEvent.click(box)
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'tvs/updateAll', patch: { showToday: true } })
  })

  test('Modo leve also stills the settings', () => {
    render(<SettingsDialog state={{ ...state, settings: { ...state.settings, liteMode: true } }} onClose={vi.fn()} />)
    expect(screen.getByTestId('settings')).toHaveClass('settings-layout--still')
  })
})
