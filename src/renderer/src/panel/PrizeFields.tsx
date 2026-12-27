import { useId, useState, type ReactNode } from 'react'
import { playersLabel } from '@shared/format'
import { HelpTip, type HelpItem } from '../components/HelpTip'
import { ChevronIcon } from '../components/icons'
import { inReais, paidPlaces, placesGuide, MAX_PACK_KINDS, prizeAmount, prizeLabels, prizeSplit, type PackConfig, type PrizeConfig, type PrizeSplit } from '@shared/prize'

/** What a tournament gives: reais, boosters or nothing. */
export type PrizeKind = PrizeConfig['unit'] | 'none'

/** What the "?" of each line says. */
const HELP = {
  prize: [
    ['Reais', 'Cada premiado recebe um valor em reais (crédito na loja), tirado do pote.'],
    ['Boosters', 'Cada premiado recebe boosters. Você escolhe como eles são contados na linha seguinte.']
  ],
  none: [['Sem prêmio', 'Só cobra a inscrição. Não há pote nem colocações premiadas.']],
  count: [
    ['Pelo valor', 'O que sobra para o pote compra os boosters, pelo preço de cada um. Mais inscrições, mais boosters.'],
    ['Por jogador', 'Você diz quantos boosters cada inscrito soma ao pote, sem olhar o dinheiro. Exemplo: 0,5 por jogador, com 16 jogadores, dá 8 boosters.']
  ],
  pot: [
    ['Pelas inscrições', 'O pote cresce a cada inscrito. Exemplo: 16 jogadores a R$ 20 dão R$ 320, menos o repasse e a parte da loja.'],
    ['Valor fixo', 'Você anuncia um pote que não muda com o número de jogadores. Se faltar dinheiro, a loja completa; se sobrar, fica com ela.']
  ],
  kinds: [
    ['Nome', 'Como o booster aparece na premiação e na TV.'],
    ['Preço', 'Quanto ele vale na conta. Quanto mais caro, menos saem.'],
    ['Mais de um tipo', 'Com nome e preço preenchidos, o + abre outra linha; o × remove a linha. O dinheiro é dividido por igual entre os tipos, então o mais barato sai em maior quantidade. Exemplo: pote de R$ 320 com boosters de R$ 20 e R$ 12 dá 8 e 13. O 1º leva ao menos um do mais barato e completa com os mais caros.']
  ],
  round: [
    ['Para baixo', 'Dá só os boosters que o pote paga. O dinheiro que sobra fica com a loja.'],
    ['Para cima', 'Completa um booster só, do jeito que exigir menos dinheiro da loja.']
  ]
} satisfies Record<string, HelpItem[]>

/** Boosters by value, still without a name or a price. */
export const newPacks = (): PackConfig => ({ kinds: [{ name: '', price: 0 }], round: 'down' })

interface Props {
  value: PrizeConfig
  onChange: (prize: PrizeConfig) => void
  /** How many play, or null when not told yet. */
  players: number | null
  /** On a model the players are only an example. */
  example?: boolean
  /** For a tournament being set up: its fee is asked apart, it may give no prize, and only the settings show. */
  setup?: { fee: number | null; kind: PrizeKind; onKind: (kind: PrizeKind) => void }
}

/** A number typed in a prize field: empty is 0, never negative. */
const typed = (raw: string): number => Math.max(0, Number(raw) || 0)
const shown = (n: number): number | '' => (n === 0 ? '' : n)

/**
 * The prizes read from top to bottom: first the money, told once (what the entries bring in, what goes
 * out, what is left for the pot), then what the prize is, how many places it pays and what each gets.
 */
export function PrizeFields({ value, onChange, players, example = false, setup }: Props) {
  const set = (patch: Partial<PrizeConfig>) => onChange({ ...value, ...patch })
  // Money, or boosters bought with it: the account is in reais.
  const money = inReais(value)
  const packs = value.packs
  const split = prizeSplit(players, value)
  const amount = (n: number): string => prizeAmount(n, money ? 'money' : 'boosters')
  // Chosen, a fixed pot may still be empty: until it is typed, the one worked out stands.
  const [fixed, setFixed] = useState(value.fixedPot !== null)
  const none = setup?.kind === 'none'
  const pickPrize = (kind: PrizeKind) => {
    if (kind === 'none') setFixed(false)
    if (setup) setup.onKind(kind)
    else if (kind === 'boosters') set({ unit: 'boosters', packs: newPacks() })
    else set({ unit: 'money', packs: undefined, ...(money ? {} : { entry: 0 }) })
  }
  // Per player, the numbers are boosters: the account in reais waits aside.
  const [aside, setAside] = useState({ entry: 0, passOn: 0, storePercent: 0 })
  const pickCount = (by: 'value' | 'player') => {
    setFixed(false)
    setAside({ entry: value.entry, passOn: value.passOn, storePercent: value.storePercent })
    set({ ...aside, packs: by === 'value' ? newPacks() : undefined, fixedPot: null })
  }
  // What each entry leaves for the pot, after the pass-on and the store.
  const fee = setup ? (setup.fee ?? 0) : value.entry
  const net = Math.max(0, fee - value.passOn)
  const store = (net * value.storePercent) / 100
  const out = (each: number): string | null => (players !== null && each > 0 ? `− ${amount(players * each)}` : null)
  const pickFixed = (on: boolean) => {
    setFixed(on)
    set({ fixedPot: on && !example && split ? Math.max(1, Math.floor(split.packs?.budget ?? split.pot)) : null })
  }

  const storeLine = !fixed && (
    <Line
      label="Parte da loja (%)"
      hint="Fica com a loja, do que sobrou"
      max={100}
      value={shown(value.storePercent)}
      onType={(raw) => set({ storePercent: Math.min(100, typed(raw)) })}
      result={out(store)}
    />
  )

  // What the closed tray says: what comes off, in a few words.
  const comesOff = [value.passOn > 0 && `${amount(value.passOn)} por jogador`, !fixed && value.storePercent > 0 && `${String(value.storePercent).replace('.', ',')}% para a loja`].filter(Boolean).join(' · ')

  return (
    <div className="prize-steps">
      {money && (
        <div className="prize-account prize-steps__money">
          {example && players !== null && <p className="prize-account__example">Exemplo com {playersLabel(players)}</p>}
          {!setup && (
            <Line
              label="Inscrição (R$)"
              hint="O que cada jogador paga"
              value={shown(value.entry)}
              onType={(raw) => set({ entry: typed(raw) })}
              result={players !== null && value.entry > 0 ? amount(players * value.entry) : null}
            />
          )}
          <details className="prize-tray" data-testid="prize-tray">
            <summary className="prize-line">
              <span className="prize-line__text">
                {fixed ? 'Repasse' : 'Repasse e parte da loja'}
                <small>{comesOff || 'Nada é descontado'}</small>
              </span>
              <span className="prize-line__result">{out(value.passOn + (fixed ? 0 : store))}</span>
              <ChevronIcon />
            </summary>
            <Line label="Repasse por jogador (R$)" hint="Vai para a editora, se houver" value={shown(value.passOn)} onType={(raw) => set({ passOn: typed(raw) })} result={out(value.passOn)} />
            {storeLine}
          </details>
          {!none && !fixed && fee > 0 && (
            <p className="prize-account__pot" data-testid="prize-left">
              Sobra para o pote <strong>{players === null ? `${amount(net - store)} por jogador` : amount(players * (net - store))}</strong>
            </p>
          )}
        </div>
      )}

      <div className="prize-steps__prize">
        <Choice<PrizeKind>
          label="O prêmio é em"
          help={setup ? [...HELP.prize, ...HELP.none] : HELP.prize}
          value={setup?.kind ?? value.unit}
          options={[['money', 'Reais'], ['boosters', 'Boosters'], ...(setup ? [['none', 'Sem prêmio'] as [PrizeKind, string]] : [])]}
          onPick={pickPrize}
        />
        {!none && value.unit === 'boosters' && <Choice label="Contar os boosters" help={HELP.count} value={packs ? 'value' : 'player'} options={[['value', 'Pelo valor'], ['player', 'Por jogador']]} onPick={pickCount} />}
        {!none && <Choice label="O pote é definido" help={HELP.pot} value={fixed ? 'fixed' : 'entries'} options={[['entries', 'Pelas inscrições'], ['fixed', 'Valor fixo']]} onPick={(v) => pickFixed(v === 'fixed')} />}
        {!none && (fixed || !money || packs || !setup) && (
          <div className="prize-account">
            {!money && (
              <>
                {example && players !== null && <p className="prize-account__example">Exemplo com {playersLabel(players)}</p>}
                <Line
                  label="Boosters por jogador"
                  hint="Quantos cada jogador soma ao pote"
                  value={shown(value.entry)}
                  onType={(raw) => set({ entry: typed(raw) })}
                  result={players !== null && value.entry > 0 ? amount(players * value.entry) : null}
                />
              </>
            )}
            {fixed && (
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
            )}
            {packs && <PackFields packs={packs} split={split} onChange={(next) => set({ packs: next })} />}
            {!setup && split && (
              <p className="prize-account__pot" data-testid="prize-pot">
                Pote <strong>{prizeAmount(split.pot, value.unit)}</strong>
              </p>
            )}
            {split && fixed && value.entry > 0 && value.unit === 'money' && (
              <p className="field-hint prize-account__left">{split.store < 0 ? `A loja completa ${amount(-split.store)}.` : `Ficam ${amount(split.store)} para a loja.`}</p>
            )}
            {!split && !setup && (
              <p className="field-hint prize-account__left">
                {players === null ? 'Os valores aparecem quando houver o número de jogadores.' : packs && value.entry > 0 ? 'Informe o preço dos boosters para calcular a premiação.' : money ? 'Informe a inscrição para calcular a premiação.' : 'Informe os boosters por jogador para calcular a premiação.'}
              </p>
            )}
          </div>
        )}
      </div>

      {!none && <PlacesTable players={players} old={(value.places ?? 'table') === 'table'} paid={split?.prizes.length ?? null} />}

      {!setup && split && (
        <div className="prize-places">
          <h4>Cada colocação ganha</h4>
          <PrizePlaces split={split} prize={value} />
        </div>
      )}
    </div>
  )
}

/** The guide of how many places are paid, with the line of this many players marked. */
function PlacesTable({ players, old, paid }: { players: number | null; old: boolean; paid: number | null }) {
  if (old) return <p className="field-hint">Este torneio começou na tabela antiga de colocações e termina nela.</p>
  const mine = players === null ? null : paidPlaces(players, 'third')
  return (
    <div className="places-guide">
      <table aria-label="Quantos ganham">
        <thead>
          <tr>
            <th scope="col">Quantos ganham</th>
            <th scope="col">Jogadores</th>
          </tr>
        </thead>
        <tbody>
          {placesGuide(Math.max(32, mine ?? 0)).map((g) => (
            <tr key={g.places} aria-current={g.places === mine || undefined}>
              <th scope="row">Top {g.places}</th>
              <td>{g.from === 1 ? `até ${g.to}` : `${g.from} a ${g.to}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {mine !== null && paid !== null && paid < mine && <p className="field-hint">Com este pote, ganham só {paid}: cada premiado recebe ao menos a inscrição.</p>}
    </div>
  )
}

/** What each place gets; boosters by value also say what they are worth. */
export function PrizePlaces({ split, prize }: { split: PrizeSplit; prize: PrizeConfig }) {
  return (
    <ol className={`prize-table__list${split.packs ? ' prize-table__list--packs' : ''}`} aria-label="Premiação">
      {prizeLabels(split, prize).places.map((label, i) => (
        <li key={i} className="prize-table__row">
          <span className="prize-table__place">{i + 1}º</span>
          <strong>{label}</strong>
          {split.packs && <small>{prizeAmount(split.packs.worth[i]!, 'money')}</small>}
        </li>
      ))}
    </ol>
  )
}

/** The kinds of booster with their prices, and what to do when the reais do not come out even. */
type PacksGiven = NonNullable<PrizeSplit['packs']>

function PackFields({ packs, split, onChange }: { packs: PackConfig; split: PrizeSplit | null; onChange: (packs: PackConfig) => void }) {
  const { kinds } = packs
  const setKind = (i: number, patch: Partial<PackConfig['kinds'][number]>) => onChange({ ...packs, kinds: kinds.map((k, j) => (j === i ? { ...k, ...patch } : k)) })
  const got = split?.packs
  const left = got ? got.budget - got.cost : 0
  // The line just opened by the "+" is where the typing goes on.
  const [opened, setOpened] = useState(-1)
  return (
    <div className="prize-packs">
      <span className="prize-packs__title">
        Boosters e preços <HelpTip topic="Boosters e preços" items={HELP.kinds} />
      </span>
      {kinds.map((k, i) => (
        <div key={i} className="prize-packs__kind">
          <input className="input" aria-label={`Nome do booster ${i + 1}`} placeholder="Nome do booster" autoFocus={i === opened} maxLength={40} value={k.name} onChange={(e) => setKind(i, { name: e.target.value })} />
          <span className="prize-packs__price">
            R$
            <input className="input" type="number" min={0} step="any" aria-label={`Preço do booster ${i + 1} (R$)`} placeholder="0" value={shown(k.price)} onChange={(e) => setKind(i, { price: typed(e.target.value) })} />
          </span>
          {/* Any line can go, the one just opened too; the last one, once filled in, opens the next. */}
          <span className="prize-packs__actions">
            {kinds.length > 1 && (
              <button
                type="button"
                className="btn btn--icon"
                aria-label={`Remover booster ${i + 1}`}
                title="Remover"
                onClick={(e) => {
                  // The first "+" turns into this one: the second click of a double click must not remove.
                  if (e.detail > 1 && i === 0 && kinds.length === 2) return
                  onChange({ ...packs, kinds: kinds.filter((_, j) => j !== i) })
                }}
              >
                ×
              </button>
            )}
            {i === kinds.length - 1 && kinds.length < MAX_PACK_KINDS && k.name.trim() !== '' && k.price > 0 && (
              <button
                type="button"
                className="btn btn--icon prize-packs__plus"
                aria-label={`Adicionar booster ${i + 1}`}
                title="Adicionar outro booster"
                onClick={() => {
                  setOpened(kinds.length)
                  onChange({ ...packs, kinds: [...kinds, { name: '', price: 0 }] })
                }}
              >
                +
              </button>
            )}
          </span>
        </div>
      ))}
      <Choice label="Se der quebrado, arredondar" help={HELP.round} value={packs.round} options={[['down', 'Para baixo'], ['up', 'Para cima']]} onPick={(round) => onChange({ ...packs, round })} />
      {got && (
        <p className="prize-packs__result" data-testid="packs-result">
          <strong>
            {packsGiven(got, kinds)}
          </strong>
          <span>{left > 0.004 ? `Sobram ${prizeAmount(left, 'money')} para a loja.` : left < -0.004 ? `A loja completa ${prizeAmount(-left, 'money')}.` : 'Conta exata.'}</span>
        </p>
      )}
    </div>
  )
}

/** "R$ 320 ÷ R$ 20 = 16 boosters"; of several kinds, "R$ 320 = 8 Play + 13 Set". */
function packsGiven({ budget, counts }: PacksGiven, kinds: PackConfig['kinds']): string {
  const money = prizeAmount(budget, 'money')
  const priced = kinds.flatMap((k, i) => (k.price > 0 ? [{ ...k, n: counts[i]! }] : []))
  if (priced.length === 1) return `${money} ÷ ${prizeAmount(priced[0]!.price, 'money')} = ${priced[0]!.n} ${priced[0]!.n === 1 ? 'booster' : 'boosters'}`
  return `${money} = ${priced.map((k) => `${k.n} ${k.name.trim() || 'Booster'}`).join(' + ')}`
}

/** A question with its answers side by side, and a "?" that tells them apart. */
function Choice<T extends string>({ label, help, value, options, onPick }: { label: string; help: readonly HelpItem[]; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="prize-choice">
      <span>
        {label} <HelpTip topic={label} items={help} />
      </span>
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
