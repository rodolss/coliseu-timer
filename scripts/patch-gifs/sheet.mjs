// A contact sheet of recorded animations, to check them without playing them: frames taken evenly
// over each GIF, side by side, saved to scripts/patch-gifs/out/<name>.sheet.png.
//
//   electron scripts/patch-gifs/sheet.mjs <version> [name ...]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, nativeImage } from 'electron'
import omggif from 'omggif'

const here = dirname(fileURLToPath(import.meta.url))
const [version, ...only] = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const dir = join(here, '../../src/renderer/src/assets/patch-notes', version ?? '')
const SHOTS = 8
const COLS = 2

function sheet(file) {
  const gif = new omggif.GifReader(readFileSync(file))
  const { width, height } = gif
  const total = Array.from({ length: gif.numFrames() }, (_, i) => gif.frameInfo(i).delay * 10).reduce((a, b) => a + b, 0)
  const canvas = new Uint8Array(width * height * 4)
  const scale = 0.5
  const tw = Math.round(width * scale)
  const th = Math.round(height * scale)
  const rows = Math.ceil(SHOTS / COLS)
  const out = Buffer.alloc(tw * COLS * th * rows * 4)
  let frame = 0
  let clock = 0
  for (let s = 0; s < SHOTS; s++) {
    const at = (total * (s + 0.5)) / SHOTS
    while (frame < gif.numFrames() && clock <= at) {
      gif.decodeAndBlitFrameRGBA(frame, canvas)
      clock += gif.frameInfo(frame).delay * 10
      frame++
    }
    const bgra = Buffer.alloc(canvas.length)
    for (let i = 0; i < canvas.length; i += 4) [bgra[i], bgra[i + 1], bgra[i + 2], bgra[i + 3]] = [canvas[i + 2], canvas[i + 1], canvas[i], 255]
    const small = nativeImage.createFromBitmap(bgra, { width, height }).resize({ width: tw, height: th, quality: 'best' }).toBitmap()
    const ox = (s % COLS) * tw
    const oy = Math.floor(s / COLS) * th
    for (let y = 0; y < th; y++) small.copy(out, ((oy + y) * tw * COLS + ox) * 4, y * tw * 4, (y + 1) * tw * 4)
  }
  return nativeImage.createFromBitmap(out, { width: tw * COLS, height: th * rows }).toPNG()
}

app.whenReady().then(() => {
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.gif'))) {
    if (only.length && !only.includes(name.replace(/\.gif$/, ''))) continue
    writeFileSync(join(here, 'out', name.replace(/\.gif$/, '.sheet.png')), sheet(join(dir, name)))
    console.log(`${name}: folha pronta`)
  }
  app.exit(0)
})
