import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, Menu, nativeImage, screen, Tray, type WebContents } from 'electron'
import type { TvNotice } from '@shared/api'
import { hasTaskbar, IDENTIFY_MS, planTvWindows, type DisplayInfo, type TvWindowPlan } from '@shared/displays'
import { widgetBounds, widgetChampionships, widgetSize } from '@shared/widget'
import { createHeartbeat } from './heartbeat'
import { createOpenQueue } from './open-queue'
import type { PeekGuard } from './peek-guard'
import type { Store } from './store'
import { placeFullscreen } from './tv-placement'
import { createTvRecovery } from './tv-recovery'
import { planWindowChanges, widgetAction } from './tv-window-sync'
import { createWidgetDrag } from './widget-drag'
import { lockNavigation, windowPreferences } from './window-security'

const BACKGROUND = '#050505'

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

export interface WindowManagerOptions {
  /** The TVs whose window is open and working changed (the panel sounds the others' alarms). */
  onLiveTvsChange?: (tvIds: string[]) => void
  /** The TVs' process crashed: they were reopened, or left closed after crashing too often. */
  onNotice?: (kind: TvNotice) => void
}

export function createWindowManager(store: Store, peek?: PeekGuard, options: WindowManagerOptions = {}): WindowManager {
  const preload = join(__dirname, '../preload/index.js')
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  let panel: BrowserWindow | null = null
  const tvWindows = new Map<string, TvWindow>()
  // TV windows whose page has loaded and whose process is alive.
  const live = new Set<string>()
  const setLive = (tvId: string, on: boolean): void => {
    if (live.has(tvId) === on) return
    if (on) live.add(tvId)
    else live.delete(tvId)
    options.onLiveTvsChange?.([...live])
  }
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

  /** The address of one of the app's views (the same page, told which view by its query). */
  function pageUrl(query: Record<string, string>): string {
    const search = new URLSearchParams(query).toString()
    const page = devUrl ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href
    return new URL(`${page}?${search}`).href
  }

  /** Every window the main process makes goes through here once: lock it to the app's own pages, then load its view. */
  function load(win: BrowserWindow, query: Record<string, string>): void {
    lockNavigation(win.webContents)
    void win.loadURL(pageUrl(query))
  }

  /*
   * The TVs and the widget are opened by a hidden "host" page with window.open, so they all live in
   * the host's one process instead of one process each (each process costs its own memory, and its
   * own drawing and image caches). The panel keeps its own process: what the organizer does there
   * never slows the TVs down.
   */
  /** Runs fn after ms; returns a cancel. */
  const schedule = (fn: () => void, ms: number): (() => void) => {
    const timer = setTimeout(fn, ms)
    return () => clearTimeout(timer)
  }
  const queue = createOpenQueue<BrowserWindow>({ schedule })
  let host: BrowserWindow | null = null
  const opening = new Set<string>()
  let widgetOpening = false

  const recovery = createTvRecovery({
    now: Date.now,
    schedule,
    restart: reopenTvs,
    notify: (kind) => options.onNotice?.(kind)
  })

  /** The shared process of the TVs crashing or hanging, seen from any of its windows, reopens them all. */
  function watchProcess(contents: WebContents, isCurrent: () => boolean): void {
    contents.on('render-process-gone', () => {
      if (!quitting && isCurrent()) recovery.crashed()
    })
    contents.on('unresponsive', () => {
      if (quitting || !isCurrent()) return
      recovery.unresponsive(() => {
        if (!contents.isDestroyed()) contents.forcefullyCrashRenderer()
      })
    })
    contents.on('responsive', () => recovery.responsive())
  }

  /** After a crash: every TV window, the widget and the host are made again, from the current plan. */
  function reopenTvs(): void {
    if (quitting) return
    for (const tvId of [...tvWindows.keys()]) closeTv(tvId)
    opening.clear()
    if (widget) {
      const gone = widget
      widget = null
      if (!gone.isDestroyed()) gone.destroy()
    }
    widgetOpening = false
    const old = host
    host = null
    queue.reset()
    if (old && !old.isDestroyed()) old.destroy()
    syncTvWindows()
    updateWidget()
  }

  function ensureHost(): void {
    if (host && !host.isDestroyed()) return
    const win = new BrowserWindow({ show: false, skipTaskbar: true, title: 'ColiseuTCG Timer — TVs', backgroundColor: BACKGROUND, webPreferences })
    host = win
    const contents = win.webContents
    contents.on('will-navigate', (event) => event.preventDefault())
    watchProcess(contents, () => host === win)
    // Only the windows the main process asked for, with the options it chose.
    contents.setWindowOpenHandler((details) => queue.handleOpen(details))
    contents.on('did-create-window', (child, details) => {
      // One that came after its request was dropped (it took too long): nobody would manage it.
      if (!queue.created(child, { url: details.url, frameName: details.frameName })) child.destroy()
    })
    // Electron only reports a hang when a window misses an input event, and the TVs get none: the
    // page is asked every few seconds instead; one that stops answering is crashed, so the TVs reopen.
    const heartbeat = createHeartbeat({
      now: Date.now,
      schedule,
      ping: () => contents.executeJavaScript('0'),
      onDead: () => {
        if (!quitting && host === win && !contents.isDestroyed()) contents.forcefullyCrashRenderer()
      }
    })
    contents.once('did-finish-load', () => {
      queue.ready((url, name) => void contents.executeJavaScript(`window.open(${JSON.stringify(url)}, ${JSON.stringify(name)}); 0`, true))
      heartbeat.start()
    })
    contents.on('render-process-gone', () => heartbeat.stop())
    win.on('closed', () => {
      heartbeat.stop()
      if (host === win) host = null
    })
    void win.loadURL(pageUrl({ view: 'host' }))
  }

  /** With no TV window and no widget, the host (and its process) goes too. */
  function dropHostIfIdle(): void {
    if (tvWindows.size || opening.size || widget || widgetOpening || !host) return
    const idle = host
    host = null
    queue.reset()
    if (!idle.isDestroyed()) idle.destroy()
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
    const action = widgetAction(rows, wanted, !!widget && !widget.isDestroyed())
    if (action === 'none') return
    if (action === 'close') {
      // Nothing to show: the window goes (an invisible one would only use memory).
      const gone = widget!
      widget = null
      gone.destroy()
      dropHostIfIdle()
      return
    }
    const bounds = widgetBounds(state.settings.widgetPlace, widgetSize(Math.max(1, rows)), screen.getPrimaryDisplay().workArea)
    if (action === 'open') {
      if (widgetOpening) return
      widgetOpening = true
      ensureHost()
      const options = {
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
      }
      const url = pageUrl({ view: 'widget' })
      void queue.request('widget', url, options).then((win) => {
        widgetOpening = false
        widget = win
        lockNavigation(win.webContents, url)
        watchProcess(win.webContents, () => widget === win)
        win.setAlwaysOnTop(true, 'screen-saver')
        win.once('ready-to-show', () => {
          if (!win.isDestroyed()) win.showInactive()
          updateWidget()
        })
        // (Its page loading also counts: a window opened by a page may not say ready-to-show.)
        win.webContents.once('did-finish-load', () => updateWidget())
        win.on('closed', () => {
          if (widget === win) widget = null
          dropHostIfIdle()
        })
        updateWidget()
      }, (error: unknown) => {
        // It did not open in time: asked again.
        console.warn(error)
        widgetOpening = false
        updateWidget()
      })
      return
    }
    const win = widget!
    // While it is dragged, the window follows the cursor; it settles where it is let go.
    if (!drag.dragging()) win.setBounds(bounds)
    // Never hidden and shown again while there is something to show: a transparent window that was
    // hidden stops receiving the mouse on Windows (the click on it would do nothing the second
    // time). It is either seen and clickable, or invisible and click-through.
    const shown = action === 'show'
    win.setOpacity(shown ? 1 : 0)
    win.setIgnoreMouseEvents(!shown)
    if (shown && !win.isVisible() && !win.webContents.isLoading()) win.showInactive()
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

  /** Asks the host for a TV's window; once it exists, the current plan is applied to it. */
  function openTv(tvId: string, framed: boolean): void {
    opening.add(tvId)
    ensureHost()
    const options = {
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
    }
    const url = pageUrl({ view: 'tv', id: tvId })
    void queue.request(`tv:${tvId}`, url, options).then((win) => {
      opening.delete(tvId)
      lockNavigation(win.webContents, url)
      tvWindows.set(tvId, setupTvWindow(win, tvId, framed))
      // The plan may have changed while it opened: apply the current one (or close it).
      syncTvWindows()
    }, (error: unknown) => {
      // It did not open in time: asked again.
      console.warn(error)
      opening.delete(tvId)
      syncTvWindows()
    })
  }

  function setupTvWindow(win: BrowserWindow, tvId: string, framed: boolean): TvWindow {
    // The timers stay on the TVs while the organizer hovers the taskbar's thumbnails.
    peek?.exclude(win.getNativeWindowHandle())
    win.on('close', (event) => {
      if (quitting) return
      event.preventDefault()
      win.hide()
    })
    // Live once its page has loaded; not live once it is gone or its process died.
    const current = () => tvWindows.get(tvId)?.win === win
    win.webContents.on('did-finish-load', () => {
      if (current()) setLive(tvId, true)
    })
    win.webContents.on('render-process-gone', () => {
      if (current()) setLive(tvId, false)
    })
    watchProcess(win.webContents, current)
    win.on('closed', () => {
      if (current() || !tvWindows.has(tvId)) setLive(tvId, false)
    })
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
    if (plan.mode === 'windowed') {
      win.setFullScreen(false)
      win.showInactive()
      return
    }
    placeFullscreen(win, plan.bounds!)
    // A TV display shows only the timer, unless the operator released that screen.
    setOnTop(win, plan.onTop)
  }

  function closeTv(tvId: string): void {
    const entry = tvWindows.get(tvId)
    if (!entry) return
    tvWindows.delete(tvId)
    setLive(tvId, false)
    entry.win.destroy()
  }

  function syncTvWindows(): void {
    const state = store.getState()
    const plans = planTvWindows(state.tvs, listDisplays(), state.settings.testMode)
    const changes = planWindowChanges(plans, tvWindows, opening)
    for (const tvId of changes.close) closeTv(tvId)
    for (const { tvId, framed } of changes.open) openTv(tvId, framed)
    for (const plan of plans) {
      const entry = tvWindows.get(plan.tvId)
      if (!entry) continue
      const tv = state.tvs.find((t) => t.id === plan.tvId)
      entry.win.setTitle(`ColiseuTCG Timer — ${tv?.name ?? 'TV'}`)
      apply(entry, plan)
    }
    dropHostIfIdle()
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
    liveTvIds: () => [...live]
  }
}
