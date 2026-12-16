import { useEffect, useRef, useState } from 'react'
import type { AllTvsPatch } from '@shared/commands'
import type { AppState, SoundRef } from '@shared/model'
import { api, dispatch } from '../api'
import { BellIcon, PlayIcon, PlusIcon } from '../components/icons'
import { AlarmPlayer } from '../audio/AlarmPlayer'
import { BUILTIN_SOUNDS } from '../audio/synth'
import { useAudioOutputs } from '../hooks'
import { Switch } from './TvSettingsDialog'
import { SettingsCard, SettingsRow, Stepper } from './settings-ui'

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
  // Picking a sound plays it, so it is chosen by ear.
  const chooseSound = (next: SoundRef) => {
    dispatch({ type: 'alarms/set', sound: next })
    preview(next)
  }
  const upload = async () => {
    const picked = await api().pickMedia('sound')
    if (picked) dispatch({ type: 'alarms/set', sound: { kind: 'file', file: picked.file, label: picked.label } })
  }
  const preview = (which: SoundRef) => {
    player.current ??= new AlarmPlayer()
    player.current.preview(which, volume / 100, state.settings.panelAudioDeviceId)
  }
  const differ = all.some((x) => x.alarmPlaysTimeUp !== timeUp || x.alarmPlaysFinal !== final || x.volume !== alarmVolume || soundKey(x.sound) !== soundKey(sound))

  const tvs = state.tvs
  const alarmOn = tvs.every((tv) => tv.alarmOnTv) ? true : tvs.every((tv) => !tv.alarmOnTv) ? false : 'mixed'
  const tvOutput = tvs.every((tv) => tv.audioDeviceId === tvs[0]!.audioDeviceId) ? (tvs[0]?.audioDeviceId ?? '') : 'mixed'
  const updateAll = (patch: AllTvsPatch) => dispatch({ type: 'tvs/updateAll', patch })

  const sounds: [string, SoundRef][] = [
    ...BUILTIN_SOUNDS.map((b): [string, SoundRef] => [b.label, { kind: 'builtin', id: b.id }]),
    ...[...files.values()].map((s): [string, SoundRef] => [s.kind === 'file' ? s.label : '', s])
  ]
  const times = (label: string, hint: string, value: number, change: (n: number) => void) => (
    <SettingsRow label={label} hint={hint}>
      <Stepper what={label.toLowerCase().replace('fim do', 'toques ao fim do')} value={value} min={0} max={10} format={timesLabel} onChange={change} />
    </SettingsRow>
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
      <SettingsCard title="Som do alarme" hint="Clique num som para escolher e ouvir. Vale para todos os jogos, inclusive os torneios abertos.">
        <div className="sound-tiles" role="radiogroup" aria-label="Som do alarme">
          {sounds.map(([name, s]) => (
            <button key={soundKey(s)} type="button" role="radio" aria-checked={soundKey(s) === soundKey(sound)} className="sound-tile" title={name} onClick={() => chooseSound(s)}>
              <BellIcon />
              <span>{name}</span>
            </button>
          ))}
          <button type="button" className="sound-tile sound-tile--add" onClick={() => void upload()}>
            <PlusIcon />
            <span>Enviar .mp3…</span>
          </button>
        </div>
        <div className="volume-row">
          <label className="field form-row__grow">
            Volume do alarme: {volume}%
            <input className="range" type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} onPointerUp={saveVolume} onKeyUp={saveVolume} onBlur={saveVolume} />
          </label>
          <button type="button" className="btn" onClick={() => preview(sound)}>
            <PlayIcon />
            Testar som
          </button>
        </div>
      </SettingsCard>
      <SettingsCard title="Quantas vezes toca" hint="A TV continua piscando até você confirmar o término.">
        {times('Fim do tempo', 'Quando o relógio chega em 00:00', timeUp, (n) => dispatch({ type: 'alarms/set', timeUp: n }))}
        {times('Fim do tempo extra', 'Hora de reportar os resultados', final, (n) => dispatch({ type: 'alarms/set', final: n }))}
        {differ && (
          <p className="field-hint">
            Há modelos ou torneios com valores próprios.{' '}
            <button type="button" className="link-btn" onClick={() => dispatch({ type: 'alarms/set', timeUp, final, sound, volume: alarmVolume })}>
              Igualar todos
            </button>
          </p>
        )}
      </SettingsCard>

      <SettingsCard title="Onde toca" hint="Saídas de som do notebook e das TVs.">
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
          <Switch label="Tocar alarme em todas as TVs" description="O alarme também toca pela saída de som de cada tela." checked={alarmOn === true} mixed={alarmOn === 'mixed'} onChange={() => updateAll({ alarmOnTv: alarmOn !== true })} />
        </>
      )}
      <Switch
        label="Avisos falados"
        description="Uma voz anuncia a rodada, o check-in e o fim do tempo, pela saída de som do notebook."
        checked={state.settings.voiceAnnouncements}
        onChange={(voiceAnnouncements) => dispatch({ type: 'settings/update', patch: { voiceAnnouncements } })}
      />
      </SettingsCard>
    </>
  )
}
