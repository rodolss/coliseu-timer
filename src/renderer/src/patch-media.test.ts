import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { PATCH_NOTES } from '@shared/patch-notes'
import { patchMedia } from './patch-media'

test('every animation the newest notes name is shipped with the program', () => {
  const named = PATCH_NOTES[0]!.items.flatMap((item) => (item.media ? [item.media] : []))
  expect(named.length).toBeGreaterThan(0)
  expect(named.filter((name) => patchMedia(name) === null)).toEqual([])
})

test('an animation that is not shipped resolves to nothing', () => {
  expect(patchMedia('0.0.0/nada.gif')).toBeNull()
})

test('only the newest notes ship animations: older ones would only make the installer bigger', () => {
  const dir = join(process.cwd(), 'src/renderer/src/assets/patch-notes')
  const versions = existsSync(dir) ? readdirSync(dir) : []
  expect(versions.filter((v) => v !== PATCH_NOTES[0]!.version)).toEqual([])
})
