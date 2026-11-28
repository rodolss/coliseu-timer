import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { WindowSource } from '@shared/api'

export type { WindowSource }

/** The windows worth printing: titled ones, except this program's own panel and TVs. */
export function pickableWindows(sources: WindowSource[]): WindowSource[] {
  return sources.filter((s) => s.name.trim() !== '' && !s.name.startsWith('ColiseuTCG Timer'))
}

/** Saves a print (PNG bytes) in the app's media folder and returns its file name. */
export function savePrint(mediaDir: string, png: Buffer): string {
  mkdirSync(mediaDir, { recursive: true })
  const name = `${randomUUID()}.png`
  writeFileSync(join(mediaDir, name), png)
  return name
}
