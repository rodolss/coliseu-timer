// Shows the newest version's notes as the store will see them after the update, in a window of its
// own (the program's panel and data are not touched): `npm run novidades`.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow } from 'electron'

const here = dirname(fileURLToPath(import.meta.url))

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1440, height: 900, backgroundColor: '#050505', title: 'Prévia das novidades', autoHideMenuBar: true })
  win.setMenu(null)
  void win.loadFile(join(here, 'out/index.html'), { query: { scene: 'comum/novidades', preview: '1' } })
  win.on('page-title-updated', (e) => e.preventDefault())
})

app.on('window-all-closed', () => app.quit())
