// Turns the frames a scene painted into a small GIF: each frame keeps only the rectangle that
// changed, and inside it the pixels that did not change are see-through, so a mouse moving over a
// still screen costs almost nothing. Colours are picked per frame from the frame itself.
import omggif from 'omggif'

/** The rectangle where two frames (RGBA, same size) differ, or null when they are the same. */
export function diffBox(before, after, width, height) {
  const a = new Uint32Array(before.buffer, before.byteOffset, width * height)
  const b = new Uint32Array(after.buffer, after.byteOffset, width * height)
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    const row = y * width
    let x = 0
    while (x < width && a[row + x] === b[row + x]) x++
    if (x === width) continue
    let right = width - 1
    while (a[row + right] === b[row + right]) right--
    if (x < minX) minX = x
    if (right > maxX) maxX = right
    if (y < minY) minY = y
    maxY = y
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/** A copy of a rectangle of an RGBA frame. */
export function copyRegion(rgba, width, box) {
  const out = new Uint8Array(box.width * box.height * 4)
  for (let y = 0; y < box.height; y++) {
    const from = ((box.y + y) * width + box.x) * 4
    out.set(rgba.subarray(from, from + box.width * 4), y * box.width * 4)
  }
  return out
}

/** Windows hands pictures over as BGRA: the same pixels as RGBA, fully opaque. */
export function bgraToRgba(bgra) {
  const out = new Uint8Array(bgra.length)
  for (let i = 0; i < bgra.length; i += 4) {
    out[i] = bgra[i + 2]
    out[i + 1] = bgra[i + 1]
    out[i + 2] = bgra[i]
    out[i + 3] = 255
  }
  return out
}

const rgb = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255]

/**
 * At most `max` colours for these pixels. Few colours: all of them, exact. Many: the most used ones
 * exact (the flat surfaces of a screen: nearly-black greys that must not merge), and the rest (text
 * edges, gradients) shared by median cut.
 */
function pickColours(counts, max) {
  const colours = [...counts.keys()]
  if (colours.length <= max) return colours.map(rgb)
  colours.sort((x, y) => counts.get(y) - counts.get(x))
  const exact = Math.floor(max / 3)
  const palette = colours.slice(0, exact).map(rgb)
  const rest = colours.slice(exact).map((c) => [...rgb(c), counts.get(c)])
  return palette.concat(medianCut(rest, max - exact))
}

function medianCut(items, boxes) {
  let queue = [items]
  while (queue.length < boxes) {
    let pick = -1
    let widest = 0
    let channel = 0
    queue.forEach((box, i) => {
      if (box.length < 2) return
      for (let ch = 0; ch < 3; ch++) {
        let lo = 255
        let hi = 0
        for (const it of box) {
          if (it[ch] < lo) lo = it[ch]
          if (it[ch] > hi) hi = it[ch]
        }
        if (hi - lo > widest) {
          widest = hi - lo
          pick = i
          channel = ch
        }
      }
    })
    if (pick < 0) break
    const box = queue[pick].sort((p, q) => p[channel] - q[channel])
    const total = box.reduce((s, it) => s + it[3], 0)
    let acc = 0
    let cut = 1
    for (; cut < box.length - 1; cut++) {
      acc += box[cut - 1][3]
      if (acc >= total / 2) break
    }
    queue = [...queue.slice(0, pick), box.slice(0, cut), box.slice(cut), ...queue.slice(pick + 1)]
  }
  return queue.map((box) => {
    const w = box.reduce((s, it) => s + it[3], 0)
    return [0, 1, 2].map((ch) => Math.round(box.reduce((s, it) => s + it[ch] * it[3], 0) / w))
  })
}

function nearest(palette, c) {
  const [r, g, b] = rgb(c)
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i]
    const d = (p[0] - r) ** 2 * 2 + (p[1] - g) ** 2 * 4 + (p[2] - b) ** 2 * 3
    if (d < bestD) {
      bestD = d
      best = i
      if (d === 0) break
    }
  }
  return best
}

/** A frame as palette indexes; with `under` (what was there before), unchanged pixels see-through. */
function indexFrame(pixels, under) {
  const px = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length / 4)
  const below = under ? new Uint32Array(under.buffer, under.byteOffset, under.length / 4) : null
  const counts = new Map()
  for (let i = 0; i < px.length; i++) {
    if (below && px[i] === below[i]) continue
    counts.set(px[i], (counts.get(px[i]) ?? 0) + 1)
  }
  const palette = pickColours(counts, below ? 255 : 256)
  const cache = new Map()
  const index = new Uint8Array(px.length)
  for (let i = 0; i < px.length; i++) {
    if (below && px[i] === below[i]) {
      index[i] = 255
      continue
    }
    let k = cache.get(px[i])
    if (k === undefined) {
      k = nearest(palette, px[i])
      cache.set(px[i], k)
    }
    index[i] = k
  }
  const packed = new Array(256).fill(0)
  palette.forEach(([r, g, b], i) => (packed[i] = (r << 16) | (g << 8) | b))
  return { index, palette: packed, transparent: below ? 255 : undefined }
}

/**
 * The GIF of these frames ({ t: ms, box, pixels, under }), each shown until the next one; the last
 * held for `holdMs` before it starts over.
 */
export function encodeGif(frames, { width, height }, { holdMs = 1600 } = {}) {
  const room = 4096 + frames.reduce((s, f) => s + f.box.width * f.box.height * 2 + 2048, 0)
  const buf = new Uint8Array(room)
  const gif = new omggif.GifWriter(buf, width, height, { loop: 0 })
  frames.forEach((f, i) => {
    const next = frames[i + 1]
    const delay = Math.max(2, Math.round(((next ? next.t : f.t + holdMs) - f.t) / 10))
    const { index, palette, transparent } = indexFrame(f.pixels, f.under)
    gif.addFrame(f.box.x, f.box.y, f.box.width, f.box.height, index, { palette, delay, disposal: 1, ...(transparent === undefined ? {} : { transparent }) })
  })
  return Buffer.from(buf.subarray(0, gif.end()))
}
