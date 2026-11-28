import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { mediaUrl, mediaFileFromUrl } from '@shared/media-url'
import { importMediaFile, isSafeMediaName } from './media-files'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'coliseu-media-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

test('importMediaFile copies the file under a new unique name keeping the extension', () => {
  const source = join(dir, 'Logo Magic.PNG')
  writeFileSync(source, 'img')
  const mediaDir = join(dir, 'media')
  const name = importMediaFile(mediaDir, source)
  expect(name).toMatch(/^[0-9a-f-]{36}\.png$/)
  expect(readFileSync(join(mediaDir, name), 'utf8')).toBe('img')
  expect(existsSync(source)).toBe(true)
})

test('isSafeMediaName rejects path tricks', () => {
  expect(isSafeMediaName('3f2b0c1e-1111-2222-3333-444455556666.mp3')).toBe(true)
  expect(isSafeMediaName('../state.json')).toBe(false)
  expect(isSafeMediaName('a/b.png')).toBe(false)
  expect(isSafeMediaName('')).toBe(false)
})

test('mediaUrl and mediaFileFromUrl round-trip', () => {
  const url = mediaUrl('abc.png')
  expect(url).toBe('coliseu-media://media/abc.png')
  expect(mediaFileFromUrl(url)).toBe('abc.png')
})
