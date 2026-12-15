import { totalmem } from 'node:os'
import { basename } from 'node:path'
import { BrowserWindow, desktopCapturer, dialog, ipcMain, type FileFilter, type OpenDialogOptions } from 'electron'
import { IPC, type PickedMedia, type SystemInfo, type WindowSource } from '@shared/api'
import type { Command } from '@shared/commands'
import type { DisplayInfo } from '@shared/displays'
import { importMediaFile } from './media-files'
import { pickableWindows, savePrint } from './window-capture'
import type { Store } from './store'
import type { Updater } from './updater'
import type { Voice } from './voice'

export interface DisplayControls {
  listDisplays(): DisplayInfo[]
  identify(): void
  focusPanel(): void
  widgetDrag(phase: 'start' | 'end'): void
  /** The TVs whose window is open and working. */
  liveTvIds(): string[]
}

const MEDIA_FILTERS: Record<'image' | 'sound', FileFilter> = {
  image: { name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
  sound: { name: 'Sons', extensions: ['mp3', 'wav', 'ogg'] }
}

export function registerIpc(store: Store, displays: DisplayControls, mediaDir: string, updater: Updater, voice: Voice): void {
  ipcMain.handle(IPC.speak, (_event, ssml: unknown) => (typeof ssml === 'string' && ssml.length < 4000 ? voice.speak(ssml) : null))
  ipcMain.handle(IPC.getState, () => store.getState())
  ipcMain.handle(IPC.getSystemInfo, (): SystemInfo => ({ totalMemoryGb: Math.round(totalmem() / 1024 ** 3) }))
  ipcMain.handle(IPC.getUpdate, () => updater.info())
  ipcMain.on(IPC.installUpdate, () => updater.installNow())
  ipcMain.on(IPC.command, (_event, cmd: unknown) => {
    if (typeof cmd === 'object' && cmd !== null && typeof (cmd as { type?: unknown }).type === 'string') {
      store.dispatch(cmd as Command)
    }
  })
  ipcMain.handle(IPC.listDisplays, () => displays.listDisplays())
  ipcMain.handle(IPC.getLiveTvs, () => displays.liveTvIds())
  ipcMain.handle(IPC.listWindows, async (): Promise<WindowSource[]> => {
    const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 480, height: 300 }, fetchWindowIcons: true })
    return pickableWindows(
      sources.map((s) => ({ id: s.id, name: s.name, thumbnail: s.thumbnail.toDataURL(), icon: s.appIcon?.isEmpty() === false ? s.appIcon.toDataURL() : null }))
    )
  })
  ipcMain.handle(IPC.captureWindow, async (_event, id: unknown): Promise<string | null> => {
    if (typeof id !== 'string') return null
    // Ask for a large thumbnail: Windows returns the window at up to this size, keeping its proportions.
    const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 2560, height: 1600 } })
    const source = sources.find((s) => s.id === id)
    if (!source || source.thumbnail.isEmpty()) return null
    return savePrint(mediaDir, source.thumbnail.toPNG())
  })
  ipcMain.on(IPC.identify, () => displays.identify())
  ipcMain.on(IPC.focusPanel, () => displays.focusPanel())
  ipcMain.on(IPC.widgetDrag, (_event, phase: unknown) => {
    if (phase === 'start' || phase === 'end') displays.widgetDrag(phase)
  })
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
