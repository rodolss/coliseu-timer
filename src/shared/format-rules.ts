import type { GameLogoId } from './game-logos'

/**
 * Round time and end-of-round handling of a tournament format.
 *
 * Official end-of-round procedures are turn-based and untimed (e.g. Magic: 5 additional turns).
 * The app times them: `overtimeMinutes` is an estimate of how long those turns take (about two
 * minutes a turn, or the official extra time where there is one). The TV shows `endMessage` during
 * that time and the results message after it. `null` = no limit: the round is over when time is
 * up and the clock keeps counting until the next round (Yu-Gi-Oh!, casual multiplayer formats).
 */
export interface FormatRule {
  minutes: number
  overtimeMinutes: number | null
  endMessage: string
}

const rule = (minutes: number, overtimeMinutes: number | null, endMessage = ''): FormatRule => ({ minutes, overtimeMinutes, endMessage })

// Magic Tournament Rules: 50-minute rounds; the turn in progress ends, then 5 additional turns.
const MAGIC = rule(50, 10, 'TEMPO! 5 TURNOS EXTRAS')
// Play! Pokémon: 50 min best-of-three / 30 min single game; +3 turns (back from February 2026).
const POKEMON_BO3 = rule(50, 6, 'TEMPO! 3 TURNOS EXTRAS')
const POKEMON_BO1 = rule(30, 6, 'TEMPO! 3 TURNOS EXTRAS')
// One Piece Floor Rules: 35-minute single-game matches + 5 minutes of extra time; 3 additional turns.
const ONE_PIECE = rule(35, 5, 'TEMPO! 3 TURNOS EXTRAS')
// Riftbound Tournament Rules (March 2026 changelog): 60-minute Swiss rounds recommended, then
// 3 additional turns (5 before March 2026).
const RIFTBOUND = rule(60, 6, 'TEMPO! 3 TURNOS EXTRAS')
// Yu-Gi-Oh! Tournament Policy 2.5: 50-minute Swiss rounds; when time ends the match is over.
const YUGIOH = rule(50, null)
// Lorcana Tournament Rules: 50-minute rounds; the turn ends, then 5 additional turns.
const LORCANA = rule(50, 10, 'TEMPO! 5 TURNOS EXTRAS')
// Flesh and Blood TRP: 55 min Classic Constructed / 35 min Blitz and Limited; 1 additional turn.
const FAB_LONG = rule(55, 3, 'TEMPO! 1 TURNO EXTRA')
const FAB_SHORT = rule(35, 3, 'TEMPO! 1 TURNO EXTRA')
// Star Wars: Unlimited Tournament Regulations 1.4: 55 min best-of-three / 25 min single game;
// the current round ends, then one last action phase.
const SWU_MESSAGE = 'TEMPO! TERMINEM O ROUND + 1 FASE DE AÇÃO'
const SWU_BO3 = rule(55, 5, SWU_MESSAGE)
const SWU_BO1 = rule(25, 5, SWU_MESSAGE)

/** Rules per official format (names as in OFFICIAL_FORMATS). */
export const FORMAT_RULES: Record<GameLogoId, Record<string, FormatRule>> = {
  magic: {
    Standard: MAGIC,
    Pioneer: MAGIC,
    Modern: MAGIC,
    Legacy: MAGIC,
    Vintage: MAGIC,
    Pauper: MAGIC,
    // Commander is casual multiplayer with no sanctioned round time; 90 minutes is common in stores.
    Commander: rule(90, null),
    Draft: MAGIC,
    Sealed: MAGIC,
    'Pré-release': MAGIC
  },
  pokemon: { Standard: POKEMON_BO3, Expanded: POKEMON_BO3, 'Pré-release': POKEMON_BO1 },
  'one-piece': { Standard: ONE_PIECE, 'Extra Regulation': ONE_PIECE, Sealed: ONE_PIECE, 'Pré-release': ONE_PIECE },
  riftbound: { Standard: RIFTBOUND, Sealed: RIFTBOUND, Draft: RIFTBOUND, '2v2': RIFTBOUND, 'Pré-release': RIFTBOUND },
  'yu-gi-oh': { Advanced: YUGIOH, Genesys: YUGIOH, Traditional: YUGIOH, 'Speed Duel': YUGIOH, Sealed: YUGIOH, 'Pré-release': YUGIOH },
  lorcana: { Standard: LORCANA, Infinity: LORCANA, Sealed: LORCANA, Draft: LORCANA, 'Pack Rush': LORCANA, 'Pré-release': LORCANA },
  'flesh-and-blood': {
    'Classic Constructed': FAB_LONG,
    'Living Legend': FAB_LONG,
    'Silver Age': FAB_SHORT,
    Blitz: FAB_SHORT,
    Commoner: FAB_SHORT,
    Draft: FAB_SHORT,
    Sealed: FAB_SHORT,
    // Ultimate Pit Fight is a casual multiplayer format with no official round time.
    'Ultimate Pit Fight': rule(60, null),
    'Pré-release': FAB_SHORT
  },
  'star-wars-unlimited': {
    Premier: SWU_BO3,
    Eternal: SWU_BO3,
    // Twin Suns (multiplayer) has its own timing rules; 60 minutes until the official value is known.
    'Twin Suns': rule(60, null),
    Sealed: SWU_BO1,
    Draft: SWU_BO1,
    'Pré-release': SWU_BO1
  }
}

/** A format rule the store typed in, with sane values only (a round of 1 to 600 minutes, at most 120 of extra time). */
export function sanitizeRule(raw: unknown): FormatRule | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const minutes = Number(r.minutes)
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) return null
  const extra = r.overtimeMinutes === null ? null : Number(r.overtimeMinutes)
  if (extra !== null && (!Number.isFinite(extra) || extra < 0 || extra > 120)) return null
  const endMessage = typeof r.endMessage === 'string' ? r.endMessage.trim().slice(0, 80) : ''
  return { minutes: Math.round(minutes), overtimeMinutes: extra === null ? null : Math.round(extra), endMessage }
}

/** The rule of an official format of a game; null for formats you created or unknown games. */
export function ruleFor(game: GameLogoId | null, format: string): FormatRule | null {
  return (game && FORMAT_RULES[game][format]) || null
}

/** The main format each shipped preset follows. */
export const MAIN_FORMAT: Record<GameLogoId, string> = {
  magic: 'Standard',
  pokemon: 'Standard',
  'one-piece': 'Standard',
  riftbound: 'Standard',
  'yu-gi-oh': 'Advanced',
  lorcana: 'Standard',
  'flesh-and-blood': 'Classic Constructed',
  'star-wars-unlimited': 'Premier'
}
