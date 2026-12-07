import { useState } from 'react'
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
  TABLES_ON_TV_MS,
  TABLES_PER_LONG_TABLE,
  validFirstTable,
  type TableRange
} from '@shared/tables'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { useAppState } from '../hooks'
import { popularGameName } from './labels'
import { PrizeFields } from './PrizeFields'
import { PrizeTable } from './PrizeTable'
import { TableMap } from './TableMap'
import { FormBlock, SummaryCard } from './TournamentParts'

interface Props {
  championship: Championship
  onClose: () => void
}

/** A number typed in a field, or null when it is empty. */
const typed = (text: string): number => (text.trim() === '' ? Number.NaN : Number(text))

/**
 * Check-in is over and the tournament is about to start: how many players are there, at which
 * tables, and what they play for. The rounds and the tables follow the players (the organizer may
 * change them); the last table never goes past the store. "Pular" starts as planned.
 */
export function StartTournamentDialog({ championship: c, onClose }: Props) {
  const state = useAppState()
  const capacity = state?.settings.storeCapacity ?? DEFAULT_CAPACITY
  const total = storeTables(capacity)
  const busy = busyTables(state?.championships ?? [], c.id)

  const [playersText, setPlayersText] = useState(c.players ? String(c.players) : '')
  const players = validPlayers(typed(playersText))
  // Rounds and first table follow the players until the organizer types their own.
  const [roundsText, setRoundsText] = useState<string | null>(null)
  const suggestedRounds = players ? Math.max(c.round, swissRounds(players)) : c.totalRounds
  const rounds = roundsText === null ? suggestedRounds : Math.max(1, Math.floor(Number(roundsText)) || 1)
  const [firstText, setFirstText] = useState<string | null>(c.firstTable ? String(c.firstTable) : null)
  const suggestedFirst = suggestFirstTable(players ?? 1, capacity, busy)
  const firstTable = firstText === null ? suggestedFirst : validFirstTable(typed(firstText))
  const range = tableRange(players, firstTable)
  const tooMany = players !== null && tablesFor(players) > total
  const pastStore = range !== null && range.last > total
  // The game's prize settings, adjustable for this tournament only (shown open: they are checked every time).
  const [prize, setPrize] = useState<PrizeConfig>(c.prize)
  const [adjustingPrize, setAdjustingPrize] = useState(true)
  const split = prizeSplit(players, prize)
  const canStart = players !== null && firstTable !== null && !pastStore

  const start = (): void => {
    dispatch({ type: 'timer/toggle', id: c.id })
    onClose()
  }
  const startWithPlayers = (): void => {
    if (!canStart) return
    const prizeChanged = JSON.stringify(prize) !== JSON.stringify(c.prize)
    dispatch({ type: 'championship/update', id: c.id, patch: { players, totalRounds: rounds, firstTable, ...(prizeChanged ? { prize } : {}) } })
    start()
  }

  return (
    <Dialog
      title={`Começar ${c.name}`}
      kicker="Fim do check-in"
      onClose={onClose}
      className="dialog--form start-tournament-dialog"
      actions={
        <>
          <button type="button" className="btn dialog__actions-left" onClick={start} title="Começa sem informar jogadores, mesas e premiação">
            Pular
          </button>
          <button type="submit" form="start-tournament" className="btn btn--primary" disabled={!canStart}>
            Começar torneio
          </button>
        </>
      }
    >
      <form
        id="start-tournament"
        className="tform start-tournament"
        onSubmit={(e) => {
          e.preventDefault()
          startWithPlayers()
        }}
      >
        <div className="tform__main">
          <FormBlock step={1} title="Jogadores e rodadas">
            <div className="start-tournament__row">
              <label className="field start-tournament__players">
                Quantos jogadores fizeram check-in?
                <input
                  className="input input--big"
                  type="number"
                  min={1}
                  max={9999}
                  inputMode="numeric"
                  autoFocus
                  value={playersText}
                  onChange={(e) => setPlayersText(e.target.value)}
                />
              </label>
              <label className="field start-tournament__rounds">
                Rodadas
                <input className="input input--big" type="number" min={1} max={99} value={roundsText ?? String(suggestedRounds)} onChange={(e) => setRoundsText(e.target.value)} />
              </label>
            </div>
            <p className="field-hint">
              {players
                ? `${playersLabel(players)}: ${suggestedRounds} ${suggestedRounds === 1 ? 'rodada' : 'rodadas'} no suíço.`
                : `Sem o número de jogadores, ficam as ${c.totalRounds} rodadas do modelo.`}{' '}
              Se houver eliminatórias (top 8), solte as rodadas no fim com “Soltar mais uma rodada”.
            </p>
          </FormBlock>

          <FormBlock step={2} title="Mesas">
            <div className="start-tournament__row">
              <label className="field start-tournament__first">
                Primeira mesa
                <input
                  className="input input--big"
                  type="number"
                  min={1}
                  max={total}
                  inputMode="numeric"
                  value={firstText ?? String(suggestedFirst)}
                  onChange={(e) => setFirstText(e.target.value)}
                />
              </label>
              <TablesStatus players={players} firstTable={firstTable} range={range} />
            </div>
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
              Clique numa mesa do mapa para começar nela. Cada mesa tem 2 jogadores, um de frente para o outro; cada mesa comprida da loja tem{' '}
              {TABLES_PER_LONG_TABLE} delas ({TABLES_PER_LONG_TABLE * 2} lugares), numeradas de baixo para cima, da esquerda para a direita. A loja tem{' '}
              {total} mesas ({capacity} jogadores, em Configurações › Sua loja). Ao começar, as TVs mostram as mesas deste torneio por{' '}
              {TABLES_ON_TV_MS / 60_000} minutos.
            </p>
          </FormBlock>

          <FormBlock
            step={3}
            title="Premiação"
            action={
              <button type="button" className="btn btn--sm btn--ghost" aria-expanded={adjustingPrize} onClick={() => setAdjustingPrize((open) => !open)}>
                {adjustingPrize ? 'Recolher' : 'Ajustar premiação'}
              </button>
            }
          >
            {!players ? (
              <p className="field-hint">Informe os jogadores para ver a premiação.</p>
            ) : split ? (
              <PrizeTable split={split} unit={prize.unit} />
            ) : (
              <p className="field-hint">Sem premiação configurada para este jogo: informe a inscrição abaixo ou no modelo.</p>
            )}
            {adjustingPrize && <PrizeFields value={prize} onChange={setPrize} />}
          </FormBlock>
        </div>
        <SummaryCard
          preset={{ color: c.color, image: c.image, name: popularGameName(c) }}
          title={c.name}
          rows={[
            { label: 'Jogadores', value: players ? playersLabel(players) : 'A informar' },
            { label: 'Rodadas', value: `${rounds} no suíço` },
            { label: 'Mesas', value: range ? tablesLabel(range) : 'A informar' },
            { label: 'Prêmios', value: split ? `Pote ${prizeAmount(split.pot, prize.unit)}` : 'Sem premiação' }
          ]}
        />
      </form>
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
