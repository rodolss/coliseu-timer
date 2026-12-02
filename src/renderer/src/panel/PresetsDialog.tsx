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
import { Frame } from '../components/Frame'
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons'
import { toast } from '../components/toast'
import { imageSrc } from '../media'
import { ColorPicker } from './ColorPicker'
import { MediaPicker } from './MediaPicker'
import { TimerConfigFields } from './TimerConfigFields'
import { FormBlock } from './TournamentParts'
import { FormatRulesEditor } from './FormatRulesEditor'
import '../styles/format-rules.css'
import { gameOf } from '@shared/game-formats'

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

/**
 * The models (one per game): each keeps the game's logo, colour, round time, TV messages and
 * alarm, so a new championship comes filled in. Shown as cards; the form opens over them.
 */
export function PresetsDialog({ state, onClose, page = false }: { state: AppState; onClose: () => void; page?: boolean }) {
  const [editing, setEditing] = useState<{ preset: Preset | null } | null>(null)
  const [removing, setRemoving] = useState<Preset | null>(null)

  // As a window, the form takes its place; as a page, it opens over the cards.
  if (editing && !page) {
    return <PresetForm preset={editing.preset} state={state} onDone={() => setEditing(null)} />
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
      {editing && page && <PresetForm preset={editing.preset} state={state} onDone={() => setEditing(null)} />}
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
    toast(preset ? `Modelo ${name} salvo` : `Modelo ${name} criado`)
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
        <FormBlock step={1} title="Jogo">
          <label className="field">
            Nome
            <input className="input" value={input.name} placeholder="Ex.: LORCANA" autoFocus onChange={(e) => set({ name: e.target.value })} />
          </label>
          <div className="form-row">
            <ColorPicker value={input.color} onChange={(color) => set({ color })} />
            <MediaPicker value={input.image} onChange={(image) => set({ image })} />
          </div>
        </FormBlock>
        <FormBlock step={2} title="Tempo padrão, mensagens da TV e alarme">
          <p className="field-hint">Valem quando o campeonato não tem formato escolhido. Cada formato tem os seus tempos, logo abaixo.</p>
          <TimerConfigFields value={input} onChange={(config) => set(config)} previewDeviceId={state.settings.panelAudioDeviceId} />
        </FormBlock>
        <FormBlock step={3} title="Formatos e tempos">
          <p className="field-hint">
            Ao escolher o formato num campeonato ou no calendário, ele já vem com estes tempos. Os oficiais seguem as regras de cada
            editora; mude o que quiser (é salvo na hora) e volte ao oficial quando precisar.
          </p>
          <FormatRulesEditor
            state={state}
            game={gameOf(input)}
            fallback={{
              minutes: Math.max(1, Math.round(input.durationMs / 60000)),
              overtimeMinutes: input.overtimeEnabled ? Math.round(input.overtimeDurationMs / 60000) : null,
              endMessage: input.endMessage
            }}
          />
        </FormBlock>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
