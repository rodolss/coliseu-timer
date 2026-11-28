import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { defaultState } from '@shared/persistence'
import { readStateFile, writeStateFileAtomic } from './state-file'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'coliseu-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

test('write then read returns the same state and leaves no temp file', () => {
  let n = 0
  const state = defaultState(() => `id${++n}`)
  const file = join(dir, 'state.json')
  writeStateFileAtomic(file, state)
  writeStateFileAtomic(file, { ...state, tvs: [] })
  expect(readStateFile(file)).toEqual(state)
  expect(readdirSync(dir)).toEqual(['state.json'])
})

test('a truncated file reads as null', () => {
  const file = join(dir, 'state.json')
  writeFileSync(file, '{"vers')
  expect(readStateFile(file)).toBeNull()
})

test('a missing file reads as null', () => {
  expect(readStateFile(join(dir, 'nada.json'))).toBeNull()
})

test('creates the folder when it does not exist yet', () => {
  let n = 0
  const file = join(dir, 'sub', 'state.json')
  writeStateFileAtomic(file, defaultState(() => `id${++n}`))
  expect(readStateFile(file)).not.toBeNull()
})
