import { randomUUID } from 'node:crypto'
import { totalmem } from 'node:os'
import { join } from 'node:path'
import { app, desktopCapturer, Menu, powerSaveBlocker, screen, session } from 'electron'
import { autoUpdater } from 'electron-updater'
import { IPC } from '@shared/api'
import { tvsToAdd } from '@shared/displays'
import type { AppState } from '@shared/model'
import { isLowMemory } from '@shared/lite'
import { parseState } from '@shared/persistence'
import { registerIpc } from './ipc'
import { handleMediaProtocol, registerMediaScheme } from './media'
import { loadStateFile, writeStateFileAtomic } from './state-file'
import { createLiveWatch } from './live-watch'
import { createMouseLock } from './mouse-lock'
import { createPeekGuard } from './peek-guard'
import { createStore } from './store'
import { isPermissionAllowed } from './window-security'
import { createUpdater } from './updater'
import { createVoice } from './voice'
import { createWindowManager, type WindowManager } from './windows'

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  registerMediaScheme()
  void app.whenReady().then(start)
}

function applyLoginItem(openAtLogin: boolean): void {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin })
}

function start(): void {
  Menu.setApplicationMenu(null)
  // Electron grants every permission by default; the app only needs audio outputs and fullscreen.
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => callback(isPermissionAllowed(permission, wc.getURL())))
  session.defaultSession.setPermissionCheckHandler((wc, permission) => isPermissionAllowed(permission, wc?.getURL() ?? ''))
  const userData = app.getPath('userData')
  const statePath = join(userData, 'state.json')
  const mediaDir = join(userData, 'media')
  const loaded = loadStateFile(statePath)
  if (loaded.source === 'tmp' || loaded.source === 'bak') console.warn(`Estado recuperado de ${loaded.source}`)

  let windows: WindowManager | null = null
  let mouseLock: ReturnType<typeof createMouseLock> | null = null
  let previous: AppState | null = null

  const store = createStore({
    initial: parseState(loaded.raw, Date.now(), randomUUID, { lowMemory: isLowMemory(totalmem()) }),
    now: Date.now,
    newId: randomUUID,
    save: (state) => {
      try {
        writeStateFileAtomic(statePath, state)
      } catch (error) {
        console.error('Falha ao salvar o estado', error)
      }
    },
    broadcast: (state) => {
      if (!windows) return
      for (const win of windows.allWindows()) win.webContents.send(IPC.stateChanged, state)
      if (!previous || previous.tvs !== state.tvs || previous.settings.testMode !== state.settings.testMode) {
        windows.syncTvWindows()
      }
      if (previous && previous.settings.lockMouse !== state.settings.lockMouse) mouseLock?.set(state.settings.lockMouse)
      if (previous && previous.settings.openAtLogin !== state.settings.openAtLogin) {
        applyLoginItem(state.settings.openAtLogin)
      }
      windows.updateWidget()
      previous = state
    }
  })
  previous = store.getState()
  // Loading may upgrade saved data (e.g. a print's leave time, game logos): save it, so a restart
  // does not start those over.
  store.saveNow()
  windows = createWindowManager(store, createPeekGuard({ scriptPath: join(userData, 'peek.ps1') }), {
    // The panel sounds the alarms of the TVs that have no live window.
    onLiveTvsChange: (tvIds) => windows?.allWindows().forEach((win) => win.webContents.send(IPC.liveTvsChanged, tvIds)),
    // The panel tells the organizer when the TVs crashed and reopened.
    onNotice: (kind) => windows?.allWindows().forEach((win) => win.webContents.send(IPC.notice, kind))
  })
  // The mouse stays on the main screen (it is freed when the program closes, even if it crashes).
  mouseLock = createMouseLock({ scriptPath: join(userData, 'mouse.ps1'), parentPid: process.pid })
  mouseLock.set(store.getState().settings.lockMouse)

  handleMediaProtocol(mediaDir)
  // Updates itself from the project's GitHub Releases: downloads in the background, installs on close.
  const updater = createUpdater({
    autoUpdater,
    packaged: app.isPackaged,
    currentVersion: app.getVersion(),
    send: (info) => windows?.allWindows().forEach((win) => win.webContents.send(IPC.updateChanged, info)),
    everyMs: 4 * 60 * 60_000
  })
  // Spoken announcements, with Windows' voices; each sentence is made once and kept as a sound.
  const voice = createVoice({ mediaDir, scriptPath: join(userData, 'voz.ps1') })
  registerIpc(store, windows, mediaDir, updater, voice)

  // Every screen plugged into the computer shows up as a TV on the panel, now and whenever one is connected.
  const addMissingTvs = (): void => {
    if (!windows) return
    const state = store.getState()
    for (const tv of tvsToAdd(state.tvs, windows.listDisplays(), [])) {
      store.dispatch({ type: 'tv/create', name: tv.name, display: tv.display })
    }
  }
  addMissingTvs()
  screen.on('display-added', addMissingTvs)

  windows.openPanel()
  windows.syncTvWindows()
  applyLoginItem(store.getState().settings.openAtLogin)
  powerSaveBlocker.start('prevent-display-sleep')

  setInterval(() => store.tick(), 250)
  // A window shown live on a TV leaves it when that window is closed or minimized.
  const liveWatch = createLiveWatch({
    championships: () => store.getState().championships,
    tvs: () => store.getState().tvs,
    sources: async () =>
      (await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 8, height: 8 } })).map((s) => ({ id: s.id, hasPicture: !s.thumbnail.isEmpty() })),
    dispatch: (cmd) => store.dispatch(cmd)
  })
  setInterval(() => void liveWatch.check().catch(() => {}), 3000)
  app.on('second-instance', () => windows?.focusPanel())
  app.on('before-quit', () => {
    mouseLock?.stop()
    store.flush()
  })
}

app.on('window-all-closed', () => app.quit())
