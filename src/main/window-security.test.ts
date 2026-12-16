import { expect, test, vi } from 'vitest'
import { isPermissionAllowed, lockNavigation, windowPreferences } from './window-security'

function fakeContents() {
  const listeners: Record<string, (event: { preventDefault(): void }, url: string) => void> = {}
  let openHandler: (() => { action: string }) | null = null
  return {
    on: vi.fn((event: string, listener: (event: { preventDefault(): void }, url: string) => void) => {
      listeners[event] = listener
    }),
    setWindowOpenHandler: vi.fn((handler: () => { action: 'deny' }) => {
      openHandler = handler
    }),
    fire: (event: string, url: string) => {
      const preventDefault = vi.fn()
      listeners[event]?.({ preventDefault }, url)
      return preventDefault
    },
    open: () => openHandler?.()
  }
}

test('dropping a file or following a link never navigates a window away', () => {
  const wc = fakeContents()
  lockNavigation(wc)
  expect(wc.fire('will-navigate', 'file:///C:/Users/loja/Downloads/pareamentos.pdf')).toHaveBeenCalled()
  expect(wc.fire('will-navigate', 'https://example.com')).toHaveBeenCalled()
})

test('a window opened by the host still loads its own page, and nothing else', () => {
  const page = 'file:///C:/app/out/renderer/index.html?view=tv&id=t1'
  const wc = fakeContents()
  lockNavigation(wc, page)
  expect(wc.fire('will-navigate', page)).not.toHaveBeenCalled()
  expect(wc.fire('will-navigate', 'file:///C:/app/out/renderer/index.html?view=panel')).toHaveBeenCalled()
  expect(wc.fire('will-navigate', 'https://example.com')).toHaveBeenCalled()
})

test('its own page is allowed however Windows writes the drive letter', () => {
  const wc = fakeContents()
  lockNavigation(wc, 'file:///c:/app/out/renderer/index.html?view=tv&id=t1')
  expect(wc.fire('will-navigate', 'file:///C:/app/out/renderer/index.html?view=tv&id=t1')).not.toHaveBeenCalled()
  expect(wc.fire('will-navigate', 'file:///C:/app/out/renderer/index.html?view=tv&id=t2')).toHaveBeenCalled()
})

test('pages can never open new windows', () => {
  const wc = fakeContents()
  lockNavigation(wc)
  expect(wc.open()).toEqual({ action: 'deny' })
})

test('only audio-output and fullscreen permissions are granted', () => {
  expect(isPermissionAllowed('media')).toBe(true)
  expect(isPermissionAllowed('speaker-selection')).toBe(true)
  expect(isPermissionAllowed('fullscreen')).toBe(true)
  for (const p of ['geolocation', 'notifications', 'openExternal', 'clipboard-read', 'hid', 'serial', 'usb']) {
    expect(isPermissionAllowed(p)).toBe(false)
  }
})

test('only a TV window may capture a window of the computer (to show it live)', () => {
  const tv = 'file:///C:/app/out/renderer/index.html?view=tv&id=abc'
  expect(isPermissionAllowed('display-capture', tv)).toBe(true)
  expect(isPermissionAllowed('display-capture', 'file:///C:/app/out/renderer/index.html?view=panel')).toBe(false)
  expect(isPermissionAllowed('display-capture')).toBe(false)
})

test('every window is sandboxed and keeps its timers running at full speed in the background', () => {
  expect(windowPreferences('C:/app/preload.js')).toEqual({
    preload: 'C:/app/preload.js',
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    autoplayPolicy: 'no-user-gesture-required',
    backgroundThrottling: false
  })
})
