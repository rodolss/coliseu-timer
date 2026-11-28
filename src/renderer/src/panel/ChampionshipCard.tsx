import { useState, type CSSProperties } from 'react'
import { roundLabel, visualState } from '@shared/format'
import type { Championship } from '@shared/model'
import { dispatch } from '../api'
import { ConfirmDialog } from '../components/Dialog'
import { PencilIcon, TrashIcon } from '../components/icons'
import { TimerFace } from '../components/TimerFace'
import { mediaSrc } from '../media'
import { TimerControls } from './TimerControls'
import { DRAG_TYPE } from './TvCard'

interface Props {
  championship: Championship
  now: number
  tvNames: string[]
  onEdit: () => void
}

export function ChampionshipCard({ championship: c, now, tvNames, onEdit }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(c.name)
  const [confirmRemove, setConfirmRemove] = useState(false)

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
        {c.image && <img className="badge-image" src={mediaSrc(c.image)} alt="" />}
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
      </div>

      <TimerFace championship={c} now={now} size="card" />
      <TimerControls championship={c} />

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
        </ConfirmDialog>
      )}
    </article>
  )
}
