import { join } from 'node:path'
import { app, BrowserWindow, Menu, nativeImage, screen, Tray } from 'electron'
import { hasTaskbar, planTvWindows, type DisplayInfo, type TvWindowPlan } from '@shared/displays'
import { widgetBounds, widgetChampionships, widgetSize } from '@shared/widget'
import type { PeekGuard } from './peek-guard'
import type { Store } from './store'
import { placeFullscreen } from './tv-placement'
import { createWidgetDrag } from './widget-drag'
import { lockNavigation, windowPreferences } from './window-security'

const BACKGROUND = '#050505'
const IDENTIFY_MS = 4000

export interface WindowManager {
  openPanel(): void
  focusPanel(): void
  /** Shows or hides the desktop widget: it shows while the panel is not in front. */
  updateWidget(): void
  syncTvWindows(): void
  identify(): void
  listDisplays(): DisplayInfo[]
  allWindows(): BrowserWindow[]
  /** The widget's page says the organizer started or stopped dragging it. */
  widgetDrag(phase: 'start' | 'end'): void
  /** The TVs whose window is open and working. */
  liveTvIds(): string[]
}

interface TvWindow {
  win: BrowserWindow
  framed: boolean
  applied: string
}

export function createWindowManager(store: Store, peek?: PeekGuard): WindowManager {
  const preload = join(__dirname, '../preload/index.js')
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  let panel: BrowserWindow | null = null
  const tvWindows = new Map<string, TvWindow>()
  let tray: Tray | null = null
  let widget: BrowserWindow | null = null
  let quitting = false
  app.on('before-quit', () => {
    quitting = true
  })

  const webPreferences = windowPreferences(preload)

  /** The organizer can drag the widget anywhere on the main screen; it remembers the place. */
  const drag = createWidgetDrag({
    cursor: () => screen.getCursorScreenPoint(),
    getBounds: () => (widget && !widget.isDestroyed() ? widget.getBounds() : null),
    setPosition: (x, y) => widget?.setPosition(x, y),
    workArea: () => screen.getPrimaryDisplay().workArea,
    onDrop: (widgetPlace) => store.dispatch({ type: 'settings/update', patch: { widgetPlace } }),
    every: (fn, ms) => {
      const timer = setInterval(fn, ms)
      return () => clearInterval(timer)
    }
  })

  /** Every window goes through here once: lock it to the app's own pages, then load its view. */
  function load(win: BrowserWindow, query: Record<string, string>): void {
    lockNavigation(win.webContents)
    if (devUrl) void win.loadURL(`${devUrl}?${new URLSearchParams(query).toString()}`)
    else void win.loadFile(join(__dirname, '../renderer/index.html'), { query })
  }

  function listDisplays(): DisplayInfo[] {
    const primaryId = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d) => ({
      id: d.id,
      label: d.label,
      primary: d.id === primaryId,
      bounds: { ...d.bounds },
      taskbar: hasTaskbar(d.bounds, d.workArea)
    }))
  }

  function openPanel(): void {
    const work = screen.getPrimaryDisplay().workArea
    panel = new BrowserWindow({
      ...work,
      show: false,
      title: 'ColiseuTCG Timer',
      backgroundColor: BACKGROUND,
      autoHideMenuBar: true,
      webPreferences
    })
    panel.once('ready-to-show', () => {
      panel?.maximize()
      panel?.show()
    })
    // The widget follows what the panel does: in front → gone; hidden, minimized or behind → there.
    for (const event of ['focus', 'blur', 'show', 'hide', 'minimize', 'restore', 'maximize']) panel.on(event as 'focus', updateWidget)
    // Closing the panel only hides it: the TVs keep running, and the tray icon brings it back.
    // Only "Sair" in the tray menu (or Windows shutting down) really quits.
    panel.on('close', (event) => {
      if (quitting) return
      event.preventDefault()
      panel?.hide()
    })
    panel.on('closed', () => {
      panel = null
      app.quit()
    })
    load(panel, { view: 'panel' })
    createTray()
  }

  /** The panel is the window the organizer is looking at now. */
  const panelInFront = (): boolean => !!panel && panel.isVisible() && !panel.isMinimized() && panel.isFocused()

  /**
   * A small, always-on-top timer above the Windows clock, so the organizer sees the tournaments
   * while the panel is closed, minimized or behind other windows. It never takes the focus; a
   * click on it brings the panel back.
   */
  function updateWidget(): void {
    if (quitting) return
    const state = store.getState()
    const rows = state.settings.showWidget ? widgetChampionships(state).length : 0
    const wanted = rows > 0 && !panelInFront()
    if (!wanted) drag.cancel()
    if (!wanted && (!widget || widget.isDestroyed())) return
    const bounds = widgetBounds(state.settings.widgetPlace, widgetSize(Math.max(1, rows)), screen.getPrimaryDisplay().workArea)
    if (!widget || widget.isDestroyed()) {
      widget = new BrowserWindow({
        ...bounds,
        show: false,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        skipTaskbar: true,
        focusable: false,
        hasShadow: false,
        title: 'ColiseuTCG Timer — widget',
        webPreferences
      })
      widget.setAlwaysOnTop(true, 'screen-saver')
      load(widget, { view: 'widget' })
      widget.once('ready-to-show', () => {
        widget?.showInactive()
        updateWidget()
      })
      widget.on('closed', () => {
        widget = null
      })
      return
    }
    // While it is dragged, the window follows the cursor; it settles where it is let go.
    if (!drag.dragging()) widget.setBounds(bounds)
    // Never hidden and shown again: a transparent window that was hidden stops receiving the
    // mouse on Windows (the click on it would do nothing the second time). It stays open, and is
    // either seen and clickable, or invisible and click-through.
    widget.setOpacity(wanted ? 1 : 0)
    widget.setIgnoreMouseEvents(!wanted)
    if (wanted && !widget.isVisible() && !widget.webContents.isLoading()) widget.showInactive()
  }

  function createTray(): void {
    if (tray) return
    const iconPath = app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build/icon.png')
    tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32 }))
    tray.setToolTip('ColiseuTCG Timer — rodando em segundo plano')
    // Built at each right click, so the mouse item shows the current state.
    tray.on('right-click', () =>
      tray?.popUpContextMenu(
        Menu.buildFromTemplate([
          { label: 'Abrir painel', click: () => focusPanel() },
          {
            label: 'Travar mouse na tela principal',
            type: 'checkbox',
            checked: store.getState().settings.lockMouse,
            click: (item) => store.dispatch({ type: 'settings/update', patch: { lockMouse: item.checked } })
          },
          { type: 'separator' },
          { label: 'Sair', click: () => app.quit() }
        ])
      )
    )
    tray.on('click', () => focusPanel())
  }

  function focusPanel(): void {
    if (!panel) return
    if (!panel.isVisible()) panel.show()
    if (panel.isMinimized()) panel.restore()
    // Windows only gives the front to a window the user just acted on: a click on the (non-activating)
    // widget is not that, so the panel would open behind. Passing through "always on top" brings it
    // to the front for real.
    panel.setAlwaysOnTop(true)
    panel.moveTop()
    panel.focus()
    panel.setAlwaysOnTop(false)
  }

  function createTvWindow(tvId: string, framed: boolean): TvWindow {
    const win = new BrowserWindow({
      width: 1280,
      height: 720,
      show: false,
      frame: framed,
      // Fullscreen TVs are not something to click in the taskbar; test-mode windows are.
      skipTaskbar: !framed,
      autoHideMenuBar: true,
      backgroundColor: BACKGROUND,
      title: 'ColiseuTCG Timer — TV',
      webPreferences
    })
    // The timers stay on the TVs while the organizer hovers the taskbar's thumbnails.
    peek?.exclude(win.getNativeWindowHandle())
    win.on('close', (event) => {
      if (quitting) return
      event.preventDefault()
      win.hide()
    })
    load(win, { view: 'tv', id: tvId })
    return { win, framed, applied: '' }
  }

  /** Raises the TV above every other window on its screen, or lets other windows cover it. */
  function setOnTop(win: BrowserWindow, onTop: boolean): void {
    if (!onTop) {
      win.setAlwaysOnTop(false)
      return
    }
    // (A Windows taskbar on that display can still draw on top; Settings warns about it.)
    win.setAlwaysOnTop(true, 'screen-saver')
    win.moveTop()
  }

  function apply(entry: TvWindow, plan: TvWindowPlan): void {
    const key = JSON.stringify(plan)
    if (entry.applied === key) return
    const sameScreen = entry.applied === JSON.stringify({ ...plan, onTop: !plan.onTop })
    entry.applied = key
    const { win } = entry
    if (sameScreen) {
      // Only "Liberar tela" / "Manter por cima" changed: no need to redo fullscreen.
      setOnTop(win, plan.onTop)
      return
    }
    if (plan.mode !== 'fullscreen') win.setAlwaysOnTop(false)
    if (plan.mode === 'hidden') {
      win.setFullScreen(false)
      win.hide()
      return
    }
    if (plan.mode === 'windowed') {
      win.setFullScreen(false)
      win.showInactive()
      return
    }
    placeFullscreen(win, plan.bounds!)
    // A TV display shows only the timer, unless the operator released that screen.
    setOnTop(win, plan.onTop)
  }

  function syncTvWindows(): void {
    const state = store.getState()
    const plans = planTvWindows(state.tvs, listDisplays(), state.settings.testMode)
    const wanted = new Set(plans.map((p) => p.tvId))

    for (const [tvId, entry] of tvWindows) {
      if (!wanted.has(tvId)) {
        entry.win.destroy()
        tvWindows.delete(tvId)
      }
    }

    for (const plan of plans) {
      const framed = plan.mode === 'windowed'
      let entry = tvWindows.get(plan.tvId)
      if (entry && entry.framed !== framed && plan.mode !== 'hidden') {
        entry.win.destroy()
        entry = undefined
      }
      if (!entry) {
        entry = createTvWindow(plan.tvId, framed)
        tvWindows.set(plan.tvId, entry)
      }
      const tv = state.tvs.find((t) => t.id === plan.tvId)
      entry.win.setTitle(`ColiseuTCG Timer — ${tv?.name ?? 'TV'}`)
      apply(entry, plan)
    }
  }

  function identify(): void {
    listDisplays().forEach((display, index) => {
      const width = Math.min(720, display.bounds.width)
      const height = Math.min(420, display.bounds.height)
      const win = new BrowserWindow({
        x: Math.round(display.bounds.x + (display.bounds.width - width) / 2),
        y: Math.round(display.bounds.y + (display.bounds.height - height) / 2),
        width,
        height,
        frame: false,
        resizable: false,
        movable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        focusable: false,
        show: false,
        backgroundColor: BACKGROUND,
        webPreferences
      })
      win.setAlwaysOnTop(true, 'screen-saver')
      win.once('ready-to-show', () => win.showInactive())
      load(win, { view: 'identify', n: String(index + 1), label: display.label, primary: display.primary ? '1' : '0' })
      setTimeout(() => {
        if (!win.isDestroyed()) win.destroy()
      }, IDENTIFY_MS)
    })
  }

  for (const event of ['display-added', 'display-removed', 'display-metrics-changed'] as const) {
    screen.on(event as 'display-added', () => {
      syncTvWindows()
    })
  }

  return {
    openPanel,
    focusPanel,
    updateWidget,
    syncTvWindows,
    identify,
    listDisplays,
    allWindows: () => BrowserWindow.getAllWindows(),
    widgetDrag: (phase) => (phase === 'start' ? drag.start() : drag.end()),
    liveTvIds: () => [...tvWindows.keys()]
  }
}
