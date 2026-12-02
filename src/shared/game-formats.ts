import { GAME_LOGOS, isGameLogo, type GameLogoId } from './game-logos'
import { ruleFor, type FormatRule } from './format-rules'
import type { AppState } from './model'

/**
 * Sanctioned tournament formats of each game (researched November 2026; publishers change them,
 * and any missing one can be created in the app), under the names players in the store use:
 * the rotating constructed format is "Standard" (Magic Standard, Pokémon Standard, One Piece
 * Standard, Riftbound Constructed, Lorcana Core Constructed); Booster Draft is "Draft".
 * Flesh and Blood's Classic Constructed and Star Wars: Unlimited's Premier keep the names their
 * players use.
 */
export const OFFICIAL_FORMATS: Record<GameLogoId, string[]> = {
  magic: ['Standard', 'Pioneer', 'Modern', 'Legacy', 'Vintage', 'Pauper', 'Commander', 'Draft', 'Sealed', 'Pré-release'],
  pokemon: ['Standard', 'Expanded', 'Pré-release'],
  'one-piece': ['Standard', 'Extra Regulation', 'Sealed', 'Pré-release'],
  riftbound: ['Standard', 'Sealed', 'Draft', '2v2', 'Pré-release'],
  'yu-gi-oh': ['Advanced', 'Genesys', 'Traditional', 'Speed Duel', 'Sealed', 'Pré-release'],
  lorcana: ['Standard', 'Infinity', 'Sealed', 'Draft', 'Pack Rush', 'Pré-release'],
  'flesh-and-blood': ['Classic Constructed', 'Silver Age', 'Living Legend', 'Blitz', 'Commoner', 'Draft', 'Sealed', 'Ultimate Pit Fight', 'Pré-release'],
  'star-wars-unlimited': ['Premier', 'Eternal', 'Twin Suns', 'Sealed', 'Draft', 'Pré-release']
}

/** Where formats you create are kept for presets that are not one of the shipped games. */
export const OTHER_GAMES = 'outros'

/** Names the shipped presets use for each game (to recognise a preset whose image is your own). */
const GAME_NAMES: Record<GameLogoId, string[]> = {
  magic: ['MAGIC', 'MAGIC: THE GATHERING', 'MTG'],
  pokemon: ['POKEMON', 'POKÉMON', 'POKEMON TCG', 'POKÉMON TCG'],
  'one-piece': ['ONE PIECE', 'ONE PIECE CARD GAME'],
  riftbound: ['RIFTBOUND'],
  'yu-gi-oh': ['YU-GI-OH!', 'YU-GI-OH', 'YUGIOH'],
  lorcana: ['LORCANA', 'DISNEY LORCANA'],
  'flesh-and-blood': ['FLESH AND BLOOD', 'FAB'],
  'star-wars-unlimited': ['STAR WARS: UNLIMITED', 'STAR WARS UNLIMITED', 'SWU']
}

/** Which shipped game a preset (or championship) is: by its logo, else by its name. */
export function gameOf(item: { image: string | null; name: string }): GameLogoId | null {
  if (isGameLogo(item.image)) return item.image.slice('logo:'.length) as GameLogoId
  const name = item.name.trim().toUpperCase()
  return GAME_LOGOS.find((g) => GAME_NAMES[g.id].includes(name))?.id ?? null
}

/** The formats offered for a game: the official ones, then those you created. */
export function formatsFor(state: AppState, game: GameLogoId | null): { official: string[]; custom: string[] } {
  return { official: game ? OFFICIAL_FORMATS[game] : [], custom: state.customFormats[game ?? OTHER_GAMES] ?? [] }
}

/** The key a game's formats are kept under (shipped game, or "outros"). */
export const gameKey = (game: GameLogoId | null): string => game ?? OTHER_GAMES

/**
 * The times a format uses: the store's own (a changed official format, or one it created), else
 * the official ones; null for a created format the store never timed (the model's times apply).
 */
export function effectiveRule(state: Pick<AppState, 'formatRules'>, game: GameLogoId | null, format: string): FormatRule | null {
  return state.formatRules[gameKey(game)]?.[format] ?? ruleFor(game, format)
}

/** Whether `name` is already offered for that game (official or yours), ignoring case. */
export function hasFormat(state: AppState, gameKey: string, name: string): boolean {
  const official = gameKey in OFFICIAL_FORMATS ? OFFICIAL_FORMATS[gameKey as GameLogoId] : []
  const key = name.trim().toLowerCase()
  return [...official, ...(state.customFormats[gameKey] ?? [])].some((f) => f.toLowerCase() === key)
}
