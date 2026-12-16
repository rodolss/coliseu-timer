import { act, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useNow } from './hooks'

afterEach(() => vi.useRealTimers())

function Probe({ seen, align, phaseMs = 0 }: { seen: number[]; align: boolean; phaseMs?: number }) {
  seen.push(useNow(1000, align ? { phaseMs } : {}))
  return null
}

test('aligned ticks land just after each second turns', () => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_300)
  const seen: number[] = []
  render(<Probe seen={seen} align />)
  const renders = seen.length
  act(() => vi.advanceTimersByTime(650))
  expect(seen.length).toBe(renders) // 1_000_950: the second has not turned yet
  act(() => vi.advanceTimersByTime(100))
  expect(seen.length).toBe(renders + 1)
  expect(seen.at(-1)! % 1000).toBeLessThan(50) // just after 1_001_000
  act(() => vi.advanceTimersByTime(1000))
  expect(seen.length).toBe(renders + 2)
  expect(Math.floor(seen.at(-1)! / 1000)).toBe(1002)
  expect(seen.at(-1)! % 1000).toBeLessThan(50)
})

test('without aligning it ticks every interval from when it started', () => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_300)
  const seen: number[] = []
  render(<Probe seen={seen} align={false} />)
  const renders = seen.length
  act(() => vi.advanceTimersByTime(1000))
  expect(seen.length).toBe(renders + 1)
  expect(seen.at(-1)).toBe(1_001_300)
})

test('each TV ticks at its own moment of the second, so their redraws spread out', () => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_300)
  const seen: number[] = []
  render(<Probe seen={seen} align phaseMs={375} />)
  const renders = seen.length
  act(() => vi.advanceTimersByTime(70))
  expect(seen.length).toBe(renders) // 1_000_370: not yet
  act(() => vi.advanceTimersByTime(20))
  expect(seen.length).toBe(renders + 1)
  expect(seen.at(-1)! % 1000).toBeGreaterThanOrEqual(375)
  expect(seen.at(-1)! % 1000).toBeLessThan(425)
  act(() => vi.advanceTimersByTime(1000))
  expect(seen.length).toBe(renders + 2)
  expect(Math.floor(seen.at(-1)! / 1000)).toBe(1001)
})
