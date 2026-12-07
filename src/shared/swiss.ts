/**
 * Swiss rounds for a tournament of this many players: enough rounds to leave a single player
 * undefeated (log2 of the players, rounded up), as stores usually run them. Official tables of
 * big events differ a little (Magic's Premier table plays 5 rounds with 9–16 players); the
 * organizer can always change the number suggested.
 */
export function swissRounds(players: number): number {
  return Math.max(1, Math.ceil(Math.log2(Math.max(1, players))))
}

/** A number of players as saved or typed: a whole number from 1, or null (not told). */
export function validPlayers(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const players = Math.floor(value)
  return players >= 1 && players <= 9999 ? players : null
}
