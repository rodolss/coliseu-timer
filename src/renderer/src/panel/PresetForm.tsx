import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { PresetInput } from '@shared/commands'
import { turnsInMessage, type FormatRule } from '@shared/format-rules'
import { gameOf } from '@shared/game-formats'
import type { AppState, Preset, SoundRef } from '@shared/model'
import { api, dispatch } from '../api'
import { AlarmPlayer } from '../audio/AlarmPlayer'
import { BUILTIN_SOUNDS } from '../audio/synth'
import { Dialog } from '../components/Dialog'
import { toast } from '../components/toast'
import { ColorPicker } from './ColorPicker'
import { FormatRulesEditor } from './FormatRulesEditor'
import { LogoPicker } from './LogoPicker'
import { PrizeFields } from './PrizeFields'
import '../styles/format-rules.css'

const soundKey = (sound: SoundRef) => (sound.kind === 'builtin' ? `builtin:${sound.id}` : 'file')
/** Alarm plays the organizer typed, kept between 0 and 10. */
const plays = (raw: string) => Math.max(0, Math.min(10, Math.floor(Number(raw)) || 0))

/**
 * A model (one per game), in three parts: who it is (logo, name, colour, rounds), its formats and
 * their times (the first line is the model's own, for a championship without a format), and what
 * the TV says and plays at the end.
 */
export function PresetForm({ preset, state, onDone, blank }: { preset: Preset | null; state: AppState; onDone: () => void; blank: PresetInput }) {
  // What the model was when the editor opened: leaving with changes asks first.
  const [initial] = useState<PresetInput>(() => {
    if (!preset) return blank
    const { id: _id, ...rest } = preset
    return rest
  })
  const [leaving, setLeaving] = useState(false)
  const [input, setInput] = useState<PresetInput>(() => {
    if (!preset) return blank
    const { id: _id, ...rest } = preset
    return rest
  })
  const [error, setError] = useState('')
  const set = (patch: Partial<PresetInput>) => {
    setError('')
    setInput((current) => ({ ...current, ...patch }))
  }
  const player = useRef<AlarmPlayer | null>(null)
  useEffect(() => () => player.current?.dispose(), [])

  const changed = JSON.stringify(input) !== JSON.stringify(initial)
  /** X, Esc, a click outside or Cancelar: with unsaved changes, ask to save or discard them. */
  const requestClose = () => (changed ? setLeaving(true) : onDone())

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

  // The model's own times, as the first line of the formats table.
  const fallback: FormatRule = {
    minutes: Math.max(1, Math.round(input.durationMs / 60000)),
    overtimeMinutes: input.overtimeEnabled ? Math.round(input.overtimeDurationMs / 60000) : null,
    endMessage: input.endMessage,
    // A model keeps no count of its own: it is the one its TV message speaks of.
    extraTurns: turnsInMessage(input.endMessage)
  }
  const setFallback = (rule: FormatRule) =>
    set({
      durationMs: rule.minutes * 60000,
      overtimeEnabled: rule.overtimeMinutes !== null,
      overtimeDurationMs: (rule.overtimeMinutes ?? Math.round(input.overtimeDurationMs / 60000)) * 60000,
      endMessage: rule.endMessage
    })

  const uploadSound = async () => {
    const picked = await api().pickMedia('sound')
    if (picked) set({ sound: { kind: 'file', file: picked.file, label: picked.label } })
  }
  const preview = () => {
    player.current ??= new AlarmPlayer()
    player.current.preview(input.sound, input.volume, state.settings.panelAudioDeviceId)
  }

  return (
    <Dialog
      title={preset ? `Editar ${preset.name}` : 'Novo modelo'}
      kicker="Modelo"
      onClose={requestClose}
      wide
      className="dialog--model"
      actions={
        <>
          <button type="button" className="btn" onClick={requestClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={save}>
            Salvar modelo
          </button>
        </>
      }
    >
      <div className="model-form">
        {/* Who the model is: one band with its logo, name, colour and rounds. */}
        <section className="model-id" style={{ '--c': input.color } as CSSProperties}>
          <LogoPicker value={input.image} onChange={(image) => set({ image })} initial={input.name.charAt(0)} color={input.color} />
          <div className="model-id__fields">
            <div className="model-id__row">
              <label className="field model-id__name">
                Nome
                <input className="input" value={input.name} placeholder="Ex.: LORCANA" autoFocus={!preset} onChange={(e) => set({ name: e.target.value })} />
              </label>
              <label className="field model-id__rounds">
                Rodadas
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={99}
                  aria-label="Número de rodadas"
                  value={input.totalRounds}
                  onChange={(e) => set({ totalRounds: Math.max(1, Math.min(99, Math.floor(Number(e.target.value)) || 1)) })}
                />
              </label>
            </div>
            <ColorPicker value={input.color} onChange={(color) => set({ color })} />
          </div>
        </section>

        <section className="model-section">
          <header className="model-section__head">
            <h3>Formatos e tempos</h3>
            <p>Escolhido o formato num campeonato ou no calendário, ele já vem com estes tempos. Os formatos são salvos na hora.</p>
          </header>
          <FormatRulesEditor state={state} game={gameOf(input)} fallback={fallback} onFallbackChange={setFallback} />
        </section>

        <section className="model-section">
          <header className="model-section__head">
            <h3>Premiação</h3>
            <p>Calculada sozinha quando você informa os jogadores ao começar o torneio. Dá para ajustar em cada torneio.</p>
          </header>
          <PrizeFields value={input.prize} onChange={(prize) => set({ prize })} players={16} example />
        </section>

        <section className="model-section">
          <header className="model-section__head">
            <h3>Na TV e no alarme</h3>
          </header>
          <div className="model-tv">
            <label className="field model-tv__message">
              Mensagem dos resultados
              <input
                className="input"
                aria-label="Mensagem dos resultados"
                value={input.finalMessage}
                placeholder="Ex.: REPORTEM OS RESULTADOS"
                onChange={(e) => set({ finalMessage: e.target.value })}
              />
              <small className="field-hint">Aparece na TV quando o tempo (e o tempo extra) termina.</small>
            </label>
            <div className="model-tv__sound">
              <label className="field">
                Som do alarme
                <select
                  className="select"
                  value={soundKey(input.sound)}
                  onChange={(e) => e.target.value.startsWith('builtin:') && set({ sound: { kind: 'builtin', id: e.target.value.slice(8) as never } })}
                >
                  {BUILTIN_SOUNDS.map((b) => (
                    <option key={b.id} value={`builtin:${b.id}`}>
                      {b.label}
                    </option>
                  ))}
                  {input.sound.kind === 'file' && <option value="file">Arquivo: {input.sound.label}</option>}
                </select>
              </label>
              <button type="button" className="btn btn--sm" onClick={preview}>
                Testar
              </button>
              <button type="button" className="btn btn--sm btn--ghost" onClick={() => void uploadSound()}>
                Enviar .mp3…
              </button>
            </div>
            <label className="field model-tv__volume">
              Volume: {Math.round(input.volume * 100)}%
              <input className="range" type="range" min={0} max={100} value={Math.round(input.volume * 100)} onChange={(e) => set({ volume: Number(e.target.value) / 100 })} />
            </label>
            <div className="model-tv__plays">
              <label className="field">
                Toques ao fim do tempo
                <input className="input" type="number" min={0} max={10} value={input.alarmPlaysTimeUp} onChange={(e) => set({ alarmPlaysTimeUp: plays(e.target.value) })} />
              </label>
              {input.overtimeEnabled && (
                <label className="field">
                  Toques ao fim do tempo extra
                  <input className="input" type="number" min={0} max={10} value={input.alarmPlaysFinal} onChange={(e) => set({ alarmPlaysFinal: plays(e.target.value) })} />
                </label>
              )}
            </div>
          </div>
        </section>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {leaving && (
        <Dialog
          title="Salvar as alterações?"
          kicker={input.name.trim() || 'Modelo'}
          onClose={() => setLeaving(false)}
          actions={
            <>
              <button type="button" className="btn dialog__actions-left" onClick={() => setLeaving(false)}>
                Continuar editando
              </button>
              <button type="button" className="btn btn--danger-quiet" onClick={onDone}>
                Descartar
              </button>
              <button
                type="button"
                className="btn btn--primary"
                autoFocus
                onClick={() => {
                  setLeaving(false)
                  save()
                }}
              >
                Salvar
              </button>
            </>
          }
        >
          Este modelo tem alterações que ainda não foram salvas. Os tempos dos formatos já ficam salvos sozinhos e não se perdem.
        </Dialog>
      )}
    </Dialog>
  )
}
