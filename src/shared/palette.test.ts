import { describe, expect, test } from 'vitest'
import { PALETTE, readableOn } from './palette'

describe('the text on a colored button', () => {
  test('stays white, as it always was, on the usual colors', () => {
    for (const color of [...PALETTE.map((c) => c.hex), '#572e00', '#b91c1c']) expect(readableOn(color)).toBe('#ffffff')
  })

  test('turns dark where white cannot be read: white, yellow, light green', () => {
    expect(readableOn('#ffffff')).toBe('#111111')
    expect(readableOn('#FAF200')).toBe('#111111')
    expect(readableOn('#a3e635')).toBe('#111111')
  })

  test('anything that is not a color keeps white', () => {
    expect(readableOn('var(--red)')).toBe('#ffffff')
    expect(readableOn('')).toBe('#ffffff')
  })
})
