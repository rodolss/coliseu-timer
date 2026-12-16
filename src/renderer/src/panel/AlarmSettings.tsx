import { useEffect, useRef, useState } from 'react'
import type { AllTvsPatch } from '@shared/commands'
import type { AppState, BuiltinSoundId, SoundRef } from '@shared/model'
import { api, dispatch } from '../api'
import { AlarmPlayer } from '../audio/AlarmPlayer'
import { BUILTIN_SOUNDS } from '../audio/synth'
import { useAudioOutputs } from '../hooks'
import { Switch } from './TvSettingsDialog'

const CHOICES = Array.from({ length: 11 }, (_, n) => n)
const timesLabel = (n: number): string => (n === 0 ? 'Sem som' : n === 1 ? '1 vez' : `${n} vezes`)
const soundKey = (s: SoundRef): string => (s.kind === 'builtin' ? `builtin:${s.id}` : `file:${s.file}`)

/** Everything about the alarms: how they sound (for every game at once) and where. */
export function AlarmSettings({ state }: { state: AppState }) {
  const { alarmPlaysTimeUp: timeUp, alarmPlaysFinal: final, alarmSound: sound, alarmVolume } = state.settings
  const outputs = useAudioOutputs()
  const player = useRef<AlarmPlayer | null>(null)
  useEffect(() => () => player.current?.dispose(), [])

  const saved = Math.round(alarmVolume * 100)
  const [volume, setVolume] = useState(saved)
  useEffect(() => setVolume(saved), [saved])
  // Saved when the handle is let go, and only if it moved: saving makes every game alike.
  const saveVolume = () => {
    if (volume !== saved) dispatch({ type: 'alarms/set', volume: volume / 100 })
  }

  const all = [...state.presets, ...state.championships]
  // The built-in sounds, and every .mp3 already in use.
  const files = new Map<string, SoundRef>()
  for (const s of [sound, ...all.map((x) => x.sound)]) if (s.kind === 'file') files.set(soundKey(s), s)
  const chooseSound = (key: string) => {
    const next = files.get(key) ?? { kind: 'builtin' as const, id: key.replace('builtin:', '') as BuiltinSoundId }
    dispatch({ type: 'alarms/set', sound: next })
  }
  const upload = async () => {
    const picked = await api().pickMedia('sound')
    if (picked) dispatch({ type: 'alarms/set', sound: { kind: 'file', file: picked.file, label: picked.label } })
  }
  const preview = () => {
    player.current ??= new AlarmPlayer()
    player.current.preview(sound, volume / 100, state.settings.panelAudioDeviceId)
  }
  const differ = all.some((x) => x.alarmPlaysTimeUp !== timeUp || x.alarmPlaysFinal !== final || x.volume !== alarmVolume || soundKey(x.sound) !== soundKey(sound))

  const tvs = state.tvs
  const alarmOn = tvs.every((tv) => tv.alarmOnTv) ? true : tvs.every((tv) => !tv.alarmOnTv) ? false : 'mixed'
  const tvOutput = tvs.every((tv) => tv.audioDeviceId === tvs[0]!.audioDeviceId) ? (tvs[0]?.audioDeviceId ?? '') : 'mixed'
  const updateAll = (patch: AllTvsPatch) => dispatch({ type: 'tvs/updateAll', patch })

  const times = (text: string, value: number, change: (n: number) => void) => (
    <label className="field">
      {text}
      <select className="select" value={value} onChange={(e) => change(Number(e.target.value))}>
        {CHOICES.map((n) => (
          <option key={n} value={n}>
            {timesLabel(n)}
          </option>
        ))}
      </select>
    </label>
  )
  const outputOptions = (
    <>
      <option value="">Padrão do Windows</option>
      {outputs.map((o) => (
        <option key={o.deviceId} value={o.deviceId}>
          {o.label || 'Saída sem nome'}
        </option>
      ))}
    </>
  )

  return (
    <>
      <div className="settings-section__head">
        <h3>Alarmes</h3>
      </div>
      <p className="field-hint">
        Som, volume e toques valem para todos os jogos, inclusive os torneios já abertos. A TV continua piscando até você confirmar o término.
      </p>
      <div className="sound-row">
        <label className="field form-row__grow">
          Som do alarme
          <select className="select" value={soundKey(sound)} onChange={(e) => chooseSound(e.target.value)}>
            {BUILTIN_SOUNDS.map((b) => (
              <option key={b.id} value={`builtin:${b.id}`}>
                {b.label}
              </option>
            ))}
            {[...files].map(([key, s]) => (
              <option key={key} value={key}>
                Arquivo: {s.kind === 'file' && s.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn" onClick={() => void upload()}>
          Enviar .mp3…
        </button>
        <button type="button" className="btn" onClick={preview}>
          Testar som
        </button>
      </div>
      <label className="field">
        Volume do alarme: {volume}%
        <input className="range" type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} onPointerUp={saveVolume} onKeyUp={saveVolume} onBlur={saveVolume} />
      </label>
      <div className="form-row">
        {times('Toques ao fim do tempo', timeUp, (n) => dispatch({ type: 'alarms/set', timeUp: n }))}
        {times('Toques ao fim do tempo extra', final, (n) => dispatch({ type: 'alarms/set', final: n }))}
      </div>
      {differ && (
        <p className="field-hint">
          Há modelos ou torneios com valores próprios.{' '}
          <button type="button" className="link-btn" onClick={() => dispatch({ type: 'alarms/set', timeUp, final, sound, volume: alarmVolume })}>
            Igualar todos
          </button>
        </p>
      )}

      <div className="settings-section__head">
        <h3>Onde toca</h3>
      </div>
      <label className="field">
        Saída de som do notebook
        <select className="select" value={state.settings.panelAudioDeviceId} onChange={(e) => dispatch({ type: 'settings/update', patch: { panelAudioDeviceId: e.target.value } })}>
          {outputOptions}
        </select>
      </label>
      {tvs.length > 0 && (
        <>
          <label className="field">
            Saída de som de todas as TVs
            <select className="select" value={tvOutput} onChange={(e) => e.target.value !== 'mixed' && updateAll({ audioDeviceId: e.target.value })}>
              {tvOutput === 'mixed' && <option value="mixed">Cada TV de um jeito</option>}
              {outputOptions}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={alarmOn === true}
              ref={(el) => {
                if (el) el.indeterminate = alarmOn === 'mixed'
              }}
              onChange={() => updateAll({ alarmOnTv: alarmOn !== true })}
            />
            Tocar alarme em todas as TVs
          </label>
        </>
      )}
      <Switch
        label="Avisos falados"
        description="Uma voz anuncia a rodada, o check-in e o fim do tempo, pela saída de som do notebook."
        checked={state.settings.voiceAnnouncements}
        onChange={(voiceAnnouncements) => dispatch({ type: 'settings/update', patch: { voiceAnnouncements } })}
      />
    </>
  )
}
