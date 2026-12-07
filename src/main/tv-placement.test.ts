import { expect, test } from 'vitest'
import type { Bounds } from '@shared/displays'
import { placeFullscreen } from './tv-placement'

const NOTEBOOK: Bounds = { x: 0, y: 0, width: 3440, height: 1440 }
const TV: Bounds = { x: -1080, y: 95, width: 1080, height: 1920 }
const SCREENS = [NOTEBOOK, TV]

const screenOf = (b: Bounds): Bounds => {
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  return SCREENS.find((s) => cx >= s.x && cx < s.x + s.width && cy >= s.y && cy < s.y + s.height) ?? NOTEBOOK
}

/**
 * A window as Windows treats it (measured on a real PC with Electron, 2026-12-06): fullscreen
 * covers the screen the window is on, and a hidden window that Windows itself had moved (its
 * screen was disconnected) goes back to that spot when it is shown, wherever it was set to meanwhile.
 */
function windowsWindow(at: Bounds, options: { movedByWindowsTo?: Bounds } = {}) {
  let bounds = at
  let reshowAt = options.movedByWindowsTo
  let visible = false
  let fullscreen = false
  let shownOn: Bounds | null = null
  return {
    isFullScreen: () => fullscreen,
    setFullScreen(flag: boolean) {
      fullscreen = flag
      if (flag) bounds = screenOf(bounds)
    },
    setBounds(b: Bounds) {
      bounds = b
    },
    showInactive() {
      if (!visible && reshowAt) {
        bounds = reshowAt
        reshowAt = undefined
      }
      if (!visible) shownOn = screenOf(bounds)
      visible = true
    },
    fullscreenOn: () => (fullscreen ? screenOf(bounds) : null),
    firstShownOn: () => shownOn
  }
}

test('a new TV window goes fullscreen on its screen, without showing up on the notebook first', () => {
  const win = windowsWindow({ x: 1080, y: 360, width: 1280, height: 720 })
  placeFullscreen(win, TV)
  expect(win.fullscreenOn()).toEqual(TV)
  expect(win.firstShownOn()).toEqual(TV)
})

test('a TV whose screen was disconnected and plugged back goes fullscreen on that screen, not over the panel', () => {
  // When its screen left, Windows moved the TV window onto the notebook's screen; then it was hidden.
  const movedTo = { x: 8, y: 0, width: 1080, height: 1432 }
  const win = windowsWindow(movedTo, { movedByWindowsTo: movedTo })
  placeFullscreen(win, TV)
  expect(win.fullscreenOn()).toEqual(TV)
})
