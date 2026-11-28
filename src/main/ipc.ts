import { basename } from 'node:path'
import { BrowserWindow, dialog, ipcMain, type FileFilter, type OpenDialogOptions } from 'electron'
import { IPC, type PickedMedia } from '@shared/api'
import type { Command } from '@shared/commands'
import type { DisplayInfo } from '@shared/displays'
import { importMediaFile } from './media-files'
import type { Store } from './store'

export interface DisplayControls {
  listDisplays(): DisplayInfo[]
  identify(): void
}

const MEDIA_FILTERS: Record<'image' | 'sound', FileFilter> = {
  image: { name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
  sound: { name: 'Sons', extensions: ['mp3', 'wav', 'ogg'] }
}

export function registerIpc(store: Store, displays: DisplayControls, mediaDir: string): void {
  ipcMain.handle(IPC.getState, () => store.getState())
  ipcMain.on(IPC.command, (_event, cmd: unknown) => {
    if (typeof cmd === 'object' && cmd !== null && typeof (cmd as { type?: unknown }).type === 'string') {
      store.dispatch(cmd as Command)
    }
  })
  ipcMain.handle(IPC.listDisplays, () => displays.listDisplays())
  ipcMain.on(IPC.identify, () => displays.identify())
  ipcMain.handle(IPC.pickMedia, async (event, kind: unknown): Promise<PickedMedia | null> => {
    if (kind !== 'image' && kind !== 'sound') return null
    const owner = BrowserWindow.fromWebContents(event.sender)
    const options: OpenDialogOptions = {
      title: kind === 'image' ? 'Escolher imagem' : 'Escolher som',
      properties: ['openFile'],
      filters: [MEDIA_FILTERS[kind]]
    }
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options)
    const source = result.filePaths[0]
    if (result.canceled || !source) return null
    return { file: importMediaFile(mediaDir, source), label: basename(source) }
  })
}
