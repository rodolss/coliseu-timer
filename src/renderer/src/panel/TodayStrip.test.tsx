import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { applyCommand } from '@shared/commands'
import { makeState } from '../test-utils'
import { TodayStrip } from './TodayStrip'

const at = (h: number, m = 0) => new Date(2026, 11, 5, h, m).getTime() // Saturday 5 Dec 2026

function withEvent(startTime: string) {
  const base = makeState()
  return applyCommand(
    base,
    {
      type: 'schedule/add',
      event: { presetId: base.presets[0]!.id, name: 'Commander', date: '2026-12-05', startTime, checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }
    },
    0,
    () => 'e1'
  )
}

test("today's calendar tournaments show with their start and how far check-in is", () => {
  render(<TodayStrip state={withEvent('19:00')} now={at(17, 0)} onOpenCalendar={vi.fn()} />)
  expect(screen.getByText('19:00')).toBeInTheDocument()
  expect(screen.getByText('Commander')).toBeInTheDocument()
  expect(screen.getByText('Check-in abre em 1h 30min')).toBeInTheDocument()
})

test('during check-in it says when the tournament starts', () => {
  render(<TodayStrip state={withEvent('19:00')} now={at(18, 45)} onOpenCalendar={vi.fn()} />)
  expect(screen.getByText('Check-in aberto · começa em 15 min')).toBeInTheDocument()
})

test('nothing today: nothing shown; the calendar link opens the calendar', () => {
  const { container } = render(<TodayStrip state={makeState()} now={at(17)} onOpenCalendar={vi.fn()} />)
  expect(container).toBeEmptyDOMElement()
  const open = vi.fn()
  render(<TodayStrip state={withEvent('19:00')} now={at(17)} onOpenCalendar={open} />)
  fireEvent.click(screen.getByRole('button', { name: 'Ver calendário' }))
  expect(open).toHaveBeenCalled()
})
