import { expect, test } from 'vitest'
import { swissRounds } from './swiss'

test('Swiss rounds are enough to leave one player undefeated: log2 of the players, rounded up', () => {
  const table: [number, number][] = [
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
    [8, 3],
    [9, 4],
    [16, 4],
    [17, 5],
    [32, 5],
    [33, 6],
    [64, 6],
    [65, 7],
    [128, 7]
  ]
  for (const [players, rounds] of table) expect([players, swissRounds(players)]).toEqual([players, rounds])
})
