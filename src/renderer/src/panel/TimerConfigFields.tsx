import { useEffect, useRef } from 'react'
import type { SoundRef, TimerConfig } from '@shared/model'
import { api } from '../api'
import { AlarmPlayer } from '../audio/AlarmPlayer'
import { BUILTIN_SOUNDS } from '../audio/synth'

const DURATION_SHORTCUTS = [5, 10, 30, 50]
const OVERTIME_SHORTCUTS = [1, 3, 5, 10]

interface Props {
  value: TimerConfig
  onChange: (next: TimerConfig) => void
  /** Output used by "Testar som" (the notebook's). */
  previewDeviceId?: string
  /**
   * Also show what belongs to the game: TV messages and the alarm (sound, volume, plays).
   * Presets set these; a championship takes them from its preset.
   */
  gameSettings?: boolean
}

const num = (raw: string): number => {
  const n = Math.floor(Number(raw))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Alarm play count typed by the operator, kept between 0 and 10. */
const plays = (raw: string): number => Math.min(10, num(raw))

function soundKey(sound: SoundRef): string {
  return sound.kind === 'builtin' ? `builtin:${sound.id}` : 'file'
}

export function TimerConfigFields({ value, onChange, previewDeviceId = '', gameSettings = true }: Props) {
  const playerRef = useRef<AlarmPlayer | null>(null)
  useEffect(() => () => playerRef.current?.dispose(), [])

  const set = (patch: Partial<TimerConfig>) => onChange({ ...value, ...patch })
  const totalSeconds = Math.round(value.durationMs / 1000)
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  const setDuration = (hh: number, mm: number, ss: number) => set({ durationMs: (hh * 3600 + mm * 60 + ss) * 1000 })
  const overtimeMinutes = Math.round(value.overtimeDurationMs / 60000)

  const chooseSound = (key: string) => {
    if (key.startsWith('builtin:')) set({ sound: { kind: 'builtin', id: key.slice(8) as never } })
  }
  const uploadSound = async () => {
    const picked = await api().pickMedia('sound')
    if (picked) set({ sound: { kind: 'file', file: picked.file, label: picked.label } })
  }
  const preview = () => {
    playerRef.current ??= new AlarmPlayer()
    playerRef.current.preview(value.sound, value.volume, previewDeviceId)
  }

  return (
    <div className="config-fields">
      <fieldset className="fieldset">
        <legend>Duração da rodada</legend>
        <div className="duration-row">
          <label className="field">
            Horas
            <input className="input" type="number" min={0} max={23} value={h} onChange={(e) => setDuration(num(e.target.value), m, s)} />
          </label>
          <label className="field">
            Minutos
            <input className="input" type="number" min={0} max={59} value={m} onChange={(e) => setDuration(h, num(e.target.value), s)} />
          </label>
          <label className="field">
            Segundos
            <input className="input" type="number" min={0} max={59} value={s} onChange={(e) => setDuration(h, m, num(e.target.value))} />
          </label>
        </div>
        <div className="chip-row" aria-label="Durações rápidas">
          {DURATION_SHORTCUTS.map((min) => (
            <button
              key={min}
              type="button"
              className={`chip${value.durationMs === min * 60000 ? ' is-active' : ''}`}
              onClick={() => set({ durationMs: min * 60000 })}
            >
              {min} min
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="fieldset">
        <legend>Tempo extra</legend>
        <label className="check">
          <input type="checkbox" checked={value.overtimeEnabled} onChange={(e) => set({ overtimeEnabled: e.target.checked })} />
          Permitir tempo extra negativo (Overtime)
        </label>
        {value.overtimeEnabled && (
          <div className="overtime-row">
            <label className="field">
              Limite do tempo extra (min)
              <input
                className="input"
                type="number"
                min={1}
                max={60}
                value={overtimeMinutes}
                onChange={(e) => set({ overtimeDurationMs: num(e.target.value) * 60000 })}
              />
            </label>
            <div className="chip-row" aria-label="Limites rápidos de tempo extra">
              {OVERTIME_SHORTCUTS.map((min) => (
                <button
                  key={min}
                  type="button"
                  className={`chip${overtimeMinutes === min ? ' is-active' : ''}`}
                  onClick={() => set({ overtimeDurationMs: min * 60000 })}
                >
                  +{min} min
                </button>
              ))}
            </div>
          </div>
        )}
        {!value.overtimeEnabled && (
          <p className="field-hint">
            Sem tempo extra: ao zerar, o relógio continua contando (negativo), a TV pisca pedindo os resultados e só para quando
            você clicar em “Próxima rodada”.
          </p>
        )}
      </fieldset>

      <div className="form-row">
        <label className="field">
          Número de rodadas
          <input className="input" type="number" min={1} max={99} value={value.totalRounds} onChange={(e) => set({ totalRounds: Math.max(1, num(e.target.value)) })} />
        </label>
        {gameSettings && value.overtimeEnabled && (
          <label className="field form-row__grow">
            Mensagem ao fim do tempo
            <input className="input" value={value.endMessage} placeholder="Ex.: TEMPO! 5 turnos extras" onChange={(e) => set({ endMessage: e.target.value })} />
          </label>
        )}
        {gameSettings && !value.overtimeEnabled && (
          <label className="field form-row__grow">
            Mensagem ao zerar o tempo
            <input className="input" value={value.finalMessage} placeholder="Ex.: REPORTEM OS RESULTADOS" onChange={(e) => set({ finalMessage: e.target.value })} />
          </label>
        )}
      </div>
      {gameSettings && value.overtimeEnabled && (
        <label className="field">
          Mensagem ao fim do tempo extra
          <input className="input" value={value.finalMessage} placeholder="Ex.: REPORTEM OS RESULTADOS" onChange={(e) => set({ finalMessage: e.target.value })} />
        </label>
      )}

      {gameSettings && (
      <fieldset className="fieldset">
        <legend>Alarme</legend>
        <div className="sound-row">
          <label className="field form-row__grow">
            Som
            <select className="select" value={soundKey(value.sound)} onChange={(e) => chooseSound(e.target.value)}>
              {BUILTIN_SOUNDS.map((b) => (
                <option key={b.id} value={`builtin:${b.id}`}>
                  {b.label}
                </option>
              ))}
              {value.sound.kind === 'file' && <option value="file">Arquivo: {value.sound.label}</option>}
            </select>
          </label>
          <button type="button" className="btn" onClick={() => void uploadSound()}>
            Enviar .mp3…
          </button>
          <button type="button" className="btn" onClick={preview}>
            Testar som
          </button>
        </div>
        <div className="form-row">
          <label className="field">
            Toques ao fim do tempo
            <input className="input" type="number" min={0} max={10} value={value.alarmPlaysTimeUp} onChange={(e) => set({ alarmPlaysTimeUp: plays(e.target.value) })} />
          </label>
          {value.overtimeEnabled && (
            <label className="field">
              Toques ao fim do tempo extra
              <input className="input" type="number" min={0} max={10} value={value.alarmPlaysFinal} onChange={(e) => set({ alarmPlaysFinal: plays(e.target.value) })} />
            </label>
          )}
        </div>
        <p className="field-hint">Quantas vezes o som toca em cada fim de tempo (0 = sem som). A TV continua piscando até você confirmar o término.</p>
        <label className="field">
          Volume do alarme: {Math.round(value.volume * 100)}%
          <input
            className="range"
            type="range"
            min={0}
            max={100}
            value={Math.round(value.volume * 100)}
            onChange={(e) => set({ volume: Number(e.target.value) / 100 })}
          />
        </label>
      </fieldset>
      )}
    </div>
  )
}
