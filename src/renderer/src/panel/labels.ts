import { gameOf } from '@shared/game-formats'
import { GAME_LOGOS } from '@shared/game-logos'
import type { Championship } from '@shared/model'

/** The game a championship belongs to, as people say it (Magic: The Gathering). */
export function gameName(c: Pick<Championship, 'image' | 'name'>): string {
  const game = gameOf(c)
  return GAME_LOGOS.find((g) => g.id === game)?.label ?? 'Outro jogo'
}

/** How a championship is going, in a word (the add menu, the TV list). */
export function situation(c: Championship): string {
  if (c.ended) return 'Encerrado'
  if (c.timer.status === 'running') return 'Em andamento'
  if (c.timer.status === 'paused') return 'Pausado'
  if (c.timer.status === 'finished') return 'Tempo encerrado'
  return 'Pronto'
}
