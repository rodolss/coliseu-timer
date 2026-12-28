import { describe, expect, test } from 'vitest'
import guide from '../../../../docs/design-system.md?raw'

const sheets = import.meta.glob<string>('./*.css', { eager: true, query: '?raw', import: 'default' })
const css = (name: string): string => sheets[`./${name}.css`]!.replace(/\/\*[\s\S]*?\*\//g, '')
const declared = (block: string): Map<string, string> => new Map([...block.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1]!, m[2]!.trim()]))
const root = declared(/:root \{([\s\S]*?)\n\}/.exec(css('theme'))![1]!)

describe('the design system guide', () => {
  test('lists every token of the program, with its value, and no other', () => {
    const listed = new Map([...guide.matchAll(/^\| `(--[\w-]+)` \| `([^`]+)` \|/gm)].map((m) => [m[1]!, m[2]!]))
    expect(root.size).toBeGreaterThan(40)
    expect(Object.fromEntries(listed)).toEqual(Object.fromEntries(root))
  })

  test('the tokens belong to the page: a dialog is drawn outside the panel and must find them', () => {
    const panel = /^\.panel \{([\s\S]*?)\n\}/m.exec(css('organizer'))![1]!
    expect([...declared(panel).keys()]).toEqual([])
  })

  test('the choice slides: one lit piece goes to the picked option, instead of each lighting up on its own', () => {
    const panel = css('panel')
    const rule = (selector: string): string => panel.split('}').filter((r) => r.split('{')[0]!.trim() === selector).join('')
    expect(rule('.segmented::before')).toMatch(/position-anchor: --picked;[\s\S]*transition:/)
    expect(rule(".segmented button:is([aria-checked='true'], [aria-selected='true'])")).toContain('anchor-name: --picked')
    expect(rule(".segmented button:is([aria-checked='true'], [aria-selected='true'])")).not.toContain('background: var(--red)')
  })

  test('the panel takes its letters, corners and colours from the scale', () => {
    const hex = new Map([...root].filter(([, v]) => /^#/.test(v)).map(([k, v]) => [v.toLowerCase(), k]))
    const loose = ['panel', 'organizer', 'calendar', 'format-rules', 'theme', 'widget'].flatMap((name) => {
      const sheet = css(name).replace(/(:root|@property --[\w-]+) \{[\s\S]*?\n\}/g, '')
      const sizes = [...sheet.matchAll(/font-size: ([\d.]+)rem/g)].filter((m) => Number(m[1]) <= 2.1).map((m) => m[0])
      const corners = [...sheet.matchAll(/border-radius: [\d.]+rem/g)].map((m) => m[0])
      const colours = [...sheet.matchAll(/#[\da-f]{6}\b/gi)].filter((m) => hex.has(m[0].toLowerCase())).map((m) => `${m[0]} → ${hex.get(m[0].toLowerCase())}`)
      return [...sizes, ...corners, ...colours].map((x) => `${name}: ${x}`)
    })
    expect(loose).toEqual([])
  })

  test('every component and class it names exists', () => {
    const all = Object.keys(sheets).map((f) => css(f.slice(2, -4))).join('\n')
    const classes = [...guide.matchAll(/`\.([a-z][\w-]*)`/g)].map((m) => m[1]!)
    expect(classes.length).toBeGreaterThan(10)
    expect(classes.filter((c) => !new RegExp(`\\.${c}(?![\\w-])`).test(all))).toEqual([])
  })
})
