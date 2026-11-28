import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AppState } from '@shared/model'

export function readStateFile(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

/**
 * Writes to a temp file, forces it to disk, keeps the last good file as `.bak`, then renames the
 * temp file over the target. A power cut leaves either the old or the new file, and even if NTFS
 * loses the data of the newest one, the backup survives.
 */
export function writeStateFileAtomic(path: string, state: AppState): void {
  mkdirSync(dirname(path), { recursive: true })
  const tmp = `${path}.tmp`
  const fd = openSync(tmp, 'w')
  try {
    writeSync(fd, JSON.stringify(state))
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  if (readStateFile(path) !== null) copyFileSync(path, `${path}.bak`)
  renameSync(tmp, path)
}

export interface LoadedState {
  raw: unknown
  /** Where the state came from; 'none' means a first run (nothing usable on disk). */
  source: 'main' | 'tmp' | 'bak' | 'none'
}

/** Loads the saved state, falling back to the temp file and then the backup when the main file is unreadable. */
export function loadStateFile(path: string, now: number = Date.now()): LoadedState {
  const main = readStateFile(path)
  if (main !== null) return { raw: main, source: 'main' }
  // Keep the broken file for inspection instead of letting the next save overwrite it.
  if (existsSync(path)) renameSync(path, `${path}.corrupt-${now}`)
  for (const [source, file] of [
    ['tmp', `${path}.tmp`],
    ['bak', `${path}.bak`]
  ] as const) {
    const raw = readStateFile(file)
    if (raw !== null) return { raw, source }
  }
  return { raw: null, source: 'none' }
}
