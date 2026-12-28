import { useState } from 'react'
import { GAME_LOGOS } from '@shared/game-logos'
import { playersLabel } from '@shared/format'
import { formatDuration } from '@shared/history'
import type { AppState, TournamentRecord } from '@shared/model'
import { dispatch } from '../api'
import { ConfirmDialog } from '../components/Dialog'
import { TrashIcon } from '../components/icons'
import { toast } from '../components/toast'
import { RosterDialog } from './RosterDialog'

const gameLabel = (game: string | null) => GAME_LOGOS.find((g) => g.id === game)?.label ?? 'Outro jogo'
const date = (ms: number) => new Date(ms).toLocaleDateString('pt-BR')
const time = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/**
 * Every ended tournament. The forecast of the live screen learns from this list, so a test or a
 * mistake can be deleted.
 */
export function TournamentHistory({ state, now }: { state: AppState; now: number }) {
  const [game, setGame] = useState<string | null | 'all'>('all')
  const [removing, setRemoving] = useState<TournamentRecord | null>(null)
  const [listing, setListing] = useState<string | null>(null)
  const games = [...new Set(state.history.map((r) => r.game))]
  const rows = state.history
    .filter((r) => game === 'all' || r.game === game)
    .slice()
    .sort((a, b) => b.endedAt - a.endedAt)

  return (
    <>
      {state.history.length === 0 ? (
        <div className="empty-state">
          <h3>Nenhum torneio encerrado ainda</h3>
          <p>Eles entram aqui ao clicar em “Encerrar torneio”. Com alguns torneios, o programa passa a prever quando cada um termina.</p>
        </div>
      ) : (
        <section className="panel-box" aria-label="Torneios encerrados">
          <div className="panel-box__head">
            <h2 className="panel-box__title">Torneios</h2>
            <div className="segmented" role="radiogroup" aria-label="Filtrar por jogo">
              <button type="button" role="radio" aria-checked={game === 'all'} onClick={() => setGame('all')}>
                Todos
              </button>
              {games.map((g) => (
                <button key={g} type="button" role="radio" aria-checked={game === g} onClick={() => setGame(g)}>
                  {gameLabel(g)}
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
    </>
  )
}
