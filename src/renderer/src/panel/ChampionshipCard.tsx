import { useEffect, useState, type CSSProperties } from 'react'
import { formatClock, formatTime, isLastRoundOver, roundLabel, visualState } from '@shared/format'
import { formatDuration, type Forecast } from '@shared/history'
import type { Championship } from '@shared/model'
import { dispatch } from '../api'
import { ConfirmDialog } from '../components/Dialog'
import { PencilIcon, TrashIcon } from '../components/icons'
import { TimerFace } from '../components/TimerFace'
import type { AlarmProgress } from '../audio/AlarmPlayer'
import { mediaSrc } from '../media'
import { SnapshotDialog } from './SnapshotDialog'
import { TimerControls } from './TimerControls'
import { DRAG_TYPE } from './TvCard'

interface Props {
  championship: Championship
  now: number
  tvNames: string[]
  onEdit: () => void
  /** The alarm sounding for this championship now, if any (which play of how many). */
  alarm?: AlarmProgress | null
  /** When the tournament should end, if it is still on. */
  forecast?: Forecast | null
  /** A calendar tournament in check-in: it may not start before this time. */
  startLockedUntil?: number | null
  /** When it came from the calendar: which day (e.g. "domingo, 29/11 às 16:55"). */
  calendarDay?: string | null
  /** The link used when this championship has none of its own (the event's, else the store's). */
  checkinFallback?: string | null
}

export function ChampionshipCard({
  championship: c,
  now,
  tvNames,
  onEdit,
  alarm = null,
  forecast = null,
  startLockedUntil = null,
  calendarDay = null,
  checkinFallback = null
}: Props) {
  const [checkinUrl, setCheckinUrl] = useState(c.checkinUrl ?? '')
  useEffect(() => setCheckinUrl(c.checkinUrl ?? ''), [c.checkinUrl])
  const saveCheckinUrl = () => {
    if (checkinUrl.trim() !== (c.checkinUrl ?? '')) dispatch({ type: 'championship/setCheckinUrl', id: c.id, url: checkinUrl })
  }
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(c.name)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [picking, setPicking] = useState(false)

  const save = () => {
    const name = draft.trim()
    if (name && name !== c.name) dispatch({ type: 'championship/update', id: c.id, patch: { name } })
    setEditing(false)
  }

  return (
    <article
      className="champ-card"
      data-state={visualState(c.timer, now)}
      style={{ '--c': c.color } as CSSProperties}
      draggable={!editing}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, c.id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
    >
      <header className="champ-card__head">
        <span className="color-dot" />
        {editing ? (
          <input
            className="input champ-card__name-input"
            aria-label="Nome do campeonato"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save()
              if (e.key === 'Escape') setEditing(false)
            }}
          />
        ) : (
          <button
            type="button"
            className="champ-card__name"
            aria-label={`Renomear ${c.name}`}
            title="Clique para renomear"
            onClick={() => {
              setDraft(c.name)
              setEditing(true)
            }}
          >
            {c.name}
          </button>
        )}
        <button type="button" className="btn btn--ghost btn--icon" aria-label={`Editar ${c.name}`} title="Editar" onClick={onEdit}>
          <PencilIcon />
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--icon"
          aria-label={`Remover ${c.name}`}
          title="Remover"
          onClick={() => setConfirmRemove(true)}
        >
          <TrashIcon />
        </button>
      </header>

      <div className="champ-card__meta">
        <span className="round-pill">{roundLabel(c.round, c.totalRounds)}</span>
        <span className={`champ-card__tvs${tvNames.length ? '' : ' champ-card__tvs--none'}`}>
          {tvNames.length ? tvNames.join(' · ') : 'Fora das TVs'}
        </span>
        {alarm && (
          <span className={`alarm-count${alarm.done ? ' alarm-count--done' : ''}`} role="status">
            {alarm.done ? `Alarme tocou ${alarm.played} de ${alarm.plays}` : `Alarme tocando: ${alarm.played} de ${alarm.plays}`}
          </span>
        )}
      </div>

      {c.ended ? (
        <div className="champ-card__ended">
          <strong>Torneio encerrado</strong>
          {c.startedAt !== null && c.endedAt !== null && <span className="champ-card__duration">Duração: {formatDuration(c.endedAt - c.startedAt)}</span>}
          <span>A TV mostra que acabou. Compartilhe o resultado ou os créditos abaixo.</span>
        </div>
      ) : (
        <>
          <TimerFace championship={c} now={now} size="card" />
          <TimerControls championship={c} now={now} lockedUntil={startLockedUntil} />
          {forecast && (
            <p className="champ-card__forecast" data-testid="forecast">
              Término previsto ~{formatClock(forecast.at)} · {basisLabel(forecast)}
            </p>
          )}
          {/* A calendar tournament's own check-in link (a QR code on the TVs), until it starts:
              each week of a weekly tournament gets its own. */}
          {c.startedAt === null && !c.ended && (
            <label className="champ-card__checkin">
              <span>Link do check-in</span>
              <input
                className="input"
                aria-label="Link do check-in"
                inputMode="url"
                value={checkinUrl}
                placeholder={checkinFallback ? `vazio = ${checkinFallback}` : 'Cole o link deste torneio (vira QR code nas TVs)'}
                onChange={(e) => setCheckinUrl(e.target.value)}
                onBlur={saveCheckinUrl}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveCheckinUrl()
                }}
              />
            </label>
          )}
        </>
      )}

      {isLastRoundOver(c, now) && (
        <div className="last-round" role="group" aria-label="Última rodada concluída">
          <span className="last-round__title">Última rodada concluída</span>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => dispatch({ type: 'championship/end', id: c.id })}>
            Encerrar torneio
          </button>
          <button type="button" className="btn btn--sm" onClick={() => dispatch({ type: 'championship/nextRound', id: c.id })}>
            Mais uma rodada
          </button>
        </div>
      )}

      <div className="champ-card__print">
        {c.liveWindow ? (
          <>
            <span className="champ-card__print-label">● Janela ao vivo na TV</span>
            <button type="button" className="btn btn--sm" onClick={() => setPicking(true)}>
              Trocar Conteúdo
            </button>
            <button type="button" className="link-danger" title="Tirar o conteúdo da TV" onClick={() => dispatch({ type: 'championship/setLive', id: c.id, source: null })}>
              Remover
            </button>
          </>
        ) : c.snapshot ? (
          <>
            <img className="champ-card__print-thumb" src={mediaSrc(c.snapshot)} alt="Print na TV" />
            <span className="champ-card__print-label">
              {c.snapshotUntil !== null && `sai em ${formatTime(Math.max(0, c.snapshotUntil - now))}`}
            </span>
            <button type="button" className="btn btn--sm" onClick={() => setPicking(true)}>
              Trocar Conteúdo
            </button>
            <button type="button" className="link-danger" title="Tirar o conteúdo da TV" onClick={() => dispatch({ type: 'championship/setSnapshot', id: c.id, file: null })}>
              Remover
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--sm" onClick={() => setPicking(true)}>
            Compartilhar Conteúdo
          </button>
        )}
      </div>
      {picking && <SnapshotDialog championship={c} onClose={() => setPicking(false)} />}

      {confirmRemove && (
        <ConfirmDialog
          title={`Remover ${c.name}?`}
          confirmLabel="Remover campeonato"
          danger
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => {
            dispatch({ type: 'championship/remove', id: c.id })
            setConfirmRemove(false)
          }}
        >
          O campeonato e o tempo dele serão apagados e ele sairá de todas as TVs.
          {calendarDay && (
            <>
              {' '}
              Este campeonato vem do Calendário ({calendarDay}). Removê-lo cancela o torneio desse dia: ele sai do telão
              e não é criado de novo. Os outros dias do calendário continuam iguais.
            </>
          )}
        </ConfirmDialog>
      )}
    </article>
  )
}

function basisLabel({ basis }: Forecast): string {
  if (basis.kind === 'preset') return 'pelo tempo configurado'
  const n = `${basis.count} ${basis.count === 1 ? 'torneio' : 'torneios'}`
  return basis.kind === 'format' ? `média de ${n}` : `média de ${n} do jogo`
}
