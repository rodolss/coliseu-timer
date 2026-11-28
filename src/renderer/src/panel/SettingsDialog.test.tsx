import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { installFakeApi, makeState, makeTv } from '../test-utils'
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


describe('SettingsDialog', () => {
  test('Adicionar TV creates a TV on the first free screen', async () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    await waitFor(() => expect(fake.api.listDisplays).toHaveBeenCalled())
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar TV' }))
    expect(fake.dispatch).toHaveBeenCalledWith({
      type: 'tv/create',
      name: 'TV 1',
      display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 }
    })
  })

  test('start with Windows and test mode', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Iniciar com o Windows'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { openAtLogin: false } })
    fireEvent.click(screen.getByLabelText('Modo de teste (TVs em janelas)'))
    expect(fake.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { testMode: true } })
  })

  test('warns when the Windows taskbar shows on a TV', async () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    expect(await screen.findByText(/Mostrar minha barra de tarefas em todas as telas/)).toBeInTheDocument()
  })

  test('turns every TV picture at once', () => {
    render(<SettingsDialog state={state} onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Girar imagem de todas as TVs'), { target: { value: '90' } })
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
    expect(screen.getByLabelText('Girar imagem de todas as TVs')).toHaveValue('mixed')
  })
})
