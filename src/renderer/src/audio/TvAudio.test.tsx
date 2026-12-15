import { render } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { AppState, Championship, Tv } from '@shared/model'
import { startTimer, tickTimer } from '@shared/timer'
import { makeChampionship, makeState, makeTv } from '../test-utils'
import type { ActiveAlarm } from './AlarmPlayer'
import { TvAudio } from './TvAudio'

function fakePlayer() {
  return { sync: vi.fn<(a: ActiveAlarm[]) => void>(), setDevice: vi.fn(), retry: vi.fn(), dispose: vi.fn() }
}

const base = makeChampionship({ durationMs: 1000, overtimeEnabled: false })
const running: Championship = { ...base, timer: startTimer({ ...base.timer, overtimeEnabled: false }, 0) }
const timeUp: Championship = { ...running, timer: tickTimer(running.timer, 1000) }

function setup(output: string) {
  const tv: Tv = makeTv({ alarmOnTv: true, audioDeviceId: output, slots: [base.id] })
  const at = (c: Championship): AppState => makeState({ championships: [c], tvs: [tv] })
  return { tv, at }
}

const sounded = (player: ReturnType<typeof fakePlayer>) => player.sync.mock.calls.flatMap(([alarms]) => alarms.map((a) => a.id))

test("sounds the TV's alarms on its own output", () => {
  const player = fakePlayer()
  const { tv, at } = setup('hdmi-1')
  const { rerender } = render(<TvAudio state={at(running)} tv={tv} now={500} createPlayer={() => player} />)
  rerender(<TvAudio state={at(timeUp)} tv={tv} now={2000} createPlayer={() => player} />)
  expect(player.setDevice).toHaveBeenCalledWith('hdmi-1')
  expect(sounded(player)).toContain(`${base.id}:timeUp`)
})

test('stays silent for an alarm already going on when it starts', () => {
  const player = fakePlayer()
  const { tv, at } = setup('hdmi-1')
  render(<TvAudio state={at(timeUp)} tv={tv} now={2000} createPlayer={() => player} />)
  expect(sounded(player)).toEqual([])
})

test("stays silent when the TV shares the panel's output", () => {
  const player = fakePlayer()
  const { tv, at } = setup('')
  const { rerender } = render(<TvAudio state={at(running)} tv={tv} now={500} createPlayer={() => player} />)
  rerender(<TvAudio state={at(timeUp)} tv={tv} now={2000} createPlayer={() => player} />)
  expect(sounded(player)).toEqual([])
})
