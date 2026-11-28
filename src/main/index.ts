import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { app, BrowserWindow, screen } from 'electron'
import { IPC } from '@shared/api'
import type { DisplayInfo } from '@shared/displays'
import { parseState } from '@shared/persistence'
import { registerIpc } from './ipc'
import { handleMediaProtocol, registerMediaScheme } from './media'
import { readStateFile, writeStateFileAtomic } from './state-file'
import { createStore } from './store'

registerMediaScheme()

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#050505',
    title: 'ColiseuTCG Timer',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void win.loadURL(`${devUrl}?view=panel`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { query: { view: 'panel' } })
}

void app.whenReady().then(() => {
  const userData = app.getPath('userData')
  const statePath = join(userData, 'state.json')
  const mediaDir = join(userData, 'media')

  const store = createStore({
    initial: parseState(readStateFile(statePath), Date.now(), randomUUID),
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
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.stateChanged, state)
    }
  })
  setInterval(() => store.tick(), 250)
  app.on('before-quit', () => store.flush())

  handleMediaProtocol(mediaDir)
  registerIpc(
    store,
    {
      listDisplays: (): DisplayInfo[] =>
        screen.getAllDisplays().map((d) => ({
          id: d.id,
          label: d.label,
          primary: d.id === screen.getPrimaryDisplay().id,
          bounds: d.bounds
        })),
      identify: () => undefined
    },
    mediaDir
  )
  createWindow()
})

app.on('window-all-closed', () => app.quit())
