/*
 * Joins the frames from fighters.py in one picture (a column for each frame, a row for each skin).
 *
 *   npx electron scripts/arena/pack.mjs <folder>
 *
 * or the eight of the vulture, when they are what the folder has.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { app, BrowserWindow } from 'electron'

const from = process.argv.at(-1)
const to = new URL('../../src/renderer/src/assets/arena/', import.meta.url)

void app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false })
  await win.loadURL('about:blank')
  const pack = async (files, name) => {
    const urls = files.map((f) => `data:image/png;base64,${readFileSync(`${from}/${f}`).toString('base64')}`)
    const out = await win.webContents.executeJavaScript(`(async () => {
      const pics = await Promise.all(${JSON.stringify(urls)}.map(async (u) => { const i = new Image(); i.src = u; await i.decode(); return i }))
      const c = document.createElement('canvas'); c.width = pics.reduce((w, p) => w + p.width, 0); c.height = pics[0].height
      const g = c.getContext('2d'); let x = 0; for (const p of pics) { g.drawImage(p, x, 0); x += p.width }
      return c.toDataURL('image/webp', 0.9)
    })()`)
    const data = Buffer.from(out.split(',')[1], 'base64')
    writeFileSync(new URL(name, to), data)
    console.log(name, files.length, data.length)
  }
  // The vulture comes from coliseu.py, in a folder of its own.
  const birds = readdirSync(from).filter((f) => /^v\d\.png$/.test(f)).sort()
  if (birds.length > 0) await pack(birds, 'vulture.webp')
  else {
    await pack(readdirSync(from).filter((f) => /^f\d+\.png$/.test(f)).sort(), 'fighters.webp')
    await pack(['items.png'], 'items.webp')
  }
  app.exit(0)
})
