import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type ColiseuApi, type TvNotice } from '@shared/api'
import type { AppState } from '@shared/model'
import type { UpdateInfo } from '@shared/update'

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
  focusPanel: () => ipcRenderer.send(IPC.focusPanel),
  widgetDrag: (phase) => ipcRenderer.send(IPC.widgetDrag, phase),
  pickMedia: (kind) => ipcRenderer.invoke(IPC.pickMedia, kind),
  listWindows: () => ipcRenderer.invoke(IPC.listWindows),
  captureWindow: (id) => ipcRenderer.invoke(IPC.captureWindow, id),
  getUpdate: () => ipcRenderer.invoke(IPC.getUpdate),
  onUpdate: (cb) => {
    const listener = (_event: IpcRendererEvent, info: UpdateInfo): void => cb(info)
    ipcRenderer.on(IPC.updateChanged, listener)
    return () => ipcRenderer.removeListener(IPC.updateChanged, listener)
  },
  installUpdate: () => ipcRenderer.send(IPC.installUpdate),
  speak: (ssml) => ipcRenderer.invoke(IPC.speak, ssml),
  getSystemInfo: () => ipcRenderer.invoke(IPC.getSystemInfo),
  getLiveTvs: () => ipcRenderer.invoke(IPC.getLiveTvs),
  onLiveTvs: (cb) => {
    const listener = (_event: IpcRendererEvent, ids: string[]): void => cb(ids)
    ipcRenderer.on(IPC.liveTvsChanged, listener)
    return () => ipcRenderer.removeListener(IPC.liveTvsChanged, listener)
  },
  onNotice: (cb) => {
    const listener = (_event: IpcRendererEvent, kind: TvNotice): void => cb(kind)
    ipcRenderer.on(IPC.notice, listener)
    return () => ipcRenderer.removeListener(IPC.notice, listener)
  }
}

contextBridge.exposeInMainWorld('coliseu', api)
