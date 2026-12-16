import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const read = (name: string) => readFileSync(join(process.cwd(), 'src/renderer/src/styles', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** Every rule of a stylesheet, as [selector, body] (nested blocks, like keyframes, come out as their inner rules). */
const rules = (css: string) =>
  css
    .split('}')
    .map((block) => block.split('{'))
    .filter((parts) => parts.length >= 2)
    .map((parts) => [parts[parts.length - 2]!.trim(), parts[parts.length - 1]!] as const)

test('every timer colours each phase', () => {
  const theme = read('theme.css')
  for (const phase of ['ok', 'warn', 'over']) expect(theme).toContain(`.timer-face[data-phase='${phase}']`)
  for (const file of ['tv.css', 'organizer.css', 'widget.css']) expect(read(file)).toContain("[data-phase='warn']")
})

test('the timers no longer use the overtime orange', () => {
  const timer = /\.timer-face|\.tv-chip|\.widget__row|\.tv-slot__strip-time|^\.tv-slot\[data-state='overtime'\]$|\.champ\[data-state='overtime'\]/
  const orange = /var\(--ot|#fb923c|rgba\(251, 146, 60/
  for (const file of ['theme.css', 'tv.css', 'organizer.css', 'widget.css']) {
    const offending = rules(read(file)).filter(([selector, body]) => timer.test(selector) && orange.test(body))
    expect(offending.map(([selector]) => `${file}: ${selector}`)).toEqual([])
  }
})

test('a paused timer is dimmed by data-paused, whatever its phase (the state says overtime when paused below zero)', () => {
  const dims = (file: string, selector: string) =>
    rules(read(file)).some(([s, body]) => s.split(',').map((x) => x.trim()).includes(selector) && /opacity:\s*0\.\d+/.test(body))
  expect(dims('theme.css', '.timer-face[data-paused] .timer-face__time')).toBe(true)
  expect(dims('organizer.css', '.tv-chip[data-paused] .tv-chip__time')).toBe(true)
  expect(dims('widget.css', '.widget__row[data-paused] .widget__time')).toBe(true)
})
