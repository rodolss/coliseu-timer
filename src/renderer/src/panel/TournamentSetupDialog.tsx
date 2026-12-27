import { useState, type ReactNode } from 'react'
import { playersLabel } from '@shared/format'
import type { Championship } from '@shared/model'
import { prizeAmount, prizeSplit, type PrizeConfig } from '@shared/prize'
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
  TABLES_PER_LONG_TABLE,
  validFirstTable,
  type TableRange
} from '@shared/tables'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { toast } from '../components/toast'
import { useAppState } from '../hooks'
import { popularGameName } from './labels'
import { PrizeFields } from './PrizeFields'
import { PrizeTable } from './PrizeTable'
import { money, RosterAdd, RosterFee, RosterList } from './RosterParts'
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
  /** The check-in link, beside the names. */
  checkin?: ReactNode
}

const STEPS = ['Inscritos', 'Pagamentos', 'Rodadas e mesas', 'Premiação'] as const
const PAYMENTS = 1
const TABLES = 2
const PRIZES = 3

/** A number typed in a field, or null when it is empty. */
const typed = (text: string): number => (text.trim() === '' ? Number.NaN : Number(text))

/**
 * Everything before a tournament starts, one step at a time: who plays, who paid, how many rounds
 * and which tables, and what they play for. The last step closes the registrations, and the card
 * then gets its clock. Rounds and tables follow the players until the organizer types their own.
 */
export function TournamentSetupDialog({ championship: c, now, onClose, when = null, tools, checkin }: Props) {
  const state = useAppState()
  const [step, setStep] = useState(0)
  /** The furthest step seen: up to it, the steps on top can be clicked. */
  const [reached, setReached] = useState(0)
  const go = (to: number) => {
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
  const [skipped, setSkipped] = useState(false)
  // The game's prize settings, adjustable for this tournament only.
  const [prize, setPrize] = useState<PrizeConfig>(c.prize)
  const split = prizeSplit(players, prize)

  const next = () => {
    if (step === TABLES) setSkipped(false)
    // Without a list there is nobody to collect from.
    go(step === 0 && !hasList ? TABLES : step + 1)
  }
  const back = () => setStep(step === TABLES && !hasList ? 0 : step - 1)
  const finish = () => {
    const patch = {
      ...(skipped || !tablesReady ? {} : { players, totalRounds: rounds, firstTable }),
      ...(JSON.stringify(prize) === JSON.stringify(c.prize) ? {} : { prize })
    }
    if (Object.keys(patch).length > 0) dispatch({ type: 'championship/update', id: c.id, patch })
    dispatch({ type: 'roster/close', id: c.id })
    toast(`${c.name}: inscrições finalizadas`)
    onClose()
  }

  return (
    <Dialog
      title={c.name}
      kicker={[popularGameName(c), when].filter(Boolean).join(' · ')}
      onClose={onClose}
      className="dialog--form setup"
      actions={
        <>
          {step > 0 && (
            <button type="button" className="btn dialog__actions-left" onClick={back}>
              Voltar
            </button>
          )}
          {step === TABLES && !tablesReady && (
            <button
              type="button"
              className="btn"
              title="Segue sem informar as mesas, com as rodadas do modelo"
              onClick={() => {
                setSkipped(true)
                go(PRIZES)
              }}
            >
              Pular mesas
            </button>
          )}
          {step === PRIZES ? (
            <button type="button" className="btn btn--primary" onClick={finish}>
              Finalizar inscrições
            </button>
          ) : (
            <button type="button" className="btn btn--primary" disabled={step === TABLES && !tablesReady} onClick={next}>
              {step === 0 && !hasList ? 'Continuar sem lista' : 'Continuar'}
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
              disabled={i > reached || (i === PAYMENTS && !hasList)}
              onClick={() => setStep(i)}
            >
              <span aria-hidden="true">{i + 1}</span>
              {name}
            </button>
          </li>
        ))}
      </ol>

      <div className="setup__page start-tournament" key={step}>
        {step === 0 && (
          <>
            <RosterAdd id={c.id} state={state} />
            {checkin}
            {hasList && (
              <div className="setup__count">
                <p className="roster__summary">
                  {entries.length} {entries.length === 1 ? 'inscrito' : 'inscritos'}
                </p>
                {!c.shares.some((s) => s.kind === 'roster') && (
                  <button type="button" className="link-btn" onClick={() => dispatch({ type: 'share/put', target: { championship: c.id }, content: { kind: 'roster' }, mode: 'add' })}>
                    Mostrar inscritos na TV
                  </button>
                )}
              </div>
            )}
            <RosterList id={c.id} state={state} now={now} remove />
          </>
        )}

        {step === PAYMENTS && (
          <>
            <p className="roster__summary">
              {paid} de {entries.length} pagos · Entrada {money((roster?.fee ?? 0) * paid)}
            </p>
            <RosterFee id={c.id} state={state} />
            <RosterList id={c.id} state={state} now={now} pay />
            <p className="field-hint">Quem ainda não pagou pode ser marcado depois, na lista do torneio ou em Pendências.</p>
          </>
        )}

        {step === TABLES && (
          <>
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
              <label className="field start-tournament__first">
                Primeira mesa
                <input className="input input--big" type="number" min={1} max={total} inputMode="numeric" value={firstText ?? String(suggestedFirst)} onChange={(e) => setFirstText(e.target.value)} />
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
            {range &&
              overlaps(range, busy).map((b) => {
                const shared = { first: Math.max(range.first, b.first), last: Math.min(range.last, b.last) }
                return (
                  <p key={b.id} className="start-tournament__clash">
                    {tablesLabel(shared)} já {shared.first === shared.last ? 'está' : 'estão'} com {b.name}.
                  </p>
                )
              })}
            <TableMap total={total} busy={busy} range={range} onPick={(n) => setFirstText(String(n))} />
            <p className="field-hint">
              Clique numa mesa do mapa para começar nela. Cada mesa tem 2 jogadores; cada mesa comprida da loja tem {TABLES_PER_LONG_TABLE} delas. Ao
              iniciar o torneio, as TVs mostram as mesas dele por alguns minutos.
            </p>
          </>
        )}

        {step === PRIZES && (
          <div className="tform">
            <div className="tform__main">
              {!players ? (
                <p className="field-hint">Sem o número de jogadores não dá para calcular a premiação. Dá para informar depois, no menu do torneio.</p>
              ) : split ? (
                <PrizeTable split={split} unit={prize.unit} />
              ) : (
                <p className="field-hint">Sem premiação configurada para este jogo: informe a inscrição abaixo ou no modelo.</p>
              )}
              <PrizeFields value={prize} onChange={setPrize} />
            </div>
            <SummaryCard
              preset={{ color: c.color, image: c.image, name: popularGameName(c) }}
              title={c.name}
              rows={[
                { label: 'Jogadores', value: players ? playersLabel(players) : 'Não informado' },
                ...(hasList ? [{ label: 'Pagos', value: `${paid} de ${entries.length}` }] : []),
                { label: 'Rodadas', value: `${skipped ? c.totalRounds : rounds} no suíço` },
                { label: 'Mesas', value: range && !skipped ? tablesLabel(range) : 'Não informado' },
                { label: 'Prêmios', value: split ? `Pote ${prizeAmount(split.pot, prize.unit)}` : 'Sem premiação' }
              ]}
            />
          </div>
        )}
      </div>

      {tools && <div className="setup__tools">{tools}</div>}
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
