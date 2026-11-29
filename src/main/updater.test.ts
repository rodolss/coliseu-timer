import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createUpdater, type AutoUpdaterLike } from './updater'

class FakeAutoUpdater extends EventEmitter implements AutoUpdaterLike {
  autoDownload = false
  autoInstallOnAppQuit = false
  requestHeaders: Record<string, string> | null = null
  checkForUpdates = vi.fn(async () => null)
  quitAndInstall = vi.fn()
}

let fake: FakeAutoUpdater
let sent: unknown[]
beforeEach(() => {
  vi.useFakeTimers()
  fake = new FakeAutoUpdater()
  sent = []
})
afterEach(() => vi.useRealTimers())

const start = (packaged = true) => createUpdater({ autoUpdater: fake, packaged, currentVersion: '1.1.0', send: (s) => sent.push(s), everyMs: 4 * 3600_000 })

describe('automatic updates', () => {
  test('downloads in the background and installs when the program closes', () => {
    start()
    expect(fake.autoDownload).toBe(true)
    expect(fake.autoInstallOnAppQuit).toBe(true)
  })

  test('asks GitHub for the files as binaries (otherwise GitHub answers 404 to the update manifest)', () => {
    start()
    expect(fake.requestHeaders).toEqual({ accept: 'application/octet-stream' })
  })

  test('checks when it opens and again every few hours', () => {
    start()
    expect(fake.checkForUpdates).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(4 * 3600_000)
    expect(fake.checkForUpdates).toHaveBeenCalledTimes(2)
  })

  test('tells the panel what is happening: downloading, then ready', () => {
    const updater = start()
    fake.emit('update-available', { version: '1.2.0' })
    fake.emit('download-progress', { percent: 41.7 })
    expect(updater.info()).toEqual({ current: '1.1.0', status: { kind: 'downloading', version: '1.2.0', percent: 42 } })
    fake.emit('update-downloaded', { version: '1.2.0' })
    expect(updater.info().status).toEqual({ kind: 'ready', version: '1.2.0' })
    expect(sent.at(-1)).toEqual({ current: '1.1.0', status: { kind: 'ready', version: '1.2.0' } })
  })

  test('up to date; an error (no internet) is kept quiet and retried later', () => {
    const updater = start()
    fake.emit('update-not-available', {})
    expect(updater.info().status).toEqual({ kind: 'current' })
    fake.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'))
    expect(updater.info().status).toEqual({ kind: 'error' })
  })

  test('"Reiniciar agora" installs the downloaded version right away', () => {
    const updater = start()
    updater.installNow()
    expect(fake.quitAndInstall).not.toHaveBeenCalled() // nothing downloaded yet
    fake.emit('update-downloaded', { version: '1.2.0' })
    updater.installNow()
    expect(fake.quitAndInstall).toHaveBeenCalledWith(true, true)
  })

  test('a development run never checks', () => {
    const updater = start(false)
    expect(fake.checkForUpdates).not.toHaveBeenCalled()
    expect(updater.info().status).toEqual({ kind: 'dev' })
  })
})
