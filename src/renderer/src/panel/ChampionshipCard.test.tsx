import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { Championship } from '@shared/model'
import { acknowledgeTimer, pauseTimer, startTimer, tickTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { ChampionshipCard } from './ChampionshipCard'

let dispatch: ReturnType<typeof installFakeApi>['dispatch']
beforeEach(() => {
  dispatch = installFakeApi(makeState()).dispatch
})

const NOW = 1_000_000

/** Edit, reset, end and remove wait in the card's "⋯" menu. */
function menuAction(name: string, action: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name: `Mais ações de ${name}` }))
  fireEvent.click(screen.getByRole('menuitem', { name: action }))
}

function renderCard(c: Championship, extra: { tvNames?: string[]; onEdit?: () => void } = {}) {
  return render(<ChampionshipCard championship={c} now={NOW} tvNames={extra.tvNames ?? []} onEdit={extra.onEdit ?? vi.fn()} />)
}

const running = (c: Championship): Championship => ({ ...c, timer: startTimer(c.timer, NOW - 1000) })
/** A round that was started, then paused. */
const paused = (c: Championship): Championship => ({ ...c, timer: pauseTimer(startTimer(c.timer, NOW - 2000), NOW - 1000) })

describe('ChampionshipCard', () => {
  test('Iniciar toggles the timer', () => {
    const c = makeChampionship()
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'timer/toggle', id: c.id })
  })

  test('the card says how many players the tournament has, once told', () => {
    renderCard(makeChampionship({ name: 'Modern', players: 12 }))
    expect(screen.getByText('12 jogadores')).toBeInTheDocument()
  })

  test('a card without players told says nothing about them', () => {
    renderCard(makeChampionship({ name: 'Modern' }))
    expect(screen.queryByText(/jogador/)).not.toBeInTheDocument()
  })

  test('a running timer shows Pausar', () => {
    renderCard(running(makeChampionship()))
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument()
  })

  test.each([
    ['+30s', 30000],
    ['+1min', 60000],
    ['+5min', 300000]
  ])('%s adds time', (label, ms) => {
    const c = makeChampionship()
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'timer/add', id: c.id, ms })
  })

  test('a finished, unconfirmed timer offers Confirmar término', () => {
    const base = makeChampionship({ overtimeDurationMs: 0 })
    const c = { ...base, timer: tickTimer(startTimer({ ...base.timer, overtimeDurationMs: 0 }, 0), base.durationMs) }
    expect(c.timer.status).toBe('finished')
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: /Confirmar término/ }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'timer/acknowledge', id: c.id })
  })

  test('Reiniciar asks for confirmation while running', () => {
    const c = running(makeChampionship({ name: 'MAGIC' }))
    renderCard(c)
    menuAction('MAGIC', /^Reiniciar/)
    expect(dispatch).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: 'Reiniciar MAGIC?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reiniciar timer' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'timer/reset', id: c.id })
  })

  test('Reiniciar on a paused timer resets right away', () => {
    const c = makeChampionship()
    renderCard(c)
    menuAction('MAGIC', /^Reiniciar/)
    expect(dispatch).toHaveBeenCalledWith({ type: 'timer/reset', id: c.id })
  })

  test('Próxima rodada asks for confirmation while running', () => {
    const c = running(makeChampionship({ name: 'POKEMON', round: 2 }))
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }))
    const dialog = screen.getByRole('dialog', { name: 'Avançar POKEMON para a rodada 3?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Avançar rodada' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/nextRound', id: c.id })
  })

  test('Próxima rodada goes straight on when the round was started and is paused', () => {
    const c = paused(makeChampionship())
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/nextRound', id: c.id })
  })

  test('Remover asks for confirmation', () => {
    const c = makeChampionship({ name: 'ONE PIECE', startedAt: 1 })
    renderCard(c)
    menuAction('ONE PIECE', /^Remover ONE PIECE/)
    const dialog = screen.getByRole('dialog', { name: 'Remover ONE PIECE?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover campeonato' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/remove', id: c.id })
  })

  test('cancelling a confirmation dispatches nothing', () => {
    const c = makeChampionship({ name: 'ONE PIECE', startedAt: 1 })
    renderCard(c)
    menuAction('ONE PIECE', /^Remover ONE PIECE/)
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(dispatch).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('the name is edited in place: Enter saves, Esc cancels', () => {
    const c = makeChampionship({ name: 'MAGIC' })
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Renomear MAGIC' }))
    const input = screen.getByRole('textbox', { name: 'Nome do campeonato' })
    fireEvent.change(input, { target: { value: 'MAGIC Modern' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/update', id: c.id, patch: { name: 'MAGIC Modern' } })

    dispatch.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Renomear MAGIC' }))
    const again = screen.getByRole('textbox', { name: 'Nome do campeonato' })
    fireEvent.change(again, { target: { value: 'outro' } })
    fireEvent.keyDown(again, { key: 'Escape' })
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('shows which TVs display it, and opens the editor', () => {
    const onEdit = vi.fn()
    renderCard(makeChampionship({ name: 'MAGIC' }), { tvNames: ['TV Entrada', 'TV Fundo'], onEdit })
    expect(screen.getByText('TV Entrada · TV Fundo')).toBeInTheDocument()
    menuAction('MAGIC', /^Editar MAGIC/)
    expect(onEdit).toHaveBeenCalled()
  })

  test('says when it is on no TV', () => {
    renderCard(makeChampionship())
    expect(screen.getByText('Fora das TVs')).toBeInTheDocument()
  })
})

describe('alarm play counter', () => {
  test('shows which play of the alarm is sounding', () => {
    const c = makeChampionship()
    render(
      <ChampionshipCard championship={c} now={NOW} tvNames={[]} onEdit={vi.fn()} alarm={{ played: 1, plays: 2, done: false }} />
    )
    expect(screen.getByText('Alarme tocando: 1 de 2')).toBeInTheDocument()
  })

  test('says when all plays are done', () => {
    const c = makeChampionship()
    render(<ChampionshipCard championship={c} now={NOW} tvNames={[]} onEdit={vi.fn()} alarm={{ played: 2, plays: 2, done: true }} />)
    expect(screen.getByText('Alarme tocou 2 de 2')).toBeInTheDocument()
  })

  test('nothing when no alarm is sounding', () => {
    renderCard(makeChampionship())
    expect(screen.queryByText(/Alarme to/)).not.toBeInTheDocument()
  })
})

test('Próxima rodada goes straight on while waiting for results (no overtime, past zero)', () => {
  const base = makeChampionship({ overtimeEnabled: false, overtimeDurationMs: 0, durationMs: 1000 })
  const c = { ...base, timer: startTimer({ ...base.timer, overtimeEnabled: false, overtimeDurationMs: 0 }, NOW - 60_000) }
  renderCard(c)
  fireEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'championship/nextRound', id: c.id })
})

describe('print on the TV', () => {
  test('Compartilhar Conteúdo opens the window list', async () => {
    const c = makeChampionship({ name: 'MAGIC' })
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar Conteúdo' }))
    expect(await screen.findByRole('dialog', { name: 'Conteúdo para MAGIC' })).toBeInTheDocument()
  })

  test('with a print on the TV it can be swapped or taken off', () => {
    const c = makeChampionship({ name: 'MAGIC', shares: [{ kind: 'print', file: 'print-1.png', until: null }] })
    renderCard(c)
    expect(screen.getByRole('button', { name: 'Trocar Conteúdo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/remove', target: { championship: c.id }, key: 'print:print-1.png' })
  })
})

test('the card says when the print leaves the TV', () => {
  const c = makeChampionship({ name: 'MAGIC', shares: [{ kind: 'print', file: 'print-1.png', until: NOW + 6 * 60_000 + 10_000 }] })
  renderCard(c)
  expect(screen.getByText('sai em 06:10')).toBeInTheDocument()
})

describe('end of the planned rounds', () => {
  const lastRoundOver = () => {
    const base = makeChampionship({ name: 'MAGIC', round: 4, totalRounds: 4, durationMs: 1000, overtimeDurationMs: 0 })
    return { ...base, timer: tickTimer(startTimer({ ...base.timer, overtimeDurationMs: 0 }, 0), 1000) }
  }

  test('when the last round is over the organizer can end the tournament or start one more round', () => {
    const c = lastRoundOver()
    renderCard(c)
    expect(screen.getByText('Última rodada concluída')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/end', id: c.id })
    fireEvent.click(screen.getByRole('button', { name: 'Mais uma rodada' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/nextRound', id: c.id })
  })

  test('nothing to decide while the last round is still running', () => {
    renderCard(makeChampionship({ round: 4, totalRounds: 4 }))
    expect(screen.queryByText('Última rodada concluída')).not.toBeInTheDocument()
  })

  test('an ended tournament shows it and how long it lasted, can still share content, and cannot be reopened', () => {
    const c = { ...lastRoundOver(), ended: true, startedAt: 0, endedAt: (3 * 60 + 42) * 60_000 }
    renderCard(c)
    expect(screen.getByText('Torneio encerrado')).toBeInTheDocument()
    expect(screen.getByText('Duração: 3h 42min')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Iniciar' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compartilhar Conteúdo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reabrir/ })).not.toBeInTheDocument()
  })
})

describe('Próxima rodada on the last planned round', () => {
  test('asks whether to end the tournament or release one more round', () => {
    const c = paused(makeChampionship({ name: 'MAGIC', round: 1, totalRounds: 1 }))
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }))
    expect(dispatch).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: 'Esta era a última rodada prevista' })
    expect(dialog).toHaveTextContent('MAGIC estava previsto para 1 rodada')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Encerrar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/end', id: c.id })
  })

  test('one more round can be released from there', () => {
    const c = paused(makeChampionship({ round: 3, totalRounds: 3 }))
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }))
    fireEvent.click(screen.getByRole('button', { name: 'Soltar mais uma rodada' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/nextRound', id: c.id })
  })

  test('also beyond the planned rounds', () => {
    renderCard(paused(makeChampionship({ round: 4, totalRounds: 3 })))
    fireEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }))
    expect(screen.getByRole('dialog', { name: 'Esta era a última rodada prevista' })).toBeInTheDocument()
  })
})

test('dialogs open over the whole window, not inside the card (the card lifts on hover)', () => {
  const c = paused(makeChampionship({ name: 'MAGIC', round: 1, totalRounds: 1 }))
  const { container } = renderCard(c)
  fireEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }))
  const dialog = screen.getByRole('dialog', { name: 'Esta era a última rodada prevista' })
  expect(container.contains(dialog)).toBe(false)
  expect(dialog.closest('.dialog-backdrop')!.parentElement).toBe(document.body)
})

describe('forecast of the end', () => {
  const at = new Date(2026, 10, 28, 18, 40).getTime()
  test('shows when the tournament should end and what it is based on', () => {
    const c = makeChampionship()
    render(<ChampionshipCard championship={c} now={NOW} tvNames={[]} onEdit={vi.fn()} forecast={{ at, basis: { kind: 'format', count: 6 } }} />)
    expect(screen.getByTestId('forecast')).toHaveTextContent('Término previsto ~18:40 · média de 6 torneios')
  })

  test('says when it comes from the preset', () => {
    render(<ChampionshipCard championship={makeChampionship()} now={NOW} tvNames={[]} onEdit={vi.fn()} forecast={{ at, basis: { kind: 'preset' } }} />)
    expect(screen.getByTestId('forecast')).toHaveTextContent('Término previsto ~18:40 · pelo tempo configurado')
  })

  test('from other formats of the same game', () => {
    render(<ChampionshipCard championship={makeChampionship()} now={NOW} tvNames={[]} onEdit={vi.fn()} forecast={{ at, basis: { kind: 'game', count: 1 } }} />)
    expect(screen.getByTestId('forecast')).toHaveTextContent('média de 1 torneio do jogo')
  })
})

describe('check-in open', () => {
  test('the start button is locked until the start time, with a countdown', () => {
    const c = makeChampionship({ name: 'Commander' })
    const until = NOW + (5 * 60 + 12) * 1000
    render(<ChampionshipCard championship={c} now={NOW} tvNames={[]} onEdit={vi.fn()} startLockedUntil={until} />)
    const start = screen.getByRole('button', { name: /Check-in aberto/ })
    expect(start).toBeDisabled()
    expect(start).toHaveTextContent(`Check-in até ${new Date(until).toTimeString().slice(0, 5)}`)
    expect(start).toHaveTextContent('libera em 05:12')
    fireEvent.click(start)
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'timer/toggle', id: c.id })
  })

  test('not locked: the usual start button', () => {
    renderCard(makeChampionship())
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeEnabled()
  })
})

test('removing a championship that came from the calendar says it cancels that day', () => {
  const c = makeChampionship({ name: 'Standard', startedAt: 1 })
  render(<ChampionshipCard championship={c} now={NOW} tvNames={[]} onEdit={vi.fn()} calendarDay="domingo, 29/11 às 16:55" />)
  menuAction('Standard', /^Remover Standard/)
  const dialog = screen.getByRole('dialog', { name: 'Remover Standard?' })
  expect(dialog).toHaveTextContent('Este campeonato vem do Calendário (domingo, 29/11 às 16:55)')
  expect(dialog).toHaveTextContent('Removê-lo cancela o torneio desse dia')
})

describe('check-in link on a calendar championship', () => {
  test('a championship from the calendar takes its own check-in link (each week its own)', () => {
    const c = makeChampionship({ name: 'Commander' })
    render(<ChampionshipCard championship={c} now={NOW} tvNames={[]} onEdit={vi.fn()} calendarDay="sexta, 04/12 às 19:00" checkinFallback="https://evento.link" />)
    const field = screen.getByLabelText('Link do check-in')
    expect(field).toHaveAttribute('placeholder', expect.stringContaining('https://evento.link'))
    fireEvent.change(field, { target: { value: 'forms.gle/semana-49' } })
    fireEvent.blur(field)
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/setCheckinUrl', id: c.id, url: 'forms.gle/semana-49' })
  })

  test('also for a championship made by hand (it is in check-in until it starts); not once started', () => {
    const { unmount } = renderCard(makeChampionship())
    expect(screen.getByLabelText('Link do check-in')).toBeInTheDocument()
    unmount()
    render(<ChampionshipCard championship={makeChampionship({ startedAt: NOW - 1000 })} now={NOW} tvNames={[]} onEdit={vi.fn()} calendarDay="sexta, 04/12 às 19:00" />)
    expect(screen.queryByLabelText('Link do check-in')).not.toBeInTheDocument()
  })
})

describe('when the round is over', () => {
  test('time up: the start button is off ("Rodada encerrada") and Próxima rodada stands out', () => {
    const base = makeChampionship({ name: 'MAGIC', round: 1, totalRounds: 4, durationMs: 1000, overtimeEnabled: true, overtimeDurationMs: 0 })
    const over = { ...base, timer: acknowledgeTimer(tickTimer(startTimer({ ...base.timer, overtimeDurationMs: 0 }, 0), 5000)) }
    renderCard(over)
    expect(screen.queryByRole('button', { name: 'Iniciar' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rodada encerrada' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Próxima rodada/ })).toHaveClass('btn--primary')
  })

  test('waiting for results (no overtime): the same', () => {
    const base = makeChampionship({ name: 'MAGIC', round: 1, totalRounds: 4, durationMs: 1000, overtimeEnabled: false })
    const waiting = { ...base, timer: startTimer({ ...base.timer, overtimeEnabled: false }, NOW - 5000) }
    renderCard(waiting)
    expect(screen.getByRole('button', { name: 'Rodada encerrada' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Próxima rodada/ })).toHaveClass('btn--primary')
  })

  test('during the round, Próxima rodada is a normal button', () => {
    renderCard(makeChampionship({ round: 1, totalRounds: 4 }))
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Próxima rodada/ })).not.toHaveClass('btn--primary')
  })
})

test('Próxima rodada is off until the round has been started', () => {
  renderCard(makeChampionship({ round: 2, totalRounds: 4 }))
  expect(screen.getByRole('button', { name: /Próxima rodada/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Iniciar' })).toBeEnabled()
})

test('a window shown live says so and can be removed', () => {
  renderCard(makeChampionship({ shares: [{ kind: 'live', source: 'w1', name: 'Pareamento' }] }))
  expect(screen.getByText(/Ao vivo: Pareamento/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Remover' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'share/remove', target: { championship: expect.any(String) }, key: 'live:w1' })
})

describe('the card puts the championship on a TV, and ends it early', () => {
  const tvs = [
    { id: 'tv1', name: 'TV Entrada', on: true, full: false },
    { id: 'tv2', name: 'TV Fundo', on: false, full: false },
    { id: 'tv3', name: 'TV Lateral', on: false, full: true }
  ]

  test('the TV chip lists every TV: ticking one shows it there, unticking takes it off, a full one cannot be picked', () => {
    const c = makeChampionship({ name: 'MAGIC' })
    render(<ChampionshipCard championship={c} now={NOW} tvNames={['TV Entrada']} tvs={tvs} onEdit={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'TVs de MAGIC' }))
    expect(screen.getByRole('menuitemcheckbox', { name: /TV Entrada/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('menuitemcheckbox', { name: /TV Lateral/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /TV Fundo/ }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/addChampionship', tvId: 'tv2', championshipId: c.id })
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /TV Entrada/ }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tv/removeChampionship', tvId: 'tv1', championshipId: c.id })
  })

  test('a tournament can be ended at any time, after a confirmation', () => {
    const c = running(makeChampionship({ name: 'MAGIC' }))
    renderCard(c)
    menuAction('MAGIC', /^Encerrar torneio agora/)
    expect(dispatch).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Encerrar MAGIC agora?' })).getByRole('button', { name: 'Encerrar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/end', id: c.id })
  })

  test('the status says what the timer is doing', () => {
    renderCard(running(makeChampionship({ name: 'MAGIC' })))
    expect(screen.getAllByText('Em andamento').some((el) => el.classList.contains('status-pill--live'))).toBe(true)
  })
})

test('the card menu opens the prizes', () => {
  const c = makeChampionship({ name: 'Modern', players: 12 })
  renderCard(c)
  menuAction('Modern', /Premiação/)
  expect(screen.getByRole('dialog', { name: /Premiação/ })).toBeInTheDocument()
  expect(screen.getByTestId('prize-pot')).toHaveTextContent('Pote R$ 240')
})

describe('the tables on the card', () => {
  test('the card says which tables the tournament uses, once told', () => {
    renderCard(makeChampionship({ name: 'Modern', players: 16, firstTable: 9 }))
    expect(screen.getByText('Mesas 9 a 16')).toBeInTheDocument()
  })

  test('the menu puts the tables back on the TV for a few minutes', () => {
    const c = makeChampionship({ name: 'Modern', players: 16, firstTable: 9 })
    renderCard(c)
    menuAction('Modern', /Mostrar mesas na TV/)
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/showTables', id: c.id })
  })

  test('without tables told there is nothing to show', () => {
    renderCard(makeChampionship({ name: 'Modern', players: 16 }))
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Modern' }))
    expect(screen.queryByRole('menuitem', { name: /Mostrar mesas na TV/ })).not.toBeInTheDocument()
  })
})

describe('a light color (white, yellow)', () => {
  test('the buttons painted in it get dark text, so they can be read', () => {
    const { container } = renderCard(makeChampionship({ name: 'Magic', color: '#ffffff' }))
    expect((container.querySelector('.champ') as HTMLElement).style.getPropertyValue('--on-c')).toBe('#111111')
  })

  test('the usual colors keep white text', () => {
    const { container } = renderCard(makeChampionship({ name: 'Lorcana', color: '#7c3aed' }))
    expect((container.querySelector('.champ') as HTMLElement).style.getPropertyValue('--on-c')).toBe('#ffffff')
  })
})

describe('showing the prizes of an ended tournament', () => {
  const prize = { unit: 'money' as const, entry: 20, passOn: 0, storePercent: 0, fixedPot: null }

  test('one button puts them on the TV beside what is already there', () => {
    const c = makeChampionship({ name: 'MAGIC', ended: true, players: 8, prize })
    renderCard(c)
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar premiação' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/put', target: { championship: c.id }, content: { kind: 'prize' }, mode: 'add' })
  })

  test('without players there is nothing to show yet', () => {
    renderCard(makeChampionship({ name: 'MAGIC', ended: true, players: null, prize }))
    expect(screen.getByRole('button', { name: 'Mostrar premiação' })).toBeDisabled()
  })

  test('once shown it can be removed', () => {
    const c = makeChampionship({ name: 'MAGIC', ended: true, players: 8, prize, shares: [{ kind: 'prize' }] })
    renderCard(c)
    expect(screen.queryByRole('button', { name: 'Mostrar premiação' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'share/remove', target: { championship: c.id }, key: 'prize' })
  })
})

describe('the registrations of a tournament', () => {
  const c = makeChampionship({ id: 'r1', name: 'MAGIC' })
  const rosters = [{ id: 'r1', name: 'MAGIC', game: 'Magic', createdAt: 0, fee: 20, entries: [{ playerId: 'a', paidAt: 1 }, { playerId: 'b', paidAt: null }] }]

  const show = (over: Partial<Championship>) => {
    const champ = { ...c, ...over }
    render(<ChampionshipCard championship={champ} now={NOW} tvNames={[]} onEdit={vi.fn()} state={makeState({ championships: [champ], rosters })} />)
  }

  test('open, the card shows only the game logo, the format and how to call it off; clicking it opens the steps', () => {
    show({ registrationClosedAt: null, image: 'logo:magic' })
    const card = screen.getByRole('article')
    expect(card).toHaveTextContent(/^MAGICCancelar$/)
    expect(within(card).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Abrir inscrições de MAGIC', 'Cancelar torneio MAGIC'])
    fireEvent.click(within(card).getByRole('button', { name: 'Abrir inscrições de MAGIC' }))
    expect(screen.getByRole('dialog', { name: 'MAGIC' })).toBeInTheDocument()
  })

  test('what left the card (edit, TVs, sharing, check-in link, remove) is in the steps', () => {
    show({ registrationClosedAt: null })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir inscrições de MAGIC' }))
    expect(screen.getByRole('button', { name: 'Compartilhar Conteúdo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    // The link comes before anything else in this step, always in sight.
    const link = screen.getByLabelText('Link do check-in')
    expect(link.closest('details')).toBeNull()
    expect(link.compareDocumentPosition(screen.getByRole('complementary', { name: 'Pote e premiação' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(link.compareDocumentPosition(screen.getByLabelText('Nome do jogador')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Salvar link' })).not.toBeInTheDocument()
    fireEvent.change(link, { target: { value: 'loja.link/a' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar link' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/setCheckinUrl', id: 'r1', url: 'loja.link/a' })
    menuAction('MAGIC', /^Cancelar torneio/)
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Cancelar MAGIC?' })).getByRole('button', { name: 'Cancelar torneio' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'championship/cancel', id: 'r1' })
  })

  test('not started, the card can be called off right there, and says whose money goes back', () => {
    show({})
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar torneio MAGIC' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancelar MAGIC?' })
    expect(dialog).toHaveTextContent('Devolva a inscrição')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('once started it is ended, not called off', () => {
    show({ startedAt: 1 })
    expect(screen.queryByRole('button', { name: /Cancelar torneio/ })).not.toBeInTheDocument()
  })

  test('closed, the time tools come to the card', () => {
    show({ registrationClosedAt: 1 })
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+1min' })).toBeInTheDocument()
  })

  test('once started, the list is a plain button', () => {
    show({ startedAt: 1 })
    expect(screen.queryByRole('group', { name: 'Inscrições de MAGIC' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Inscritos (2 · 1 pago)' }))
    expect(screen.getByRole('dialog', { name: 'Inscritos · MAGIC' })).toBeInTheDocument()
  })
})
