import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync } from 'node:fs'
import { extname, join } from 'node:path'

export function isSafeMediaName(name: string): boolean {
  return /^[\w-]+\.[a-z0-9]{1,5}$/i.test(name)
}

/** Copies a user-chosen file into the app's media folder and returns its new file name. */
export function importMediaFile(mediaDir: string, sourcePath: string): string {
  mkdirSync(mediaDir, { recursive: true })
  const name = `${randomUUID()}${extname(sourcePath).toLowerCase()}`
  copyFileSync(sourcePath, join(mediaDir, name))
  return name
}
