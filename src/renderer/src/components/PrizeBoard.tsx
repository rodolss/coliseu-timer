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
  return (
    <div className="prize-board" data-testid="tv-prize">
      <div className={`prize-board__body${split.packs ? ' prize-board__body--packs' : ''}`}>
        <strong className="prize-board__title">Premiação</strong>
        <span className="prize-board__total">
          {playersLabel(c.players)} · {labels.pot}
          {credit}
        </span>
        <ol className="prize-board__list">
          {labels.places.map((p, i) => (
            <li key={i}>
              <span>{i + 1}º</span>
              <strong>
                {p}
                {credit}
              </strong>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
