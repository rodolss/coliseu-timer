import { describe, expect, test } from 'vitest'
import { applyCommand } from './commands'
import { formatsFor, gameOf, OFFICIAL_FORMATS } from './game-formats'
import { defaultState, parseState } from './persistence'

let n = 0
const newId = () => `id${++n}`

describe('official formats', () => {
  test('every shipped game has its sanctioned formats', () => {
    expect(OFFICIAL_FORMATS.magic).toEqual(
      expect.arrayContaining(['Standard', 'Pioneer', 'Modern', 'Legacy', 'Vintage', 'Pauper', 'Commander', 'Draft', 'Sealed'])
    )
    expect(OFFICIAL_FORMATS.pokemon).toEqual(expect.arrayContaining(['Standard', 'Expanded']))
    expect(OFFICIAL_FORMATS['one-piece']).toEqual(expect.arrayContaining(['Standard', 'Extra Regulation']))
    expect(OFFICIAL_FORMATS.riftbound).toEqual(expect.arrayContaining(['Standard', 'Sealed', 'Draft']))
    expect(OFFICIAL_FORMATS['yu-gi-oh']).toEqual(expect.arrayContaining(['Advanced', 'Genesys']))
    expect(OFFICIAL_FORMATS.lorcana).toEqual(expect.arrayContaining(['Standard', 'Infinity']))
    expect(OFFICIAL_FORMATS['flesh-and-blood']).toEqual(expect.arrayContaining(['Classic Constructed', 'Silver Age', 'Blitz']))
    expect(OFFICIAL_FORMATS['star-wars-unlimited']).toEqual(expect.arrayContaining(['Premier', 'Eternal', 'Twin Suns']))
  })

  test('the game comes from the logo, or from the preset name when the image is your own', () => {
    expect(gameOf({ image: 'logo:lorcana', name: 'Qualquer' })).toBe('lorcana')
    expect(gameOf({ image: 'minha.png', name: 'MAGIC' })).toBe('magic')
    expect(gameOf({ image: null, name: 'Star Wars: Unlimited' })).toBe('star-wars-unlimited')
    expect(gameOf({ image: null, name: 'Digimon' })).toBeNull()
  })
})

describe('formats you create', () => {
  test('a new format is added to that game, after the official ones', () => {
    let s = defaultState(newId)
    s = applyCommand(s, { type: 'format/add', game: 'magic', name: '  Canadian Highlander ' }, 0, newId)
    expect(s.customFormats.magic).toEqual(['Canadian Highlander'])
    expect(formatsFor(s, 'magic')).toEqual({ official: OFFICIAL_FORMATS.magic, custom: ['Canadian Highlander'] })
  })

  test('empty names and names already in the list are ignored', () => {
    const s = defaultState(newId)
    expect(applyCommand(s, { type: 'format/add', game: 'magic', name: '   ' }, 0, newId)).toBe(s)
    expect(applyCommand(s, { type: 'format/add', game: 'magic', name: 'commander' }, 0, newId)).toBe(s)
    expect(applyCommand(s, { type: 'format/add', game: 'magic', name: 'standard' }, 0, newId)).toBe(s)
  })

  test('a format you created can be removed', () => {
    let s = applyCommand(defaultState(newId), { type: 'format/add', game: 'pokemon', name: 'GLC' }, 0, newId)
    s = applyCommand(s, { type: 'format/remove', game: 'pokemon', name: 'GLC' }, 0, newId)
    expect(s.customFormats.pokemon ?? []).toEqual([])
  })

  test('games without a shipped list keep their own formats too', () => {
    const s = applyCommand(defaultState(newId), { type: 'format/add', game: 'outros', name: 'Liga da casa' }, 0, newId)
    expect(formatsFor(s, null)).toEqual({ official: [], custom: ['Liga da casa'] })
  })

  test('your formats are kept when the program restarts', () => {
    const s = applyCommand(defaultState(newId), { type: 'format/add', game: 'magic', name: 'Cube' }, 0, newId)
    expect(parseState(JSON.parse(JSON.stringify(s)), 0, newId).customFormats).toEqual({ magic: ['Cube'] })
  })
})

test('formats use the names players use: rotating constructed is "Standard"', () => {
  for (const game of ['magic', 'pokemon', 'one-piece', 'riftbound', 'lorcana'] as const) {
    expect(OFFICIAL_FORMATS[game][0]).toBe('Standard')
  }
  const all = Object.values(OFFICIAL_FORMATS).flat()
  for (const name of ['Standart', 'Core Constructed', 'Constructed', 'Infinity Constructed', 'Booster Draft', 'Limited (Pré-release)']) {
    expect(all).not.toContain(name)
  }
})

test('every game offers its sealed pre-release', () => {
  for (const formats of Object.values(OFFICIAL_FORMATS)) expect(formats).toContain('Pré-release')
})
