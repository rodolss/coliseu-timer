// The design system's showcase, with the program's own components, in a window of its own:
// `npm run design-system`. With --foto it writes docs/design-system.png instead.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow } from 'electron'

const here = dirname(fileURLToPath(import.meta.url))
const photo = process.argv.includes('--foto')

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: !photo, width: 1100, height: 900, useContentSize: true, backgroundColor: '#050505', title: 'Design system', autoHideMenuBar: true, webPreferences: { offscreen: photo } })
  win.setMenu(null)
  win.on('page-title-updated', (e) => e.preventDefault())
  await win.loadFile(join(here, 'out/index.html'), { query: { scene: 'design-system/vitrine', preview: '1' } })
  if (!photo) return
  await new Promise((done) => setTimeout(done, 1200))
  // The whole page, taller than any window.
  win.webContents.debugger.attach()
  const height = await win.webContents.executeJavaScript('Math.ceil(document.querySelector(".ds").getBoundingClientRect().height)')
  const shot = await win.webContents.debugger.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1100, height, scale: 1 } })
  writeFileSync(join(here, '../../docs/design-system.png'), Buffer.from(shot.data, 'base64'))
  app.quit()
})

app.on('window-all-closed', () => app.quit())
