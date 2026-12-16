import { samePage } from './page-url'

/** The part of Electron's WebContents that lockNavigation touches (lets tests pass a fake). */
export interface NavigableContents {
  on(event: 'will-navigate', listener: (event: { preventDefault(): void }, url: string) => void): unknown
  setWindowOpenHandler(handler: () => { action: 'deny' }): void
}

/**
 * The app only ever shows its own pages. Dropping a file (a logo, a pairings PDF) onto a window
 * or clicking a link would otherwise replace the panel or a TV with that file.
 */
export function lockNavigation(contents: NavigableContents, ownPage?: string): void {
  // A window the host page opened starts empty and then loads its own page: that one load is allowed.
  contents.on('will-navigate', (event, url) => {
    if (ownPage === undefined || !samePage(url, ownPage)) event.preventDefault()
  })
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
}

/** media: lists audio outputs by name; speaker-selection: setSinkId to a TV's HDMI output. */
const ALLOWED_PERMISSIONS = new Set(['media', 'speaker-selection', 'fullscreen'])

/**
 * display-capture: a TV window may capture a window of this computer (to show it live); the
 * panel and any other page may not.
 */
export function isPermissionAllowed(permission: string, pageUrl = ''): boolean {
  if (permission === 'display-capture') return /[?&]view=tv(&|$)/.test(pageUrl)
  return ALLOWED_PERMISSIONS.has(permission)
}

export function windowPreferences(preload: string) {
  return {
    preload,
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    // TV windows never get a click, so alarms must be allowed to start on their own.
    autoplayPolicy: 'no-user-gesture-required' as const,
    // A minimized panel or a covered TV must keep its clock and alarms on time.
    backgroundThrottling: false
  }
}
