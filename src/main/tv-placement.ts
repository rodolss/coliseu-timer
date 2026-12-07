import type { Bounds } from '@shared/displays'

/** The part of a BrowserWindow that puts a TV on its screen. */
export interface PlaceableWindow {
  isFullScreen(): boolean
  setFullScreen(flag: boolean): void
  setBounds(bounds: Bounds): void
  showInactive(): void
}

/** Shows the window fullscreen on the screen with these bounds, without taking the focus. */
export function placeFullscreen(win: PlaceableWindow, bounds: Bounds): void {
  if (win.isFullScreen()) win.setFullScreen(false)
  // Moved before showing, so a new window appears straight on its screen.
  win.setBounds(bounds)
  win.showInactive()
  // And moved again once shown: when a TV's screen is disconnected, Windows moves its window onto
  // the notebook's screen, and showing it again puts it back there. Fullscreen would then cover
  // the panel instead of the TV that was plugged back in.
  win.setBounds(bounds)
  win.setFullScreen(true)
}
