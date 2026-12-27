import { useId, useState, type ReactNode } from 'react'
import { playersLabel } from '@shared/format'
import { prizeAmount, prizeSplit, type PrizeConfig } from '@shared/prize'

interface Props {
  value: PrizeConfig
  onChange: (prize: PrizeConfig) => void
  /** How many play, or null when not told yet. */
  players: number | null
  /** On a model the players are only an example. */
  example?: boolean
  /** For a tournament being set up: what it costs to enter, asked first, whatever the prize is. */
  fee?: { value: number | null; onChange: (fee: number | null) => void }
}

/** A number typed in a prize field: empty is 0, never negative. */
const typed = (raw: string): number => Math.max(0, Number(raw) || 0)
const shown = (n: number): number | '' => (n === 0 ? '' : n)

/**
 * The prizes as an account read from top to bottom: what the prize is, what the entries bring in,
 * what goes out, the pot that is left, and what each place gets. Every line shows its own result.
 */
export function PrizeFields({ value, onChange, players, example = false, fee }: Props) {
  const set = (patch: Partial<PrizeConfig>) => onChange({ ...value, ...patch })
  const money = value.unit === 'money'
  const split = prizeSplit(players, value)
  const amount = (n: number): string => prizeAmount(n, value.unit)
  // Chosen, a fixed pot may still be empty: until it is typed, the one worked out stands.
  const [fixed, setFixed] = useState(value.fixedPot !== null)
  // A tournament may charge and give no prize: then the fee stays out of the prize settings.
  const [none, setNone] = useState(fee !== undefined && value.entry === 0 && value.fixedPot === null)
  const pickPrize = (kind: PrizeConfig['unit'] | 'none') => {
    setNone(kind === 'none')
    if (kind === 'none') {
      setFixed(false)
      set({ unit: 'money', entry: 0, fixedPot: null })
    } else if (kind === 'boosters') set({ unit: 'boosters', passOn: 0, ...(fee ? { entry: 0 } : {}) })
    else set({ unit: 'money', ...(fee ? { entry: fee.value ?? 0 } : {}) })
  }
  const typeFee = (raw: string) => {
    fee?.onChange(raw === '' ? null : typed(raw))
    if (money && !none) set({ entry: typed(raw) })
  }
  const pickFixed = (on: boolean) => {
    setFixed(on)
    set({ fixedPot: on && !example && split ? split.pot : null })
  }

  return (
    <div className="prize-steps">
      {fee && (
        <div className="prize-account">
          <Line label="Taxa de inscrição (R$)" hint="O que cada jogador paga para entrar" value={fee.value ?? ''} onType={typeFee} result={null} />
        </div>
      )}
      <Choice<PrizeConfig['unit'] | 'none'>
        label="O prêmio é em"
        value={none ? 'none' : value.unit}
        options={[['money', 'Reais'], ['boosters', 'Boosters'], ...(fee ? [['none', 'Sem prêmio'] as ['none', string]] : [])]}
        onPick={pickPrize}
      />
      {!none && <Choice label="O pote é definido" value={fixed ? 'fixed' : 'entries'} options={[['entries', 'Pelas inscrições'], ['fixed', 'Valor fixo']]} onPick={(v) => pickFixed(v === 'fixed')} />}

      {!none && (
        <div className="prize-account">
          {example && players !== null && <p className="prize-account__example">Exemplo com {playersLabel(players)}</p>}
          {fee && money ? (
            // The fee is typed above; here, what it brings in.
            <div className="prize-line">
              <span className="prize-line__text">
                <strong>Inscrições</strong>
                <small>{players === null ? 'Taxa de cada jogador' : `${playersLabel(players)} × ${amount(value.entry)}`}</small>
              </span>
              <span />
              <span className="prize-line__result">{players !== null && <span data-testid="prize-amount">{amount(players * value.entry)}</span>}</span>
            </div>
          ) : (
            <Line
              label={money ? 'Inscrição (R$)' : 'Boosters por jogador'}
              hint={money ? 'O que cada jogador paga' : 'Quantos cada jogador soma ao pote'}
              value={shown(value.entry)}
              onType={(raw) => set({ entry: typed(raw) })}
              result={players !== null && value.entry > 0 ? amount(players * value.entry) : null}
            />
          )}
          {money && (
            <Line
              label="Repasse por jogador (R$)"
              hint="Vai para a editora, se houver"
              value={shown(value.passOn)}
              onType={(raw) => set({ passOn: typed(raw) })}
              result={split && value.passOn > 0 ? `− ${amount(split.passedOn)}` : null}
            />
          )}
          {fixed ? (
            <Line
              label={money ? 'Pote fixo (R$)' : 'Pote fixo (boosters)'}
              hint={value.fixedPot === null ? 'Enquanto vazio, vale o pote calculado' : 'O mesmo, com qualquer número de jogadores'}
              step={1}
              value={value.fixedPot ?? ''}
              onType={(raw) => {
                const pot = Math.floor(typed(raw))
                set({ fixedPot: pot >= 1 ? pot : null })
              }}
              result={null}
            />
          ) : (
            <Line
              label="Parte da loja (%)"
              hint="Fica com a loja, do que sobrou"
              max={100}
              value={shown(value.storePercent)}
              onType={(raw) => set({ storePercent: Math.min(100, typed(raw)) })}
              result={split && value.storePercent > 0 ? `− ${amount(split.store)}` : null}
            />
          )}
          {split ? (
            <>
              <p className="prize-account__pot" data-testid="prize-pot">
                Pote <strong>{amount(split.pot)}</strong>
              </p>
              {fixed && value.entry > 0 && (
                <p className="field-hint prize-account__left">{split.store < 0 ? `A loja completa ${amount(-split.store)}.` : `Ficam ${amount(split.store)} para a loja.`}</p>
              )}
            </>
          ) : (
            <p className="field-hint prize-account__left">{players === null ? 'Os valores aparecem quando houver o número de jogadores.' : money ? `Informe a ${fee ? 'taxa de inscrição' : 'inscrição'} para calcular a premiação.` : 'Informe os boosters por jogador para calcular a premiação.'}</p>
          )}
        </div>
      )}

      {!none && split && (
        <div className="prize-places">
          <h4>Cada colocação ganha</h4>
          <ol className="prize-table__list" aria-label="Premiação">
            {split.prizes.map((prize, i) => (
              <li key={i} className="prize-table__row">
                <span className="prize-table__place">{i + 1}º</span>
                <strong>{amount(prize)}</strong>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

/** A question with two answers side by side. */
function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="prize-choice">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => v !== value && onPick(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

/** One line of the account: what it is, the number typed, and what it comes to. */
function Line({ label, hint, value, onType, result, max, step = 'any' }: { label: string; hint: string; value: number | ''; onType: (raw: string) => void; result: ReactNode; max?: number; step?: number | 'any' }) {
  const id = useId()
  return (
    <div className="prize-line">
      <span className="prize-line__text">
        <label htmlFor={id}>{label}</label>
        <small>{hint}</small>
      </span>
      <input id={id} className="input" type="number" min={0} max={max} step={step} placeholder="0" value={value} onChange={(e) => onType(e.target.value)} />
      <span className="prize-line__result">{result !== null && <span data-testid="prize-amount">{result}</span>}</span>
    </div>
  )
}
