import { RosterDialog } from './RosterDialog'
import { useState } from 'react'
import { GAME_LOGOS } from '@shared/game-logos'
import { playersLabel } from '@shared/format'
import { formatDuration } from '@shared/history'
import type { AppState, TournamentRecord } from '@shared/model'
import { dispatch } from '../api'
import { ConfirmDialog } from '../components/Dialog'
import { TrashIcon } from '../components/icons'
import { Page } from '../components/Page'
import { toast } from '../components/toast'

const gameLabel = (game: string | null) => GAME_LOGOS.find((g) => g.id === game)?.label ?? 'Outro jogo'
const date = (ms: number) => new Date(ms).toLocaleDateString('pt-BR')
const time = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0)

interface GameStats {
  game: string | null
  label: string
  count: number
  averageMs: number
}

/** The store's tournaments in numbers: how many, how long, which games. */
export function historyStats(history: TournamentRecord[], now: number) {
  const nowDate = new Date(now)
  const thisMonth = history.filter((r) => {
    const d = new Date(r.endedAt)
    return d.getFullYear() === nowDate.getFullYear() && d.getMonth() === nowDate.getMonth()
  })
  const byGame = new Map<string | null, TournamentRecord[]>()
  for (const r of history) byGame.set(r.game, [...(byGame.get(r.game) ?? []), r])
  const games: GameStats[] = [...byGame.entries()]
    .map(([game, list]) => ({ game, label: gameLabel(game), count: list.length, averageMs: average(list.map((r) => r.durationMs)) }))
    .sort((a, b) => b.count - a.count)
  return {
    total: history.length,
    thisMonth: thisMonth.length,
    averageMs: average(history.map((r) => r.durationMs)),
    top: games[0] ?? null,
    games
  }
}

/**
 * Histórico: every ended tournament, with the numbers a store owner asks about (how many this
 * month, how long they take, which games). The forecast of the live screen learns from this list,
 * so a test or a mistake can be deleted.
 */
export function HistoryPage({ state, now }: { state: AppState; now: number }) {
  const [game, setGame] = useState<string | null | 'all'>('all')
  const [removing, setRemoving] = useState<TournamentRecord | null>(null)
  const [listing, setListing] = useState<string | null>(null)
  const stats = historyStats(state.history, now)
  const rows = state.history
    .filter((r) => game === 'all' || r.game === game)
    .slice()
    .sort((a, b) => b.endedAt - a.endedAt)
  const maxCount = Math.max(1, ...stats.games.map((g) => g.count))

  return (
    <Page
      title="Histórico"
      subtitle="Os torneios encerrados da loja. A previsão de término do Ao vivo aprende com esta lista."
      className="page--history"
    >
      {stats.total === 0 ? (
        <div className="empty-state">
          <h3>Nenhum torneio encerrado ainda</h3>
          <p>Eles entram aqui ao clicar em “Encerrar torneio”. Com alguns torneios, o programa passa a prever quando cada um termina.</p>
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat">
              <span className="stat__label">Torneios encerrados</span>
              <strong className="stat__value">{stats.total}</strong>
            </div>
            <div className="stat">
              <span className="stat__label">Este mês</span>
              <strong className="stat__value">{stats.thisMonth}</strong>
            </div>
            <div className="stat">
              <span className="stat__label">Duração média</span>
              <strong className="stat__value">{formatDuration(stats.averageMs)}</strong>
            </div>
            <div className="stat">
              <span className="stat__label">Jogo mais jogado</span>
              <strong className="stat__value stat__value--text">{stats.top?.label ?? '—'}</strong>
            </div>
          </div>

          <div className="history-layout">
            <section className="panel-box" aria-label="Por jogo">
              <h2 className="panel-box__title">Por jogo</h2>
              <ul className="bars">
                {stats.games.map((g) => (
                  <li key={g.label} className="bars__row">
                    <span className="bars__label">{g.label}</span>
                    <span className="bars__track">
                      <span className="bars__fill" style={{ width: `${(g.count / maxCount) * 100}%` }} />
                    </span>
                    <span className="bars__value">
                      {g.count} · {formatDuration(g.averageMs)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel-box" aria-label="Torneios encerrados">
              <div className="panel-box__head">
                <h2 className="panel-box__title">Torneios</h2>
                <div className="segmented" role="radiogroup" aria-label="Filtrar por jogo">
                  <button type="button" role="radio" aria-checked={game === 'all'} onClick={() => setGame('all')}>
                    Todos
                  </button>
                  {stats.games.map((g) => (
                    <button key={g.label} type="button" role="radio" aria-checked={game === g.game} onClick={() => setGame(g.game)}>
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="history">
                {rows.map((r) => (
                  <li key={r.id} className="history__row" data-testid="history-row">
                    <span className="history__date">
                      {date(r.endedAt)} · {time(r.startedAt)}–{time(r.endedAt)}
                    </span>
                    <span className="history__name">
                      {gameLabel(r.game)} · {r.name}
                    </span>
                    <span className="history__rounds">
                      {r.rounds} {r.rounds === 1 ? 'rodada' : 'rodadas'}
                      {r.players !== null && ` · ${playersLabel(r.players)}`}
                    </span>
                    <strong className="history__duration">{formatDuration(r.durationMs)}</strong>
                    {r.rosterId && (
                      <button type="button" className="link-btn" aria-label={`Inscritos de ${r.name} de ${date(r.endedAt)}`} onClick={() => setListing(r.rosterId!)}>
                        Inscritos
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      aria-label={`Excluir ${r.name} de ${date(r.endedAt)}`}
                      title="Excluir do histórico"
                      onClick={() => setRemoving(r)}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
      {listing && <RosterDialog id={listing} state={state} now={now} onClose={() => setListing(null)} />}
      {removing && (
        <ConfirmDialog
          title={`Excluir ${removing.name} do histórico?`}
          confirmLabel="Excluir"
          danger
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            dispatch({ type: 'history/remove', id: removing.id })
            setRemoving(null)
            toast('Torneio excluído do histórico')
          }}
        >
          Use para tirar torneios de teste ou fora do normal: eles deixam de contar na previsão de término.
        </ConfirmDialog>
      )}
    </Page>
  )
}
