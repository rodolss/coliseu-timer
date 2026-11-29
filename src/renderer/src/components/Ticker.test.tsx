import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Ticker } from './Ticker'

test('the message runs as a ticker: the text, followed by copies for a seamless loop', () => {
  render(<Ticker text="Pareamentos no mural" />)
  const items = screen.getAllByText('Pareamentos no mural')
  expect(items.length).toBeGreaterThanOrEqual(2)
  expect(items[0]).not.toHaveAttribute('aria-hidden')
  expect(items[1]).toHaveAttribute('aria-hidden', 'true')
})
