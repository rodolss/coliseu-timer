import { useState, type ReactNode } from 'react'
import { playersLabel } from '@shared/format'
import type { Championship } from '@shared/model'
import { inReais, prizeAmount, prizeSplit, type PrizeConfig } from '@shared/prize'
import { swissRounds, validPlayers } from '@shared/swiss'
import {
  busyTables,
  DEFAULT_CAPACITY,
  overlaps,
  storeTables,
  suggestFirstTable,
  tableRange,
  tablesFor,
  tablesLabel,
  tablesPlace,
  TABLES_PER_LONG_TABLE,
  validFirstTable,
  type TableRange
} from '@shared/tables'
import { rosterFee } from '@shared/commands'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { toast } from '../components/toast'
import { useAppState } from '../hooks'
import { popularGameName } from './labels'
import { newPacks, PrizeFields, PrizePlaces, type PrizeKind } from './PrizeFields'
import { money, RosterAdd, RosterList } from './RosterParts'
import { TableMap } from './TableMap'
import { SummaryCard } from './TournamentParts'

interface Props {
  championship: Championship
  now: number
  onClose: () => void
  /** When it plays, or until when its check-in is open. */
  when?: string | null
  /** What the card leaves out while the registrations are open: TVs, sharing, edit, remove. */
  tools?: ReactNode
  /** The check-in link, above everything on the names step. */
  checkin?: ReactNode
}

const STEPS = ['Taxa e premiação', 'Mesas', 'Inscritos e pagamentos', 'Rodadas'] as const
const FEE = 0
const TABLES = 1
const NAMES = 2
const ROUNDS = 3

/** A number typed in a field, or null when it is empty. */
const typed = (text: string): number => (text.trim() === '' ? Number.NaN : Number(text))

/**
 * Everything before a tournament starts, one step at a time: what it costs and gives, which tables, who plays
 * (and paid, beside what each place gets), and how many rounds. The last step closes the registrations, and the card
 * then gets its clock. Rounds and tables follow the players until the organizer types their own.
 */
export function TournamentSetupDialog({ championship: c, now, onClose, when = null, tools, checkin }: Props) {
  const state = useAppState()
  // With players already told, it goes on from the names.
  const [step, setStep] = useState(c.players === null ? FEE : NAMES)
  /** The furthest step seen: up to it, the steps on top can be clicked. */
  const [reached, setReached] = useState(step)
  const go = (to: number) => {
    save()
    // Going on from the tables takes the one suggested.
    if (step === TABLES && firstText === null) setFirstText(String(firstTable))
    if (step === TABLES) keepTable()
    setStep(to)
    setReached((r) => Math.max(r, to))
  }

  const roster = state?.rosters.find((r) => r.id === c.id)
  const entries = roster?.entries ?? []
  const paid = entries.filter((e) => e.paidAt !== null).length
  const hasList = entries.length > 0

  const capacity = state?.settings.storeCapacity ?? DEFAULT_CAPACITY
  const total = storeTables(capacity)
  const busy = busyTables(state?.championships ?? [], c.id)
  // The list says how many play; without one, the organizer does.
  const [playersText, setPlayersText] = useState(c.players ? String(c.players) : '')
  const players = hasList ? entries.length : validPlayers(typed(playersText))
  const [roundsText, setRoundsText] = useState<string | null>(null)
  const suggestedRounds = players ? Math.max(c.round, swissRounds(players)) : c.totalRounds
  const rounds = roundsText === null ? suggestedRounds : Math.max(1, Math.floor(Number(roundsText)) || 1)
  const [firstText, setFirstText] = useState<string | null>(c.firstTable ? String(c.firstTable) : null)
  const suggestedFirst = suggestFirstTable(players ?? 1, capacity, busy)
  const firstTable = firstText === null ? suggestedFirst : validFirstTable(typed(firstText))
  const range = tableRange(players, firstTable)
  const tooMany = players !== null && tablesFor(players) > total
  const pastStore = range !== null && range.last > total
  const tablesReady = players !== null && firstTable !== null && !pastStore
  // The fee (the calendar's or the model's until another is typed) and the game's prize settings
  // with it, plus what is adjusted here for this tournament only.
  const plannedFee = roster ? roster.fee : state ? rosterFee(state, c) : inReais(c.prize) && c.prize.entry > 0 ? c.prize.entry : null
  const [typedFee, setTypedFee] = useState<number | null | undefined>(undefined)
  const fee = typedFee === undefined ? plannedFee : typedFee
  const planned: PrizeConfig = inReais(c.prize) && c.prize.entry > 0 && (fee !== null || typedFee === null) ? { ...c.prize, entry: fee ?? 0 } : c.prize
  const [adjusted, setAdjusted] = useState<Partial<PrizeConfig>>({})
  const [pickedKind, setPickedKind] = useState<PrizeKind | null>(null)
  const kind: PrizeKind = pickedKind ?? (planned.entry === 0 && planned.fixedPot === null && !planned.packs ? 'none' : planned.unit)
  // A prize paid from the entries, chosen here, comes from the fee, typed before or after it.
  const draft: PrizeConfig = { ...planned, ...adjusted }
  const fromFee = kind !== 'none' && inReais(draft) && (pickedKind !== null || planned.packs !== undefined || !inReais(planned))
  const prize: PrizeConfig = fromFee ? { ...draft, entry: fee ?? 0 } : draft
  const typeFee = (raw: string) => setTypedFee(raw === '' ? null : Math.max(0, Number(raw) || 0))
  const pickKind = (next: PrizeKind) => {
    setPickedKind(next)
    // The pass-on is told once, whatever the prize.
    const passOn = inReais(prize) ? prize.passOn : inReais(planned) ? planned.passOn : 0
    if (next === 'none') setPrize({ ...prize, unit: 'money', packs: undefined, entry: 0, fixedPot: null })
    // Back to the planned one, it is as it was planned.
    else if (next === 'boosters') setPrize(planned.unit === 'boosters' ? { ...prize, unit: 'boosters', packs: planned.packs, entry: planned.entry, passOn: planned.packs ? passOn : planned.passOn } : { ...prize, unit: 'boosters', packs: newPacks() })
    else setPrize({ ...prize, unit: 'money', packs: undefined, entry: fee ?? 0, passOn })
  }
  const setPrize = (next: PrizeConfig) => {
    const keys = ([...Object.keys(next), 'packs'] as (keyof PrizeConfig)[]).filter((k) => next[k] !== planned[k])
    setAdjusted(Object.fromEntries(keys.map((k) => [k, next[k]])))
  }
  const split = prizeSplit(players, prize)
  /** What the account is in; the prizes may be boosters bought with it. */
  const unit = inReais(prize) ? 'money' : 'boosters'
  /** Why there is no pot to show yet. */
  const potHint = (): string => {
    if (kind === 'none') return 'Este torneio não tem premiação.'
    if (prize.entry === 0 && prize.fixedPot === null) return `Informe ${unit === 'boosters' ? 'os boosters por jogador' : 'a taxa'} na etapa 1 para calcular os prêmios.`
    if (prize.packs && !prize.packs.kinds.some((k) => k.price > 0)) return 'Informe o preço dos boosters na etapa 1 para calcular os prêmios.'
    if (prize.packs && players !== null) return 'O arrecadado ainda não paga um booster de cada tipo.'
    return 'O pote e os prêmios aparecem conforme os nomes entram.'
  }

  const keepTable = () => {
    if (firstTable !== c.firstTable) dispatch({ type: 'championship/update', id: c.id, patch: { firstTable } })
  }
  const clashes = (range ? overlaps(range, busy) : []).map((b) => {
    const shared = { first: Math.max(range!.first, b.first), last: Math.min(range!.last, b.last) }
    return (
      <p key={b.id} className="start-tournament__clash">
        {tablesLabel(shared)} já {shared.first === shared.last ? 'está' : 'estão'} com {b.name}.
      </p>
    )
  })
  // Before the players are told, only the first table is known.
  const marked = range ?? (firstTable === null ? null : { first: firstTable, last: firstTable })

  /** Keeps what this step told. */
  const save = () => {
    if (step !== ROUNDS && JSON.stringify(prize) !== JSON.stringify(c.prize)) dispatch({ type: 'championship/update', id: c.id, patch: { prize } })
    if (step === FEE && fee !== plannedFee) dispatch({ type: 'roster/fee', id: c.id, fee })
  }
  const close = () => {
    save()
    if (step === TABLES && firstText !== null) keepTable()
    onClose()
  }
  const finish = () => {
    if (tablesReady) dispatch({ type: 'championship/update', id: c.id, patch: { players, totalRounds: rounds, firstTable } })
    dispatch({ type: 'roster/close', id: c.id })
    toast(`${c.name}: inscrições finalizadas`)
    onClose()
  }

  return (
    <Dialog
      title={c.name}
      kicker={[popularGameName(c), when].filter(Boolean).join(' · ')}
      onClose={close}
      className="dialog--form setup"
      actions={
        <>
          {step > 0 && (
            <button type="button" className="btn dialog__actions-left" onClick={() => go(step - 1)}>
              Voltar
            </button>
          )}
          {step === ROUNDS && !tablesReady && (
            <button type="button" className="btn" title="Segue sem informar as mesas, com as rodadas do modelo" onClick={finish}>
              Finalizar sem mesas
            </button>
          )}
          {step === ROUNDS ? (
            <button type="button" className="btn btn--primary" disabled={!tablesReady} onClick={finish}>
              Finalizar inscrições
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => go(step + 1)}>
              {step === NAMES && !hasList ? 'Continuar sem lista' : 'Continuar'}
            </button>
          )}
        </>
      }
    >
      <ol className="setup__steps" aria-label="Etapas">
        {STEPS.map((name, i) => (
          <li key={name}>
            <button
              type="button"
              className={`setup__step${i < step ? ' setup__step--done' : ''}`}
              aria-current={i === step ? 'step' : undefined}
              disabled={i > reached}
              onClick={() => go(i)}
            >
              <span aria-hidden="true">{i + 1}</span>
              {name}
            </button>
          </li>
        ))}
      </ol>

      <div className="setup__page start-tournament" key={step}>
        {step === FEE && (
          <form
            className="setup__fee"
            onSubmit={(e) => {
              e.preventDefault()
              go(TABLES)
            }}
          >
            <div className="setup__fee-line">
              <label htmlFor="setup-fee">Taxa de inscrição (R$)</label>
              <input id="setup-fee" className="input input--big" type="number" min={0} step="any" placeholder="0" autoFocus value={fee ?? ''} onChange={(e) => typeFee(e.target.value)} />
              <small>O que cada jogador paga para entrar</small>
            </div>
            <PrizeFields value={prize} onChange={setPrize} players={players} setup={{ fee, kind, onKind: pickKind }} />
            {/* Enter goes on from any field. */}
            <button type="submit" hidden />
          </form>
        )}

        {step === TABLES && (
          <form
            className="setup__tables"
            onSubmit={(e) => {
              e.preventDefault()
              go(NAMES)
            }}
          >
            <div className="start-tournament__row">
              <label className="field start-tournament__first">
                Primeira mesa
                <input className="input input--big" type="number" min={1} max={total} inputMode="numeric" autoFocus value={firstText ?? String(suggestedFirst)} onChange={(e) => setFirstText(e.target.value)} />
              </label>
              <p className="start-tables__status">
                <strong>{tablesPlace(players, firstTable) ?? 'Sem mesa definida'}</strong>
                <span>{firstTable === null ? 'Você pode escolher no fim' : 'Aparece na TV junto com a lista de inscritos'}</span>
              </p>
            </div>
            {pastStore && range && (
              <p className="form-error" role="alert">
                A última mesa seria a {range.last}, mas a loja tem {total} mesas.
              </p>
            )}
            {clashes}
            <TableMap total={total} busy={busy} range={marked} onPick={(n) => setFirstText(String(n))} />
            <p className="field-hint">Clique na mesa onde o torneio começa. As outras seguem dela, conforme os jogadores entram: 2 por mesa.</p>
          </form>
        )}

        {step === NAMES && checkin}

        {step === NAMES && (
          <div className="setup__names">
            <aside className="setup__pot" aria-label="Pote e premiação">
              {split ? (
                <>
                  <p className="setup__pot-total" data-testid="prize-pot">
                    Pote <strong>{prizeAmount(split.pot, prize.unit)}</strong>
                  </p>
                  <PrizePlaces split={split} prize={prize} />
                </>
              ) : (
                <p className="field-hint">{potHint()}</p>
              )}
              {hasList && (
                <p className="roster__summary">
                  {entries.length} {entries.length === 1 ? 'inscrito' : 'inscritos'} · {paid} {paid === 1 ? 'pago' : 'pagos'}
                </p>
              )}
              {hasList && <p className="setup__income">Entrada {money((fee ?? 0) * paid)}</p>}
              {split && split.store > 0 && <p className="setup__income">Loja {prizeAmount(split.store, unit)}</p>}
              {split?.packs && split.packs.cost > split.packs.budget && <p className="setup__income">Loja completa {money(split.packs.cost - split.packs.budget)}</p>}
              {split && split.passedOn > 0 && <p className="setup__income">Repasse {prizeAmount(split.passedOn, unit)}</p>}
              {hasList && !c.shares.some((s) => s.kind === 'roster') && (
                <button type="button" className="chip-btn chip-btn--add" onClick={() => dispatch({ type: 'share/put', target: { championship: c.id }, content: { kind: 'roster' }, mode: 'add' })}>
                  Mostrar inscritos na TV
                </button>
              )}
            </aside>
            <div className="setup__people">
              <RosterAdd id={c.id} state={state} />
              <div className="setup__scroll">
                <RosterList id={c.id} state={state} now={now} remove />
              </div>
            </div>
          </div>
        )}

        {step === ROUNDS && (
          <div className="tform">
            <div className="tform__main">
              <div className="start-tournament__row">
                {!hasList && (
                  <label className="field start-tournament__players">
                    Quantos jogadores fizeram check-in?
                    <input className="input input--big" type="number" min={1} max={9999} inputMode="numeric" autoFocus value={playersText} onChange={(e) => setPlayersText(e.target.value)} />
                  </label>
                )}
                <label className="field start-tournament__rounds">
                  Rodadas
                  <input className="input input--big" type="number" min={1} max={99} value={roundsText ?? String(suggestedRounds)} onChange={(e) => setRoundsText(e.target.value)} />
                </label>
                <TablesStatus players={players} firstTable={firstTable} range={range} />
              </div>
              <p className="field-hint">
                {players
                  ? `${playersLabel(players)}: ${suggestedRounds} ${suggestedRounds === 1 ? 'rodada' : 'rodadas'} no suíço.`
                  : `Sem o número de jogadores, ficam as ${c.totalRounds} rodadas do modelo.`}{' '}
                Se houver eliminatórias (top 8), solte as rodadas no fim com “Soltar mais uma rodada”.
              </p>
              {tooMany && players !== null ? (
                <p className="form-error" role="alert">
                  {playersLabel(players)} precisam de {tablesFor(players)} mesas, mas a loja tem {total} ({capacity} jogadores). Aumente a capacidade em
                  Configurações › Sua loja.
                </p>
              ) : (
                pastStore &&
                range && (
                  <p className="form-error" role="alert">
                    A última mesa seria a {range.last}, mas a loja tem {total} mesas ({capacity} jogadores). Comece numa mesa mais baixa ou aumente a
                    capacidade em Configurações › Sua loja.
                  </p>
                )
              )}
              {clashes}
              <TableMap total={total} busy={busy} range={range} onPick={(n) => setFirstText(String(n))} />
              <p className="field-hint">
                Para mudar o lugar, clique numa mesa do mapa. Cada mesa tem 2 jogadores; cada mesa comprida da loja tem {TABLES_PER_LONG_TABLE} delas. Ao
                iniciar o torneio, as TVs mostram as mesas dele por alguns minutos.
              </p>
            </div>
            <SummaryCard
              preset={{ color: c.color, image: c.image, name: popularGameName(c) }}
              title={c.name}
              rows={[
                { label: 'Jogadores', value: players ? playersLabel(players) : 'Não informado' },
                ...(hasList ? [{ label: 'Pagos', value: `${paid} de ${entries.length}` }] : []),
                { label: 'Rodadas', value: `${rounds} no suíço` },
                { label: 'Mesas', value: range ? tablesLabel(range) : 'Não informado' },
                { label: 'Prêmios', value: split ? `Pote ${prizeAmount(split.pot, prize.unit)}` : players === null && !(prize.entry === 0 && prize.fixedPot === null) ? 'Conforme os jogadores' : 'Sem premiação' }
              ]}
            />
          </div>
        )}

      </div>

      {tools && <div className="setup__tools" role="group" aria-label="Nas TVs">
          <span className="setup__tools-label">Nas TVs</span>
          {tools}
        </div>}
    </Dialog>
  )
}

/** The tables this tournament will use, in big type, beside the first-table field. */
function TablesStatus({ players, firstTable, range }: { players: number | null; firstTable: number | null; range: TableRange | null }) {
  if (players === null) return <p className="start-tables__status field-hint">Informe os jogadores para ver as mesas.</p>
  if (firstTable === null || !range) return <p className="start-tables__status field-hint">Informe a primeira mesa.</p>
  const count = range.last - range.first + 1
  return (
    <p className="start-tables__status" data-testid="tables-range">
      <strong>{tablesLabel(range)}</strong>
      <span>
        {count} {count === 1 ? 'mesa' : 'mesas'} para {playersLabel(players)}
      </span>
    </p>
  )
}
