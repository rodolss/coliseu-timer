import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Crossfade } from './Crossfade'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('a new view fades in while the old one fades out, then the old one goes', () => {
  const { rerender } = render(
    <Crossfade id="a" duration={600}>
      <p>Antes</p>
    </Crossfade>
  )
  expect(screen.getByText('Antes').closest('.xfade__layer')).toHaveClass('xfade__layer--in')
  rerender(
    <Crossfade id="b" duration={600}>
      <p>Depois</p>
    </Crossfade>
  )
  expect(screen.getByText('Antes').closest('.xfade__layer')).toHaveClass('xfade__layer--out')
  expect(screen.getByText('Depois').closest('.xfade__layer')).toHaveClass('xfade__layer--in')
  act(() => vi.advanceTimersByTime(600))
  expect(screen.queryByText('Antes')).not.toBeInTheDocument()
  expect(screen.getByText('Depois')).toBeInTheDocument()
})

test('the same view keeps updating in place (no fade)', () => {
  const { rerender } = render(
    <Crossfade id="a">
      <p>1</p>
    </Crossfade>
  )
  rerender(
    <Crossfade id="a">
      <p>2</p>
    </Crossfade>
  )
  expect(screen.getByText('2')).toBeInTheDocument()
  expect(document.querySelectorAll('.xfade__layer')).toHaveLength(1)
})
