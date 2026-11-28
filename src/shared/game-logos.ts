/** Logos of the games the store runs, shipped with the app (renderer public/logos/<id>.png). */
export const GAME_LOGOS = [
  { id: 'magic', label: 'Magic: The Gathering' },
  { id: 'pokemon', label: 'Pokémon TCG' },
  { id: 'one-piece', label: 'One Piece Card Game' },
  { id: 'riftbound', label: 'Riftbound' },
  { id: 'yu-gi-oh', label: 'Yu-Gi-Oh!' },
  { id: 'lorcana', label: 'Disney Lorcana' },
  { id: 'flesh-and-blood', label: 'Flesh and Blood' },
  { id: 'star-wars-unlimited', label: 'Star Wars: Unlimited' }
] as const

export type GameLogoId = (typeof GAME_LOGOS)[number]['id']

/** A preset/championship `image` is either a file the user uploaded or `logo:<id>` for a shipped logo. */
export const logoRef = (id: GameLogoId): string => `logo:${id}`

export function isGameLogo(image: string | null | undefined): image is string {
  return !!image && GAME_LOGOS.some((g) => logoRef(g.id) === image)
}

/** Path of a shipped logo, relative to the renderer page. */
export function logoFile(image: string): string {
  return `logos/${image.slice('logo:'.length)}.png`
}
