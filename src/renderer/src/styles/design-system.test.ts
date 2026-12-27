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

  test('every component and class it names exists', () => {
    const all = Object.keys(sheets).map((f) => css(f.slice(2, -4))).join('\n')
    const classes = [...guide.matchAll(/`\.([a-z][\w-]*)`/g)].map((m) => m[1]!)
    expect(classes.length).toBeGreaterThan(10)
    expect(classes.filter((c) => !new RegExp(`\\.${c}(?![\\w-])`).test(all))).toEqual([])
  })
})
