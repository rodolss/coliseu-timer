import type { CSSProperties } from 'react'
import { storeLayout, type BusyTables, type TableRange } from '@shared/tables'

interface Props {
  /** The store's tables (from its capacity). */
  total: number
  /** Tables the tournaments are using, in their colors. */
  busy: readonly BusyTables[]
  /** The tables of the tournament being started, if any. */
  range?: TableRange | null
  /** Clicking a table picks it as the first one; without it the map is only to look at. */
  onPick?: (table: number) => void
  /** The key under the map ("Este torneio", "Outros torneios", "Livres"). */
  legend?: boolean
  /** A tournament pointed at: its tables light up and the rest dim. */
  focusId?: string | null
}

/** Past this many tables the map would be a wall of squares: the text says it all. */
const MAP_MOST = 160

/**
 * The store's floor: its long tables from left to right, each with its tournament tables from the
 * bottom up and a seat on each side of them. It shows the tables of the tournament being started,
 * the ones the tournaments are using (in their colors; striped where two share them), and any past
 * the store's last one.
 */
export function TableMap({ total, busy, range = null, onPick, legend = true, focusId = null }: Props) {
  const shown = Math.max(total, range?.last ?? 0, ...busy.map((b) => b.last))
  if (shown > MAP_MOST) return null
  const owners = (n: number) => busy.filter((b) => n >= b.first && n <= b.last)
  return (
    <div className="table-map">
      <div className="table-map__floor" role="group" aria-label="Mesas da loja" aria-hidden={onPick ? undefined : true}>
        {storeLayout(shown).map((longTable) => (
          <div key={longTable[0]} className="table-map__long" data-testid="store-table">
            {longTable.map((n) => {
              const using = owners(n)
              const mine = range !== null && n >= range.first && n <= range.last
              const taken = mine || using.length > 0
              const state = !taken ? (n > total ? 'outside' : 'free') : n > total ? 'over' : mine ? (using.length ? 'clash' : 'mine') : using.length > 1 ? 'clash' : 'busy'
              const title = using.length ? `Mesa ${n} · ${using.map((b) => b.name).join(', ')}` : `Mesa ${n}`
              const focused = focusId !== null && using.some((b) => b.id === focusId)
              const focus = focusId === null ? {} : focused ? { 'data-focus': true } : { 'data-dim': true }
              const style = using.length ? ({ '--c': (using.find((b) => b.id === focusId) ?? using[0]!).color } as CSSProperties) : undefined
              const content = (
                <>
                  <span className="table-map__seat" aria-hidden="true" />
                  <span className="table-map__num">{n}</span>
                  <span className="table-map__seat" aria-hidden="true" />
                </>
              )
              return onPick ? (
                <button
                  key={n}
                  type="button"
                  className="table-map__table"
                  data-state={state}
                  data-first={range?.first === n || undefined}
                  aria-label={`Começar na mesa ${n}`}
                  title={title}
                  style={style}
                  onClick={() => onPick(n)}
                >
                  {content}
                </button>
              ) : (
                <span key={n} className="table-map__table" data-state={state} title={title} style={style} {...focus}>
                  {content}
                </span>
              )
            })}
          </div>
        ))}
      </div>
      {legend && (
        <p className="table-map__legend" aria-hidden="true">
          <span data-state="mine">Este torneio</span>
          {busy.length > 0 && <span data-state="busy">Outros torneios</span>}
          <span data-state="free">Livres</span>
        </p>
      )}
    </div>
  )
}
