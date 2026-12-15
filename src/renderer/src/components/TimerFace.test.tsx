import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Championship } from '@shared/model'
import { NO_PRIZE } from '@shared/prize'
import { createTimer, startTimer, tickTimer } from '@shared/timer'
import { TimerFace } from './TimerFace'

function championship(timer = createTimer(3000000, { overtimeEnabled: true, overtimeDurationMs: 300000 })): Championship {
  return {
    id: 'c1',
    presetId: null,
    name: 'MAGIC',
    color: '#d97706',
    image: null,
    round: 1,
    timer,
    pausedByPauseAll: false,
    snapshot: null,
    snapshotUntil: null,
    liveWindow: null,
    ended: false,
    startedAt: null,
    endedAt: null,
    players: null,
    firstTable: null,
    tablesUntil: null,
    prize: NO_PRIZE,
    durationMs: 3000000,
    overtimeEnabled: true,
    overtimeDurationMs: 300000,
    totalRounds: 4,
    endMessage: 'TEMPO!',
    sound: { kind: 'builtin', id: 'classic' },
    volume: 1,
    finalMessage: 'REPORTEM OS RESULTADOS',
    alarmPlaysTimeUp: 1,
    alarmPlaysFinal: 2
  }
}

test('shows the live countdown and status while running', () => {
  const now = 1_000_000
  const running = { ...startTimer(createTimer(125000, { overtimeEnabled: true, overtimeDurationMs: 300000 }), now) }
  render(<TimerFace championship={championship(running)} now={now} size="card" />)
  expect(screen.getByText('02:05')).toBeInTheDocument()
  expect(screen.getByText('Em andamento')).toBeInTheDocument()
  expect(screen.getByTestId('timer-face')).toHaveAttribute('data-state', 'running')
})

test('shows negative time in overtime', () => {
  const running = startTimer(createTimer(1000, { overtimeEnabled: true, overtimeDurationMs: 300000 }), 0)
  render(<TimerFace championship={championship(running)} now={61000} size="tv" />)
  expect(screen.getByText('-01:00')).toBeInTheDocument()
  expect(screen.getByTestId('timer-face')).toHaveAttribute('data-state', 'overtime')
})

test('marks a finished timer', () => {
  const finished = tickTimer(startTimer(createTimer(1000, { overtimeEnabled: true, overtimeDurationMs: 0 }), 0), 1000)
  render(<TimerFace championship={championship(finished)} now={2000} size="mini" />)
  expect(screen.getByTestId('timer-face')).toHaveAttribute('data-state', 'finished')
  expect(screen.getByText('Tempo encerrado')).toBeInTheDocument()
})

test('the game logo is the background of the ring', () => {
  render(<TimerFace championship={{ ...championship(), image: 'logo:magic' }} now={0} size="tv" />)
  expect(screen.getByTestId('timer-face-logo')).toHaveAttribute('src', './logos/magic.png')
})

test('no logo layer without an image', () => {
  render(<TimerFace championship={championship()} now={0} size="tv" />)
  expect(screen.queryByTestId('timer-face-logo')).not.toBeInTheDocument()
})

test('the face says its phase: green, yellow, red', () => {
  const ten = createTimer(600_000, { overtimeEnabled: true, overtimeDurationMs: 300000 })
  const started = startTimer(ten, 0)
  const phase = (timer: Championship['timer'], now: number) => {
    const { unmount } = render(<TimerFace championship={championship(timer)} now={now} size="tv" />)
    const value = screen.getByTestId('timer-face').getAttribute('data-phase')
    unmount()
    return value
  }
  expect(phase(ten, 0)).toBe('idle')
  expect(phase(started, 240_000)).toBe('ok') // 6 min left
  expect(phase(started, 360_000)).toBe('warn') // 4 min left
  expect(phase(started, 660_000)).toBe('over') // extra time
})
