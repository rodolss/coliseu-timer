// Records the animations of the patch notes (one per change, shown in "Novidades").
//
//   npm run patch-gifs -- <version> [take ...]
//
// Each take (scripts/patch-gifs/takes/<version>.mjs) opens a scene (scripts/patch-gifs/scenes/
// <version>/<scene>.tsx: the program's real components in a made-up situation) in a hidden window,
// moves a drawn mouse over it, clicks and types like the organizer would, and keeps what the window
// painted. The result goes to src/renderer/src/assets/patch-notes/<version>/<take>.gif, which the
// version's notes name in `media`. Nothing here touches the program's data or its windows.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { app, BrowserWindow } from 'electron'
import { bgraToRgba, copyRegion, diffBox, encodeGif } from './gif.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
const [version, ...only] = process.argv.slice(2).filter((a) => !a.startsWith('-'))

// The same pixels on every computer, whatever its screen's scaling.
app.commandLine.appendSwitch('force-device-scale-factor', '1')
// Each take closes its window before the next opens: that must not end the program.
app.on('window-all-closed', () => undefined)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)

async function record(take) {
  const log = (step) => process.env.PATCH_GIFS_DEBUG && console.log(`  ${take.name}: ${step}`)
  log('abrindo')
  const { width: vw, height: vh } = take.viewport
  const out = take.out ?? { width: 800, height: 500 }
  const win = new BrowserWindow({ show: false, width: vw, height: vh, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } })
  const wc = win.webContents
  wc.setFrameRate(take.fps ?? 20)
  const exec = (code) => wc.executeJavaScript(code, true)

  let crop = { x: 0, y: 0, width: vw, height: vh }
  let recording = false
  let prev = null
  const frames = []
  wc.on('paint', (_event, _dirty, image) => {
    if (!recording) return
    const t = performance.now()
    const scale = image.getSize().width / vw
    const rect = {
      x: Math.round(crop.x * scale),
      y: Math.round(crop.y * scale),
      width: Math.round(crop.width * scale),
      height: Math.round(crop.height * scale)
    }
    const shot = image.crop(rect).resize({ width: out.width, height: out.height, quality: 'best' })
    const rgba = bgraToRgba(shot.toBitmap())
    const box = prev ? diffBox(prev, rgba, out.width, out.height) : { x: 0, y: 0, width: out.width, height: out.height }
    if (!box) return
    frames.push({ t, box, pixels: copyRegion(rgba, out.width, box), under: prev ? copyRegion(prev, out.width, box) : null })
    prev = rgba
  })

  // The mouse, where the drawn cursor is.
  let mouse = take.start ?? { x: vw * 0.72, y: vh * 0.9 }
  let pressed = false
  const send = (event) => wc.sendInputEvent(event)
  // The screen position too: the widget measures its drag on the screen.
  const at = () => {
    const x = Math.round(mouse.x)
    const y = Math.round(mouse.y)
    return { x, y, globalX: x, globalY: y }
  }

  /** Where an element is: a CSS selector, or "text:Label" for the button, tab or label that says it. */
  async function rect(selector) {
    const r = await exec(`(() => {
      const sel = ${JSON.stringify(selector)}
      const find = () => {
        if (!sel.startsWith('text:')) return document.querySelector(sel)
        const text = sel.slice(5)
        const all = [...document.querySelectorAll('button, [role=tab], a, label')].filter((e) => e.offsetParent !== null)
        return all.find((e) => e.textContent.trim() === text) ?? all.find((e) => e.textContent.trim().startsWith(text))
      }
      const el = find()
      if (!el) return null
      const b = el.getBoundingClientRect()
      return { x: b.x, y: b.y, width: b.width, height: b.height }
    })()`)
    if (!r) throw new Error(`${take.name}: nada encontrado para ${selector}`)
    return r
  }
  const point = async (target) => {
    if (typeof target !== 'string') return target
    const r = await rect(target)
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  /** The part of the page shown: a rectangle (or element) with a margin, in the GIF's proportions. */
  function framed(r, pad) {
    const aspect = out.width / out.height
    let x = r.x - pad
    let y = r.y - pad
    let w = r.width + pad * 2
    let h = r.height + pad * 2
    if (w / h > aspect) {
      const nh = w / aspect
      y -= (nh - h) / 2
      h = nh
    } else {
      const nw = h * aspect
      x -= (nw - w) / 2
      w = nw
    }
    if (w > vw) [w, h] = [vw, vw / aspect]
    if (h > vh) [w, h] = [vh * aspect, vh]
    return { x: Math.min(Math.max(0, x), vw - w), y: Math.min(Math.max(0, y), vh - h), width: w, height: h }
  }

  const t = {
    sleep,
    exec,
    rect,
    /** The rectangle around these elements. */
    async around(...selectors) {
      const rs = await Promise.all(selectors.map(rect))
      const x = Math.min(...rs.map((r) => r.x))
      const y = Math.min(...rs.map((r) => r.y))
      return { x, y, width: Math.max(...rs.map((r) => r.x + r.width)) - x, height: Math.max(...rs.map((r) => r.y + r.height)) - y }
    },
    async move(target, ms = 650) {
      const to = await point(target)
      const from = { ...mouse }
      const steps = Math.max(1, Math.round(ms / 16))
      for (let i = 1; i <= steps; i++) {
        const p = ease(i / steps)
        mouse = { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p }
        send({ type: 'mouseMove', ...at(), ...(pressed ? { button: 'left', modifiers: ['leftbuttondown'] } : {}) })
        await sleep(16)
      }
    },
    async click(target, ms) {
      if (target) await t.move(target, ms)
      await sleep(150)
      send({ type: 'mouseDown', ...at(), button: 'left', clickCount: 1 })
      await sleep(90)
      send({ type: 'mouseUp', ...at(), button: 'left', clickCount: 1 })
      await sleep(160)
    },
    async drag(from, to, ms = 1400) {
      await t.move(from)
      await sleep(180)
      send({ type: 'mouseDown', ...at(), button: 'left', clickCount: 1 })
      pressed = true
      await sleep(160)
      await t.move(to, ms)
      await sleep(160)
      send({ type: 'mouseUp', ...at(), button: 'left', clickCount: 1 })
      pressed = false
      await sleep(160)
    },
    async type(text, every = 120) {
      for (const ch of text) {
        send({ type: 'keyDown', keyCode: ch })
        send({ type: 'char', keyCode: ch })
        send({ type: 'keyUp', keyCode: ch })
        await sleep(every)
      }
    },
    async key(name) {
      send({ type: 'keyDown', keyCode: name })
      send({ type: 'keyUp', keyCode: name })
      await sleep(120)
    },
    /** Selects what the focused field holds, as a double click would, so typing replaces it. */
    async selectField() {
      await exec('document.activeElement && document.activeElement.select && document.activeElement.select()')
      await sleep(120)
    },
    async act(name, ...args) {
      await exec(`window.scene.act(${JSON.stringify(name)}, ...${JSON.stringify(args)})`)
    },
    /** Points the GIF at an element or rectangle, at once or gliding over `ms`. */
    async camera(target, { ms = 0, pad = 24 } = {}) {
      const goal = framed(typeof target === 'string' ? await rect(target) : target, pad)
      if (!ms) {
        crop = goal
        wc.invalidate()
        return
      }
      // Every step of a glide changes the whole picture: a few of them, or the GIF gets heavy.
      const from = { ...crop }
      const steps = Math.max(1, Math.round(ms / 75))
      for (let i = 1; i <= steps; i++) {
        const p = ease(i / steps)
        crop = Object.fromEntries(Object.keys(goal).map((k) => [k, from[k] + (goal[k] - from[k]) * p]))
        wc.invalidate()
        await sleep(75)
      }
    }
  }

  await win.loadFile(join(here, 'out/index.html'), { query: { scene: `${version}/${take.scene}` } })
  for (let i = 0; !(await exec('window.scene && window.scene.ready === true')); i++) {
    if (i > 100) throw new Error(`${take.name}: a cena não carregou`)
    await sleep(100)
  }
  log('cena pronta')
  wc.focus()
  if (take.setup) await take.setup(t)
  if (take.camera) await t.camera(take.camera, { pad: take.pad ?? 24 })
  // A take without a mouse (a TV) never moves it: the drawn cursor shows only once the mouse moves.
  if (take.cursor !== false) send({ type: 'mouseMove', ...at() })
  await sleep(take.settle ?? 900)
  log('gravando')
  recording = true
  wc.invalidate()
  try {
    await take.play(t)
  } catch (error) {
    // What the scene showed when the take went wrong, to see why.
    writeFileSync(join(here, 'out', `${take.name}.error.png`), (await wc.capturePage()).toPNG())
    win.destroy()
    throw error
  }
  await sleep(250)
  recording = false

  log('codificando')
  const gif = encodeGif(frames, out, { holdMs: take.hold ?? 1800 })
  const file = join(root, 'src/renderer/src/assets/patch-notes', version, `${take.name}.gif`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, gif)
  win.destroy()
  const seconds = ((frames.at(-1)?.t ?? 0) - (frames[0]?.t ?? 0)) / 1000
  console.log(`${take.name}.gif · ${frames.length} quadros · ${seconds.toFixed(1)} s · ${(gif.length / 1024).toFixed(0)} KB`)
}

app.whenReady().then(async () => {
  let code = 0
  try {
    if (!version) throw new Error('Diga a versão: npm run patch-gifs -- 1.10.0 [cenas]')
    const { takes } = await import(pathToFileURL(join(here, 'takes', `${version}.mjs`)).href)
    for (const take of takes) if (only.length === 0 || only.includes(take.name)) await record(take)
  } catch (error) {
    console.error(error)
    code = 1
  }
  app.exit(code)
})
