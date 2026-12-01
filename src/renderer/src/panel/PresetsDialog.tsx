import { useState, type CSSProperties } from 'react'
import type { PresetInput } from '@shared/commands'
import { formatTime } from '@shared/format'
import type { AppState, Preset } from '@shared/model'
import { DEFAULT_COLOR } from '@shared/palette'
import {
  DEFAULT_ALARM_PLAYS_FINAL,
  DEFAULT_ALARM_PLAYS_TIME_UP,
  DEFAULT_FINAL_MESSAGE,
  DEFAULT_OVERTIME_MS,
  DEFAULT_SOUND
} from '@shared/persistence'
import { dispatch } from '../api'
import { ConfirmDialog, Dialog } from '../components/Dialog'
import { PencilIcon, TrashIcon } from '../components/icons'
import { imageSrc } from '../media'
import { ColorPicker } from './ColorPicker'
import { MediaPicker } from './MediaPicker'
import { TimerConfigFields } from './TimerConfigFields'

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
  volume: 1
}

export function durationLabel(ms: number): string {
  return ms % 60000 === 0 ? `${ms / 60000} min` : formatTime(ms)
}

export function PresetsDialog({ state, onClose }: { state: AppState; onClose: () => void }) {
  const [editing, setEditing] = useState<{ preset: Preset | null } | null>(null)
  const [removing, setRemoving] = useState<Preset | null>(null)

  if (editing) {
    return <PresetForm preset={editing.preset} state={state} onDone={() => setEditing(null)} />
  }

  return (
    <Dialog
      title="Modelos"
      kicker="Jogos, tempos e alarmes"
      onClose={onClose}
      wide
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="btn btn--primary" onClick={() => setEditing({ preset: null })}>
            + Novo modelo
          </button>
        </>
      }
    >
      <p className="dialog__hint">
        Um modelo guarda os valores de um jogo. Ao criar um campeonato, eles vêm preenchidos e podem ser ajustados só para ele.
      </p>
      {state.presets.length === 0 && <p className="empty-hint__text">Nenhum modelo. Crie o primeiro.</p>}
      <ul className="preset-list">
        {state.presets.map((p) => (
          <li key={p.id} className="preset-item" style={{ '--c': p.color } as CSSProperties}>
            <span className="color-dot" />
            {p.image && <img className="badge-image" src={imageSrc(p.image)} alt="" />}
            <span className="preset-item__name">{p.name}</span>
            <span className="preset-item__meta">
              {durationLabel(p.durationMs)} · {p.totalRounds} {p.totalRounds === 1 ? 'rodada' : 'rodadas'}
            </span>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={`Editar ${p.name}`} onClick={() => setEditing({ preset: p })}>
              <PencilIcon />
            </button>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={`Remover ${p.name}`} onClick={() => setRemoving(p)}>
              <TrashIcon />
            </button>
          </li>
        ))}
      </ul>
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
    </Dialog>
  )
}

function PresetForm({ preset, state, onDone }: { preset: Preset | null; state: AppState; onDone: () => void }) {
  const [input, setInput] = useState<PresetInput>(() => {
    if (!preset) return NEW_PRESET
    const { id: _id, ...rest } = preset
    return rest
  })
  const [error, setError] = useState('')
  const set = (patch: Partial<PresetInput>) => {
    setError('')
    setInput((current) => ({ ...current, ...patch }))
  }

  const save = () => {
    const name = input.name.trim()
    if (!name) return setError('Dê um nome ao modelo.')
    if (input.durationMs <= 0) return setError('Defina uma duração maior que zero.')
    const final = { ...input, name }
    if (preset) dispatch({ type: 'preset/update', id: preset.id, patch: final })
    else dispatch({ type: 'preset/create', input: final })
    onDone()
  }

  return (
    <Dialog
      title={preset ? `Editar ${preset.name}` : 'Novo modelo'}
      kicker="Modelo"
      onClose={onDone}
      wide
      actions={
        <>
          <button type="button" className="btn" onClick={onDone}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={save}>
            Salvar modelo
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          Nome
          <input className="input" value={input.name} placeholder="Ex.: LORCANA" autoFocus onChange={(e) => set({ name: e.target.value })} />
        </label>
        <div className="form-row">
          <ColorPicker value={input.color} onChange={(color) => set({ color })} />
          <MediaPicker value={input.image} onChange={(image) => set({ image })} />
        </div>
        <TimerConfigFields value={input} onChange={(config) => set(config)} previewDeviceId={state.settings.panelAudioDeviceId} />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
