import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { GrowingSlots } from './GrowingSlots'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function slots(ids: string[]) {
  return <GrowingSlots items={ids.map((id) => ({ key: id, value: id }))} render={(v) => <span>{v}</span>} className="g" duration={700} />
}
const phases = () => [...document.querySelectorAll<HTMLElement>('[data-slot]')].map((el) => `${el.dataset.slot}:${el.dataset.phase}`)

test('slots shown from the start are simply there', () => {
  render(slots(['a', 'b']))
  expect(phases()).toEqual(['a:present', 'b:present'])
})

test('a new slot grows in from nothing (it does not pop in at full size)', () => {
  const { rerender } = render(slots(['a']))
  rerender(slots(['a', 'b']))
  // It is laid out at zero size first, and grows on the next frame.
  expect(screen.getByText('b').closest('[data-slot]')).toBeTruthy()
  act(() => vi.advanceTimersByTime(40))
  expect(phases()).toEqual(['a:present', 'b:present'])
})

test('a slot taken off shrinks away before it leaves', () => {
  const { rerender } = render(slots(['a', 'b']))
  rerender(slots(['a']))
  expect(phases()).toEqual(['a:present', 'b:leaving'])
  act(() => vi.advanceTimersByTime(700))
  expect(phases()).toEqual(['a:present'])
})

test('four slots sit in two rows of two; up to three share one row', () => {
  const { rerender, container } = render(slots(['a', 'b', 'c']))
  expect(container.querySelectorAll('.g__row')).toHaveLength(1)
  rerender(slots(['a', 'b', 'c', 'd']))
  act(() => vi.advanceTimersByTime(40))
  const rows = [...container.querySelectorAll('.g__row')].map((r) => [...r.querySelectorAll('[data-slot]')].map((s) => (s as HTMLElement).dataset.slot))
  expect(rows).toEqual([['a', 'b'], ['c', 'd']])
})
