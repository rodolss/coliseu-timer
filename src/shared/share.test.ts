import { describe, expect, test } from 'vitest'
import { putShare, shareKey, type Share } from './share'

const live = (source: string): Share => ({ kind: 'live', source, name: source })
const print = (file: string): Share => ({ kind: 'print', file, until: null })
const keys = (list: Share[]) => list.map(shareKey)

describe('putShare: up to two things on a screen or a championship', () => {
  const two = [print('a.png'), live('w1')]

  test('replace leaves only the new one', () => {
    expect(keys(putShare(two, live('w2'), 'replace'))).toEqual(['live:w2'])
  })

  test('add puts it second; with two already, it takes the second place', () => {
    expect(keys(putShare([print('a.png')], live('w1'), 'add'))).toEqual(['print:a.png', 'live:w1'])
    expect(keys(putShare(two, print('b.png'), 'add'))).toEqual(['print:a.png', 'print:b.png'])
  })

  test('swap changes that one, where it was', () => {
    expect(keys(putShare(two, live('w9'), { swap: 'print:a.png' }))).toEqual(['live:w9', 'live:w1'])
  })

  test('the same window never shows twice', () => {
    expect(keys(putShare(two, live('w1'), 'add'))).toEqual(['print:a.png', 'live:w1'])
    expect(keys(putShare(two, live('w1'), { swap: 'print:a.png' }))).toEqual(['live:w1'])
  })

  test('swapping one that already left adds it', () => {
    expect(keys(putShare([print('a.png')], live('w1'), { swap: 'print:gone.png' }))).toEqual(['print:a.png', 'live:w1'])
  })
})

test('the prizes count as one of the two', () => {
  expect(keys(putShare([print('a.png'), live('w1')], { kind: 'prize' }, 'add'))).toEqual(['print:a.png', 'prize'])
})
