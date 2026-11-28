import { render } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { Championship } from '@shared/model'
import { startTimer, tickTimer } from '@shared/timer'
import { makeChampionship } from '../test-utils'
import type { ActiveAlarm } from './AlarmPlayer'
import { useAlarms } from './useAlarms'

function fakePlayer() {
  return { sync: vi.fn<(a: ActiveAlarm[]) => void>(), setDevice: vi.fn(), retry: vi.fn(), dispose: vi.fn() }
}

function Probe(props: {
  championships: Championship[]
  now: number
  enabled: boolean
  player: ReturnType<typeof fakePlayer>
  ready?: boolean
}) {
  useAlarms(props.championships, props.now, 'dev-1', props.enabled, { ready: props.ready ?? true, createPlayer: () => props.player })
  return null
}

function finished(): Championship {
  const c = makeChampionship({ durationMs: 1000, overtimeEnabled: false, volume: 0.4 })
  const timer = tickTimer(startTimer({ ...c.timer, overtimeEnabled: false }, 0), 1000)
  return { ...c, timer }
}

test('syncs the alarms that should sound, once per championship', () => {
  const player = fakePlayer()
  const c = finished()
  const { rerender } = render(<Probe championships={[]} now={1000} enabled player={player} />)
  rerender(<Probe championships={[c, c]} now={2000} enabled player={player} />)
  expect(player.setDevice).toHaveBeenCalledWith('dev-1')
  const last = player.sync.mock.calls.at(-1)![0]
  expect(last).toEqual([{ id: `${c.id}:timeUp`, sound: c.sound, volume: 0.4, plays: 1 }])
})

test('stays silent when disabled', () => {
  const player = fakePlayer()
  render(<Probe championships={[finished()]} now={2000} enabled={false} player={player} />)
  expect(player.sync.mock.calls.at(-1)![0]).toEqual([])
})

test('disposes the player on unmount', () => {
  const player = fakePlayer()
  const { unmount } = render(<Probe championships={[]} now={0} enabled player={player} />)
  unmount()
  expect(player.dispose).toHaveBeenCalled()
})

describe('after the program restarts', () => {
  test('alarms already sounding-worthy when the window opens stay silent', () => {
    const player = fakePlayer()
    render(<Probe championships={[finished()]} now={2000} enabled player={player} />)
    expect(player.sync.mock.calls.at(-1)![0]).toEqual([])
  })

  test('nothing is decided before the state has loaded', () => {
    const player = fakePlayer()
    const c = finished()
    const { rerender } = render(<Probe championships={[]} now={1000} enabled player={player} ready={false} />)
    rerender(<Probe championships={[c]} now={2000} enabled player={player} ready />)
    expect(player.sync.mock.calls.at(-1)![0]).toEqual([])
  })

  test('a timer that reaches zero while the program is open still sounds', () => {
    const player = fakePlayer()
    const base = makeChampionship({ durationMs: 1000, overtimeEnabled: false })
    const running = { ...base, timer: startTimer({ ...base.timer, overtimeEnabled: false }, 0) }
    const { rerender } = render(<Probe championships={[running]} now={500} enabled player={player} />)
    expect(player.sync.mock.calls.at(-1)![0]).toEqual([])
    rerender(<Probe championships={[running]} now={1500} enabled player={player} />)
    expect(player.sync.mock.calls.at(-1)![0].map((a) => a.id)).toEqual([`${base.id}:timeUp`])
  })

  test('a silenced moment sounds again the next time it happens', () => {
    const player = fakePlayer()
    const c = finished()
    const { rerender } = render(<Probe championships={[c]} now={2000} enabled player={player} />)
    rerender(<Probe championships={[]} now={3000} enabled player={player} />)
    rerender(<Probe championships={[c]} now={4000} enabled player={player} />)
    expect(player.sync.mock.calls.at(-1)![0].map((a) => a.id)).toEqual([`${c.id}:timeUp`])
  })
})
