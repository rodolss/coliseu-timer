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

test('a message that fits the bar stays still, written once', () => {
  const widths = { box: 800, item: 300 }
  const client = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
  const offset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => widths.box })
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => widths.item })
  try {
    const { container } = render(<Ticker text="CUP" />)
    expect(container.querySelectorAll('.ticker__item')).toHaveLength(1)
    expect(container.querySelector('.ticker')).toHaveClass('ticker--still')
  } finally {
    if (client) Object.defineProperty(HTMLElement.prototype, 'clientWidth', client)
    if (offset) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offset)
  }
})
