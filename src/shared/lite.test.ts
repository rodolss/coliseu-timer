import { expect, test } from 'vitest'
import { isLowMemory } from './lite'

const GiB = 1024 ** 3

test('a computer sold as 8 GB (Windows reports ~7.8 GiB) counts as low on memory', () => {
  expect(isLowMemory(7.8 * GiB)).toBe(true)
})

test('a 16 GB computer does not', () => {
  expect(isLowMemory(15.9 * GiB)).toBe(false)
})

test('10 GiB and above does not', () => {
  expect(isLowMemory(10 * GiB)).toBe(false)
})
