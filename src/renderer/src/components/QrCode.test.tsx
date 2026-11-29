import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { QrCode } from './QrCode'

test('draws the link as a QR code with the store logo in the middle', () => {
  render(<QrCode url="https://forms.gle/abc" logo="./coliseutcg-logo.png" />)
  const qr = screen.getByRole('img', { name: 'QR code do check-in: https://forms.gle/abc' })
  expect(qr.tagName.toLowerCase()).toBe('svg')
  expect(qr.querySelector('image')).toHaveAttribute('href', './coliseutcg-logo.png')
  // Rounded dots for the data, and the three corner finders drawn on their own.
  expect(qr.querySelectorAll('.qr__dot').length).toBeGreaterThan(100)
  expect(qr.querySelectorAll('.qr__finder')).toHaveLength(3)
})

test('the same link always gives the same code', () => {
  const { container: a } = render(<QrCode url="https://x.y/z" logo="l.png" />)
  const { container: b } = render(<QrCode url="https://x.y/z" logo="l.png" />)
  expect(a.innerHTML).toBe(b.innerHTML)
})
