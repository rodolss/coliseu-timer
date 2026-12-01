import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { createMouseLock } from './mouse-lock'

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'mouse-'))
  const kill = vi.fn()
  const startLock = vi.fn((_script: string, _parentPid: number) => ({ kill }))
  const release = vi.fn((_script: string) => {})
  const lock = createMouseLock({ scriptPath: join(dir, 'mouse.ps1'), parentPid: 4242, startLock, release })
  return { dir, kill, startLock, release, lock }
}

test('turning it on writes the script and starts the helper that keeps the mouse on the main screen', () => {
  const { dir, startLock, lock } = setup()
  lock.set(true)
  expect(startLock).toHaveBeenCalledWith(join(dir, 'mouse.ps1'), 4242)
  expect(readFileSync(join(dir, 'mouse.ps1'), 'utf8')).toContain('ClipCursor')
})

test('turning it on twice starts one helper only', () => {
  const { startLock, lock } = setup()
  lock.set(true)
  lock.set(true)
  expect(startLock).toHaveBeenCalledTimes(1)
})

test('turning it off stops the helper and frees the mouse (Windows keeps the lock when the helper dies)', () => {
  const { kill, release, lock } = setup()
  lock.set(true)
  lock.set(false)
  expect(kill).toHaveBeenCalledTimes(1)
  expect(release).toHaveBeenCalledTimes(1)
})

test('turning it off when it was never on does nothing', () => {
  const { release, lock } = setup()
  lock.set(false)
  expect(release).not.toHaveBeenCalled()
})

test('it can be turned on again after being off', () => {
  const { startLock, lock } = setup()
  lock.set(true)
  lock.set(false)
  lock.set(true)
  expect(startLock).toHaveBeenCalledTimes(2)
})

test('stop frees the mouse like turning it off', () => {
  const { release, lock } = setup()
  lock.set(true)
  lock.stop()
  expect(release).toHaveBeenCalledTimes(1)
})
