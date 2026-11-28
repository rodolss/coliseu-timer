import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type ColiseuApi } from '@shared/api'
import type { AppState } from '@shared/model'

const api: ColiseuApi = {
  getState: () => ipcRenderer.invoke(IPC.getState),
  onState: (cb) => {
    const listener = (_event: IpcRendererEvent, state: AppState): void => cb(state)
    ipcRenderer.on(IPC.stateChanged, listener)
    return () => ipcRenderer.removeListener(IPC.stateChanged, listener)
  },
  dispatch: (cmd) => ipcRenderer.send(IPC.command, cmd),
  listDisplays: () => ipcRenderer.invoke(IPC.listDisplays),
  identifyDisplays: () => ipcRenderer.send(IPC.identify),
  pickMedia: (kind) => ipcRenderer.invoke(IPC.pickMedia, kind),
  listWindows: () => ipcRenderer.invoke(IPC.listWindows),
  captureWindow: (id) => ipcRenderer.invoke(IPC.captureWindow, id)
}

contextBridge.exposeInMainWorld('coliseu', api)
