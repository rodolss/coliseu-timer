import { describe, expect, test } from 'vitest'
import { GAME_LOGOS, isGameLogo, logoFile } from './game-logos'
import { defaultState, parseState } from './persistence'

let n = 0
const newId = () => `id${++n}`

describe('game logos', () => {
  test('the eight games ship with a logo', () => {
    expect(GAME_LOGOS.map((g) => g.label)).toEqual([
      'Magic: The Gathering',
      'Pokémon TCG',
      'One Piece Card Game',
      'Riftbound',
      'Yu-Gi-Oh!',
      'Disney Lorcana',
      'Flesh and Blood',
      'Star Wars: Unlimited'
    ])
    expect(isGameLogo('logo:magic')).toBe(true)
    expect(isGameLogo('3f2b.png')).toBe(false)
    expect(logoFile('logo:lorcana')).toBe('logos/lorcana.png')
  })

  test('a new install has a preset with its logo for each game', () => {
    const s = defaultState(newId)
    expect(s.presets.map((p) => [p.name, p.image])).toEqual([
      ['MAGIC', 'logo:magic'],
      ['POKEMON', 'logo:pokemon'],
      ['ONE PIECE', 'logo:one-piece'],
      ['RIFTBOUND', 'logo:riftbound'],
      ['YU-GI-OH!', 'logo:yu-gi-oh'],
      ['LORCANA', 'logo:lorcana'],
      ['FLESH AND BLOOD', 'logo:flesh-and-blood'],
      ['STAR WARS: UNLIMITED', 'logo:star-wars-unlimited']
    ])
    expect(s.settings.gameLogosAdded).toBe(true)
  })
})

describe('adding the logos to data saved before they existed', () => {
  function older() {
    const s = JSON.parse(JSON.stringify(defaultState(newId)))
    s.presets = s.presets.slice(0, 3).map((p: { image: string | null }) => ({ ...p, image: null }))
    s.presets[2].image = 'minha-imagem.png'
    s.championships = [
      {
        ...s.presets[0],
        id: 'c1',
        presetId: s.presets[0].id,
        round: 1,
        pausedByPauseAll: false,
        timer: { configuredDurationMs: 1, remainingMs: 1, endAt: null, status: 'ready', acknowledged: false, overtimeEnabled: true, overtimeDurationMs: 300000 }
      }
    ]
    delete s.settings.gameLogosAdded
    return s
  }

  test('existing presets get their logo, the missing games are added, custom images are kept', () => {
    const s = parseState(older(), 0, newId)
    expect(s.presets.map((p) => [p.name, p.image])).toEqual([
      ['MAGIC', 'logo:magic'],
      ['POKEMON', 'logo:pokemon'],
      ['ONE PIECE', 'minha-imagem.png'],
      ['RIFTBOUND', 'logo:riftbound'],
      ['YU-GI-OH!', 'logo:yu-gi-oh'],
      ['LORCANA', 'logo:lorcana'],
      ['FLESH AND BLOOD', 'logo:flesh-and-blood'],
      ['STAR WARS: UNLIMITED', 'logo:star-wars-unlimited']
    ])
    expect(s.championships[0]!.image).toBe('logo:magic')
    expect(s.settings.gameLogosAdded).toBe(true)
  })

  test('it happens only once: a game the user deleted later does not come back', () => {
    const once = parseState(older(), 0, newId)
    const withoutLorcana = { ...once, presets: once.presets.filter((p) => p.name !== 'LORCANA') }
    const again = parseState(JSON.parse(JSON.stringify(withoutLorcana)), 0, newId)
    expect(again.presets.map((p) => p.name)).not.toContain('LORCANA')
  })
})
