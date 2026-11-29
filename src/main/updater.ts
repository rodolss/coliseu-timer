import type { OutgoingHttpHeaders } from 'node:http'
import type { UpdateInfo, UpdateStatus } from '@shared/update'

/** The parts of electron-updater's autoUpdater this module uses (a fake one in tests). */
export interface AutoUpdaterLike {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  requestHeaders: OutgoingHttpHeaders | null
  checkForUpdates(): Promise<unknown>
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void
  // The events carry different payloads (see the handlers below).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: any, listener: (...args: any[]) => void): unknown
}

interface Options {
  autoUpdater: AutoUpdaterLike
  /** Only an installed copy updates itself (not a development run). */
  packaged: boolean
  currentVersion: string
  /** Tells the windows what is happening. */
  send: (info: UpdateInfo) => void
  /** How often to look for a new version while the program stays open. */
  everyMs: number
}

export interface Updater {
  info(): UpdateInfo
  /** "Reiniciar agora": install the downloaded version right away. */
  installNow(): void
}

/**
 * Automatic updates from the GitHub Releases of the project: looks when the program opens and every
 * few hours, downloads in the background, and installs when the program closes (or right away, if
 * the organizer asks). It never restarts by itself in the middle of a tournament. The store's data
 * lives apart from the program, so an update never touches it.
 */
export function createUpdater({ autoUpdater, packaged, currentVersion, send, everyMs }: Options): Updater {
  let status: UpdateStatus = packaged ? { kind: 'checking' } : { kind: 'dev' }
  const info = (): UpdateInfo => ({ current: currentVersion, status })
  const set = (next: UpdateStatus): void => {
    status = next
    send(info())
  }

  if (packaged) {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    // GitHub answers 404 to Electron's plain request for the update manifest (latest.yml); asking
    // for a binary file gets it. The releases feed and the installer download work this way too.
    autoUpdater.requestHeaders = { accept: 'application/octet-stream' }
    autoUpdater.on('checking-for-update', () => {
      if (status.kind !== 'downloading' && status.kind !== 'ready') set({ kind: 'checking' })
    })
    autoUpdater.on('update-not-available', () => {
      if (status.kind !== 'ready') set({ kind: 'current' })
    })
    autoUpdater.on('update-available', (update: { version: string }) => set({ kind: 'downloading', version: update.version, percent: 0 }))
    autoUpdater.on('download-progress', (progress: { percent: number }) => {
      if (status.kind === 'downloading') set({ ...status, percent: Math.round(progress.percent) })
    })
    autoUpdater.on('update-downloaded', (update: { version: string }) => set({ kind: 'ready', version: update.version }))
    autoUpdater.on('error', () => {
      if (status.kind !== 'ready') set({ kind: 'error' })
    })
    const check = (): void => {
      // A failed look (no internet) is reported through 'error' and tried again on the next round.
      autoUpdater.checkForUpdates().catch(() => undefined)
    }
    check()
    setInterval(check, everyMs)
  }

  return {
    info,
    installNow: () => {
      if (status.kind === 'ready') autoUpdater.quitAndInstall(true, true)
    }
  }
}
