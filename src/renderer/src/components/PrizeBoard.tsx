import type { CSSProperties } from 'react'
import { playersLabel } from '@shared/format'
import type { Championship } from '@shared/model'
import { prizeLabels, prizeSplit } from '@shared/prize'

/**
 * An ended tournament's prizes, for the players: each place and what is given out in all. What came
 * in, was passed on or stays with the store is the organizer's business and never shows here.
 */
export function PrizeBoard({ championship: c }: { championship: Championship }) {
  const split = prizeSplit(c.players, c.prize)
  if (!split || c.players === null) return <div className="prize-board" />
  // Money prizes are store credit.
  const credit = c.prize.unit === 'money' ? ' em crédito' : ''
  const labels = prizeLabels(split, c.prize)
  // Up to a top 8 in one column; a top 16 or more side by side, read downwards.
  const cols = Math.min(4, Math.ceil(labels.places.length / 8))
  const size = { '--cols': cols, '--rows': Math.ceil(labels.places.length / cols) } as CSSProperties
  return (
    <div className="prize-board" data-testid="tv-prize">
      <div className={`prize-board__body${split.packs ? ' prize-board__body--packs' : ''}`}>
        <strong className="prize-board__title">Premiação</strong>
        <span className="prize-board__total">
          {playersLabel(c.players)} · {labels.pot}
          {credit}
        </span>
        <ol className={`prize-board__list${cols > 1 ? ' prize-board__list--many' : ''}`} style={size}>
          {labels.places.map((p, i) => (
            <li key={i}>
              <span>{i + 1}º</span>
              <strong>
                {p}
                {cols === 1 && credit}
              </strong>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
