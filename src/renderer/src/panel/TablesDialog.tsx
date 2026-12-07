import { useState, type CSSProperties } from 'react'
import { playersLabel, roundLabel, statusLabel } from '@shared/format'
import type { AppState, Championship } from '@shared/model'
import {
  busyTables,
  freeRuns,
  overlaps,
  SEATS_PER_TABLE,
  storeTables,
  tableRange,
  tablesInUse,
  tablesLabel,
  type BusyTables,
  type TableRange
} from '@shared/tables'
import { Dialog } from '../components/Dialog'
import { imageSrc } from '../media'
import { popularGameName } from './labels'
import { TableMap } from './TableMap'

const tablesCount = (n: number): string => `${n} ${n === 1 ? 'mesa' : 'mesas'}`
const size = (r: TableRange): number => r.last - r.first + 1

/**
 * How the tournaments that are on are spread over the store's tables: how full it is and where the
 * next one fits, the floor with every tournament in its color, and each tournament with its game.
 * Pointing at a tournament lights its tables on the floor.
 */
export function TablesDialog({ state, now, onClose }: { state: AppState; now: number; onClose: () => void }) {
  const [focusId, setFocusId] = useState<string | null>(null)
  const capacity = state.settings.storeCapacity
  const total = storeTables(capacity)
  const busy = busyTables(state.championships, '')
  const on = state.championships.filter((c) => !c.ended)
  const used = tablesInUse(total, busy)
  const free = total - used
  const gap = freeRuns(total, busy).reduce<TableRange | null>((best, r) => (best && size(best) >= size(r) ? best : r), null)
  // Two tournaments told to use the same tables.
  const shared = busy.flatMap((a, i) =>
    overlaps(a, busy.slice(i + 1)).map((b) => ({ a, b, range: { first: Math.max(a.first, b.first), last: Math.min(a.last, b.last) } }))
  )

  return (
    <Dialog
      title="Mesas da loja"
      kicker={`Ao vivo · ${total} mesas · ${capacity} lugares`}
      onClose={onClose}
      className="dialog--form tables-dialog"
      actions={
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <div className="tables-stats">
        <section className="tables-stat tables-stat--usage" data-testid="tables-usage">
          <span className="tables-stat__label">Em uso</span>
          <p className="tables-stat__value">
            <strong>{used}</strong> de {total} mesas
          </p>
          <UsageBar total={total} busy={busy} focusId={focusId} />
        </section>
        <section className="tables-stat" data-testid="tables-free">
          <span className="tables-stat__label">Livres</span>
          <p className="tables-stat__value">
            <strong>{free}</strong> {free === 1 ? 'mesa' : 'mesas'}
          </p>
          <span className="tables-stat__note">{free > 0 ? `cabem mais ${free * SEATS_PER_TABLE} jogadores` : 'loja lotada'}</span>
        </section>
        <section className="tables-stat tables-stat--gap" data-testid="tables-gap">
          <span className="tables-stat__label">Maior espaço livre</span>
          {gap ? (
            <>
              <p className="tables-stat__value">
                <strong>{tablesLabel(gap)}</strong>
              </p>
              <span className="tables-stat__note">
                {size(gap) === 1 ? '1 mesa' : `${size(gap)} mesas seguidas`} · até {size(gap) * SEATS_PER_TABLE} jogadores
              </span>
            </>
          ) : (
            <p className="tables-stat__value">
              <strong>Nenhuma mesa livre</strong>
            </p>
          )}
        </section>
      </div>

      <div className="tables-dialog__layout">
        <div className="tables-dialog__floor">
          <TableMap total={total} busy={busy} legend={false} focusId={focusId} />
          <p className="tables-dialog__hint">
            <span aria-hidden="true">↑</span> Mesas compridas da esquerda para a direita, numeradas de baixo para cima
          </p>
        </div>
        <div className="tables-dialog__side">
          {on.length === 0 ? (
            <p className="tables-dialog__empty">Nenhum torneio em andamento. As mesas de cada torneio são escolhidas ao começar, na janela de início.</p>
          ) : (
            <ul className="tables-dialog__list">
              {on.map((c) => (
                <TournamentRow key={c.id} c={c} now={now} focused={focusId === c.id} onFocus={setFocusId} />
              ))}
            </ul>
          )}
          {shared.map(({ a, b, range }) => (
            <p key={`${a.id}:${b.id}`} className="start-tournament__clash">
              {a.name} e {b.name} dividem {range.first === range.last ? `a mesa ${range.first}` : `as mesas ${range.first} a ${range.last}`}.
            </p>
          ))}
        </div>
      </div>
    </Dialog>
  )
}

/** One tournament: its game's logo, round and status, and its tables in its color. */
function TournamentRow({ c, now, focused, onFocus }: { c: Championship; now: number; focused: boolean; onFocus: (id: string | null) => void }) {
  const range = tableRange(c.players, c.firstTable)
  const leave = () => onFocus(null)
  return (
    <li
      aria-label={c.name}
      className="tables-card"
      data-focus={focused || undefined}
      data-none={!range || undefined}
      style={{ '--c': c.color } as CSSProperties}
      tabIndex={range ? 0 : undefined}
      onMouseEnter={() => range && onFocus(c.id)}
      onMouseLeave={leave}
      onFocus={() => range && onFocus(c.id)}
      onBlur={leave}
    >
      <span className="tables-card__logo">
        {c.image ? <img src={imageSrc(c.image)} alt="" data-testid="tables-logo" /> : <span className="tables-card__initial">{c.name.trim().charAt(0).toUpperCase()}</span>}
      </span>
      <span className="tables-card__info">
        <span className="tables-card__title">
          <strong>{c.name}</strong>
          <small>{popularGameName(c)}</small>
        </span>
        <span className="tables-card__meta">
          <span className="round-pill">{roundLabel(c.round, c.totalRounds)}</span>
          <span className="tables-card__status" data-running={c.timer.status === 'running' || undefined}>
            {statusLabel(c.timer, now)}
          </span>
        </span>
      </span>
      <span className="tables-card__tables">
        {range && c.players !== null ? (
          <>
            <strong>{tablesLabel(range)}</strong>
            <small>
              {playersLabel(c.players)} · {tablesCount(size(range))}
            </small>
          </>
        ) : (
          <small>Sem mesas informadas</small>
        )}
      </span>
    </li>
  )
}

/** How full the store is: a share of the bar for each tournament, in its color, in table order. */
function UsageBar({ total, busy, focusId }: { total: number; busy: readonly BusyTables[]; focusId: string | null }) {
  const parts = [...busy].sort((a, b) => a.first - b.first)
  return (
    <div className="tables-bar" aria-hidden="true">
      {parts.map((b) => (
        <span
          key={b.id}
          className="tables-bar__part"
          data-dim={(focusId !== null && focusId !== b.id) || undefined}
          style={{ '--c': b.color, flexBasis: `${(Math.min(size(b), total) / total) * 100}%` } as CSSProperties}
        />
      ))}
    </div>
  )
}
