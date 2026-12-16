import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const css = readFileSync(join(process.cwd(), 'src/renderer/src/styles/lite.css'), 'utf8')
const selectors = css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('}')
  .map((block) => block.split('{')[0]!.trim())
  .filter(Boolean)
  .flatMap((group) => group.split(',').map((s) => s.trim()))

test('Modo leve never touches what players must see', () => {
  for (const vital of ['.tv-orbit', 'ticker__track', 'tv-slot--alert', 'timer-face', 'widget__row', 'board__rows']) {
    expect(css).not.toContain(vital)
  }
})

test('every rule is scoped to html.lite', () => {
  expect(selectors.length).toBeGreaterThan(0)
  for (const s of selectors) expect(s.startsWith('html.lite ')).toBe(true)
})

test('the sparks are hidden and the decorative loops stop', () => {
  expect(css).toMatch(/html\.lite \.fs-sparks\s*\{[^}]*display:\s*none/)
  expect(css).toMatch(/html\.lite \.fs__logo\s*\{[^}]*animation-name:\s*hero-pop,\s*none/)
})

test('every element the slow sheen wanders over stops it in Modo leve', () => {
  const premium = readFileSync(join(process.cwd(), 'src/renderer/src/styles/tv-premium.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const sheened = premium
    .split('}')
    .filter((block) => /animation:\s*premium-sheen/.test(block))
    .flatMap((block) => block.split('{')[0]!.split(',').map((s) => s.trim()))
  expect(sheened.length).toBeGreaterThan(0)
  for (const s of sheened) expect(selectors).toContain(`html.lite ${s}`)
})
