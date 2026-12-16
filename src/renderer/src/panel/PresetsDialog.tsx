import { useState, type CSSProperties } from 'react'
import type { PresetInput } from '@shared/commands'
import { formatTime } from '@shared/format'
import type { AppState, Preset } from '@shared/model'
import { DEFAULT_COLOR } from '@shared/palette'
import { NO_PRIZE } from '@shared/prize'
import {
  DEFAULT_ALARM_PLAYS_FINAL,
  DEFAULT_ALARM_PLAYS_TIME_UP,
  DEFAULT_FINAL_MESSAGE,
  DEFAULT_OVERTIME_MS,
  DEFAULT_SOUND
} from '@shared/persistence'
import { dispatch } from '../api'
import { ConfirmDialog } from '../components/Dialog'
import { Frame } from '../components/Frame'
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons'
import { imageSrc } from '../media'
import { PresetForm } from './PresetForm'

const NEW_PRESET: PresetInput = {
  name: '',
  color: DEFAULT_COLOR,
  image: null,
  durationMs: 50 * 60000,
  overtimeEnabled: true,
  overtimeDurationMs: DEFAULT_OVERTIME_MS,
  totalRounds: 4,
  endMessage: 'TEMPO ENCERRADO',
  finalMessage: DEFAULT_FINAL_MESSAGE,
  alarmPlaysTimeUp: DEFAULT_ALARM_PLAYS_TIME_UP,
  alarmPlaysFinal: DEFAULT_ALARM_PLAYS_FINAL,
  sound: DEFAULT_SOUND,
  volume: 1,
  prize: NO_PRIZE
}

const newPreset = ({ settings }: AppState) => ({ ...NEW_PRESET, alarmPlaysTimeUp: settings.alarmPlaysTimeUp, alarmPlaysFinal: settings.alarmPlaysFinal })

export function durationLabel(ms: number): string {
  return ms % 60000 === 0 ? `${ms / 60000} min` : formatTime(ms)
}

/**
 * The models (one per game): each keeps the game's logo, colour, round time, TV messages and
 * alarm, so a new championship comes filled in. Shown as cards; the form opens over them.
 */
export function PresetsDialog({ state, onClose, page = false }: { state: AppState; onClose: () => void; page?: boolean }) {
  const [editing, setEditing] = useState<{ preset: Preset | null } | null>(null)
  const [removing, setRemoving] = useState<Preset | null>(null)

  // As a window, the form takes its place; as a page, it opens over the cards.
  if (editing && !page) {
    return <PresetForm preset={editing.preset} state={state} onDone={() => setEditing(null)} blank={newPreset(state)} />
  }

  const newButton = (
    <button type="button" className="btn btn--primary" aria-label="+ Novo modelo" onClick={() => setEditing({ preset: null })}>
      <PlusIcon />
      Novo modelo
    </button>
  )

  return (
    <Frame
      variant={page ? 'page' : 'dialog'}
      title="Modelos"
      kicker="Jogos, tempos e alarmes"
      subtitle="Cada modelo guarda o jeito de um jogo: logo, cor, tempo da rodada, mensagens da TV e alarme. Um campeonato novo já vem preenchido com ele."
      onClose={onClose}
      wide
      pageActions={newButton}
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
          {newButton}
        </>
      }
    >
      {!page && (
        <p className="dialog__hint">
          Um modelo guarda os valores de um jogo. Ao criar um campeonato, eles vêm preenchidos e podem ser ajustados só para ele.
        </p>
      )}
      {state.presets.length === 0 && <p className="empty-hint__text">Nenhum modelo. Crie o primeiro.</p>}
      <ul className="model-grid">
        {state.presets.map((p) => (
          <li key={p.id} className="model-card" style={{ '--c': p.color } as CSSProperties}>
            <div className="model-card__art">
              {p.image ? <img src={imageSrc(p.image)} alt="" /> : <span className="model-card__initial">{p.name.charAt(0)}</span>}
            </div>
            <div className="model-card__text">
              <strong className="model-card__name">{p.name}</strong>
              <span className="model-card__meta">
                {durationLabel(p.durationMs)} · {p.totalRounds} {p.totalRounds === 1 ? 'rodada' : 'rodadas'}
              </span>
              <span className="model-card__extra">
                {p.overtimeEnabled ? `Tempo extra até ${Math.round(p.overtimeDurationMs / 60000)} min` : 'Tempo extra sem limite'}
              </span>
            </div>
            <div className="model-card__actions">
              <button type="button" className="btn btn--ghost btn--icon" aria-label={`Editar ${p.name}`} title="Editar" onClick={() => setEditing({ preset: p })}>
                <PencilIcon />
              </button>
              <button type="button" className="btn btn--ghost btn--icon" aria-label={`Remover ${p.name}`} title="Remover" onClick={() => setRemoving(p)}>
                <TrashIcon />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {editing && page && <PresetForm preset={editing.preset} state={state} onDone={() => setEditing(null)} blank={newPreset(state)} />}
      {removing && (
        <ConfirmDialog
          title={`Remover ${removing.name}?`}
          confirmLabel="Remover modelo"
          danger
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            dispatch({ type: 'preset/remove', id: removing.id })
            setRemoving(null)
          }}
        >
          Os campeonatos já criados com este modelo continuam como estão.
        </ConfirmDialog>
      )}
    </Frame>
  )
}
