/*
 * Joins the frames from fighters.py in one picture (a column for each frame, a row for each skin).
 *
 *   npx electron scripts/arena/pack.mjs <folder>
 *
 * the ships and the chariots of racers.py (a column for each heading, the eight one below the other,
 * three steps each), or the eight of the vulture, when they are what the folder has.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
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
  /** Read one by one: 72 pictures as text at once are too much for one call. */
  const grid = async (letter, name, headings = 24, steps = 3) => {
    const js = (code) => win.webContents.executeJavaScript(code)
    for (let i = 0; i < headings * steps; i++) {
      const data = readFileSync(`${from}/${letter}${String(i).padStart(3, '0')}.png`).toString('base64')
      await js(`(async () => {
        const p = new Image(); p.src = 'data:image/png;base64,${data}'; await p.decode()
        const s = p.width, n = p.height / s
        if (${i} === 0) { window.sheet = document.createElement('canvas'); sheet.width = s * ${headings}; sheet.height = s * n * ${steps} }
        for (let k = 0; k < n; k++) sheet.getContext('2d').drawImage(p, 0, k * s, s, s, ${Math.floor(i / steps)} * s, (k * ${steps} + ${i % steps}) * s, s, s)
      })()`)
    }
    // Flat shadows, as in pixel art: half dark or nothing. The renderer's grain would weigh ten times as much.
    await js(`(() => {
      const g = sheet.getContext('2d'), d = g.getImageData(0, 0, sheet.width, sheet.height), p = d.data
      for (let i = 0; i < p.length; i += 4) {
        if (p[i + 3] > 190) p[i + 3] = 255
        else { p[i + 3] = p[i + 3] > 84 ? 128 : 0; p[i] = 24; p[i + 1] = 10; p[i + 2] = 8 }
      }
      g.putImageData(d, 0, 0)
    })()`)
    const data = Buffer.from((await js("sheet.toDataURL('image/webp', 0.86)")).split(',')[1], 'base64')
    writeFileSync(new URL(name, to), data)
    console.log(name, data.length)
  }
  if (existsSync(`${from}/s000.png`)) {
    await grid('s', 'ships.webp')
    await grid('c', 'chariots.webp')
    return app.exit(0)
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
