import { prizeAmount, prizeSplit, type PrizeConfig } from '@shared/prize'

interface Props {
  value: PrizeConfig
  onChange: (prize: PrizeConfig) => void
  /** Players to show an example with (a model has none of its own). */
  examplePlayers?: number
}

/** A number typed in a prize field: empty is 0, never negative. */
const typed = (raw: string): number => Math.max(0, Number(raw) || 0)
const shown = (n: number): number | '' => (n === 0 ? '' : n)

/** Entry, pass-on, store share and fixed pot: how the prizes are worked out. */
export function PrizeFields({ value, onChange, examplePlayers }: Props) {
  const set = (patch: Partial<PrizeConfig>) => onChange({ ...value, ...patch })
  const money = value.unit === 'money'
  const example = examplePlayers ? prizeSplit(examplePlayers, value) : null

  return (
    <div className="prize-fields">
      <label className="field">
        Prêmio em
        <select className="select" value={value.unit} onChange={(e) => set(e.target.value === 'boosters' ? { unit: 'boosters', passOn: 0 } : { unit: 'money' })}>
          <option value="money">Reais (R$)</option>
          <option value="boosters">Boosters</option>
        </select>
      </label>
      <label className="field">
        {money ? 'Inscrição (R$)' : 'Boosters por jogador'}
        <input className="input" type="number" min={0} step="any" placeholder="0" value={shown(value.entry)} onChange={(e) => set({ entry: typed(e.target.value) })} />
      </label>
      {money && (
        <label className="field">
          Repasse por jogador (R$)
          <input className="input" type="number" min={0} step="any" placeholder="0" value={shown(value.passOn)} onChange={(e) => set({ passOn: typed(e.target.value) })} />
        </label>
      )}
      <label className="field">
        Loja (%)
        <input
          className="input"
          type="number"
          min={0}
          max={100}
          step="any"
          placeholder="0"
          value={shown(value.storePercent)}
          onChange={(e) => set({ storePercent: Math.min(100, typed(e.target.value)) })}
        />
      </label>
      <label className="field">
        {money ? 'Pote fixo (R$)' : 'Pote fixo (boosters)'}
        <input
          className="input"
          type="number"
          min={0}
          step={1}
          placeholder="calculado"
          value={value.fixedPot ?? ''}
          onChange={(e) => {
            const pot = Math.floor(typed(e.target.value))
            set({ fixedPot: pot >= 1 ? pot : null })
          }}
        />
      </label>
      {examplePlayers !== undefined && (
        <p className="field-hint prize-fields__example" data-testid="prize-example">
          {example
            ? `Com ${examplePlayers} jogadores: pote ${prizeAmount(example.pot, value.unit)} · ${example.prizes.join(' / ')}`
            : 'Sem inscrição, a premiação não é calculada.'}
        </p>
      )}
    </div>
  )
}
