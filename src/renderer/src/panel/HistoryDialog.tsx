import { playersLabel } from '@shared/format'
import { formatDuration } from '@shared/history'
import { GAME_LOGOS } from '@shared/game-logos'
import type { TournamentRecord } from '@shared/model'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { TrashIcon } from '../components/icons'

const gameLabel = (game: string | null) => GAME_LOGOS.find((g) => g.id === game)?.label ?? 'Outro jogo'
const date = (ms: number) => new Date(ms).toLocaleDateString('pt-BR')
const time = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Ended tournaments, used to forecast when the next ones end. A test or a mistake can be deleted. */
export function HistoryDialog({ history, onClose }: { history: TournamentRecord[]; onClose: () => void }) {
  const rows = history.slice().sort((a, b) => b.endedAt - a.endedAt)
  return (
    <Dialog
      title="Histórico de torneios"
      kicker="Base da previsão de término"
      onClose={onClose}
      wide
      actions={
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <p className="field-hint">
        A previsão usa a média por rodada dos últimos 10 torneios do mesmo formato (ou do mesmo jogo). Exclua torneios de teste ou fora do
        normal para não atrapalhar a média.
      </p>
      {rows.length === 0 ? (
        <p className="empty-hint__text">Nenhum torneio encerrado ainda. Eles entram aqui ao clicar em “Encerrar torneio”.</p>
      ) : (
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
              <button
                type="button"
                className="btn btn--ghost btn--icon"
                aria-label={`Excluir ${r.name} de ${date(r.endedAt)}`}
                title="Excluir do histórico"
                onClick={() => dispatch({ type: 'history/remove', id: r.id })}
              >
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
