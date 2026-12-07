import { prizeAmount, type PrizeConfig, type PrizeSplit } from '@shared/prize'

/** The pot and the prize of each place. */
export function PrizeTable({ split, unit }: { split: PrizeSplit; unit: PrizeConfig['unit'] }) {
  return (
    <div className="prize-table">
      <p className="prize-table__pot" data-testid="prize-pot">
        Pote <strong>{prizeAmount(split.pot, unit)}</strong>
      </p>
      <ol className="prize-table__list" aria-label="Premiação">
        {split.prizes.map((prize, i) => (
          <li key={i} className="prize-table__row">
            <span className="prize-table__place">{i + 1}º</span>
            <strong>{prizeAmount(prize, unit)}</strong>
          </li>
        ))}
      </ol>
    </div>
  )
}
