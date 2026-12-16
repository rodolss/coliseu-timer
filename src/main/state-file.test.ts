import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { defaultState } from '@shared/persistence'
import { loadStateFile, readStateFile, writeStateFileAtomic } from './state-file'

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
  expect(readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([])
})

test('a truncated file reads as null', () => {
  const file = join(dir, 'state.json')
  writeFileSync(file, '{"vers')
  expect(readStateFile(file)).toBeNull()
})

test('a missing file reads as null', () => {
  expect(readStateFile(join(dir, 'nada.json'))).toBeNull()
})

function sample(tvName = 'TV 1') {
  let n = 0
  const state = defaultState(() => `id${++n}`)
  return {
    ...state,
    tvs: [{ id: 'tv1', name: tvName, display: null, layout: 1 as const, slots: [null], message: '', snapshot: null, liveWindow: null, alarmOnTv: true, audioDeviceId: '', released: false, rotation: 0 as const, slideshow: false, showToday: true, showUpcoming: true, showFeatured: true }]
  }
}

test('keeps the previous good file as a backup on every save', () => {
  const file = join(dir, 'state.json')
  writeStateFileAtomic(file, sample('Primeira'))
  writeStateFileAtomic(file, sample('Segunda'))
  expect((readStateFile(`${file}.bak`) as { tvs: { name: string }[] }).tvs[0]!.name).toBe('Primeira')
  expect((readStateFile(file) as { tvs: { name: string }[] }).tvs[0]!.name).toBe('Segunda')
})

test('a file wiped by a power cut is recovered from the backup and kept aside', () => {
  const file = join(dir, 'state.json')
  writeStateFileAtomic(file, sample('Primeira'))
  writeStateFileAtomic(file, sample('Segunda'))
  writeFileSync(file, Buffer.alloc(512)) // what NTFS can leave after a power cut: NUL bytes
  const loaded = loadStateFile(file, 1234)
  expect(loaded.source).toBe('bak')
  expect((loaded.raw as { tvs: { name: string }[] }).tvs[0]!.name).toBe('Primeira')
  expect(readdirSync(dir).sort()).toEqual(['state.json.bak', 'state.json.corrupt-1234'])
})

test('a valid file loads as the main source', () => {
  const file = join(dir, 'state.json')
  writeStateFileAtomic(file, sample())
  expect(loadStateFile(file).source).toBe('main')
})

test('nothing on disk is a first run', () => {
  expect(loadStateFile(join(dir, 'state.json'))).toEqual({ raw: null, source: 'none' })
})

test('a corrupt file with no backup counts as a first run but is kept aside', () => {
  const file = join(dir, 'state.json')
  writeFileSync(file, '{"vers')
  expect(loadStateFile(file, 99)).toEqual({ raw: null, source: 'none' })
  expect(readdirSync(dir)).toEqual(['state.json.corrupt-99'])
})

test('creates the folder when it does not exist yet', () => {
  let n = 0
  const file = join(dir, 'sub', 'state.json')
  writeStateFileAtomic(file, defaultState(() => `id${++n}`))
  expect(readStateFile(file)).not.toBeNull()
})
