import { useEffect, useState } from 'react'
import { assignDisplays, displayDescription, toDisplayRef, type DisplayInfo } from '@shared/displays'
import type { AppState, Tv, TvRotation } from '@shared/model'
import { dispatch } from '../api'
import { ConfirmDialog, Dialog } from '../components/Dialog'
import { TrashIcon } from '../components/icons'
import { useAudioOutputs, useDeviceKey, useDisplays } from '../hooks'

/** Turns the TV picture in the program only; Windows keeps its own orientation. */
export const ROTATIONS: [TvRotation, string][] = [
  [0, 'Normal'],
  [90, 'Girar 90° para a direita'],
  [270, 'Girar 90° para a esquerda'],
  [180, 'Girar 180° (de cabeça para baixo)']
]

/** Settings of one TV, opened from the gear on its card. */
export function TvSettingsDialog({ tvId, state, onClose }: { tvId: string; state: AppState; onClose: () => void }) {
  const displays = useDisplays()
  const outputs = useAudioOutputs()
  const deviceKey = useDeviceKey()
  const tv = state.tvs.find((t) => t.id === tvId)
  useEffect(() => {
    if (!tv) onClose()
  }, [tv, onClose])
  if (!tv) return null
  const assigned = displays ? assignDisplays(state.tvs, displays) : null
  const owners = new Map<number, Tv>()
  for (const other of state.tvs) {
    const display = assigned?.get(other.id)
    if (display) owners.set(display.id, other)
  }
  return (
    <Dialog
      title={tv.name}
      kicker="Configurações da TV"
      onClose={onClose}
      wide
      actions={
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <TvSettingsRow
        tv={tv}
        displays={displays}
        matched={assigned?.get(tv.id) ?? null}
        owners={owners}
        outputs={outputs}
        sharesNotebookOutput={deviceKey(tv.audioDeviceId) === deviceKey(state.settings.panelAudioDeviceId)}
      />
    </Dialog>
  )
}

interface RowProps {
  tv: Tv
  displays: DisplayInfo[] | null
  /** The screen this TV got in the one-screen-per-TV assignment. */
  matched: DisplayInfo | null
  /** Which TV holds each screen. */
  owners: Map<number, Tv>
  outputs: MediaDeviceInfo[]
  /** The TV would play on the notebook's output, where the panel already plays every alarm. */
  sharesNotebookOutput: boolean
}

function TvSettingsRow({ tv, displays, matched, owners, outputs, sharesNotebookOutput }: RowProps) {
  const [name, setName] = useState(tv.name)
  const [removing, setRemoving] = useState(false)
  useEffect(() => setName(tv.name), [tv.name])
  const missing = tv.display !== null && displays !== null && matched === null

  const saveName = () => {
    const trimmed = name.trim()
    if (trimmed && trimmed !== tv.name) dispatch({ type: 'tv/update', id: tv.id, patch: { name: trimmed } })
    else setName(tv.name)
  }

  const chooseDisplay = (value: string) => {
    if (value === 'missing') return
    const display = (displays ?? []).find((d) => String(d.id) === value)
    dispatch({ type: 'tv/update', id: tv.id, patch: { display: display ? toDisplayRef(display) : null } })
  }

  return (
    <div className="tv-settings">
      {/* The picture: which screen it is and how it is turned. */}
      <section className="tv-settings__group">
        <h4 className="tv-settings__title">Tela</h4>
        <div className="tv-settings__grid">
          <label className="field">
            Nome da TV
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveName()
              }}
            />
          </label>
          <label className="field">
            Tela da TV
            <select className="select" value={missing ? 'missing' : matched ? String(matched.id) : ''} onChange={(e) => chooseDisplay(e.target.value)}>
              <option value="">Nenhuma</option>
              {missing && <option value="missing">Desconectada — {tv.display?.label || 'tela salva'}</option>}
              {(displays ?? []).map((d, i) => (
                <option key={d.id} value={String(d.id)}>
                  {displayDescription(d, i)}
                  {owners.get(d.id) && owners.get(d.id)!.id !== tv.id ? ` — em uso: ${owners.get(d.id)!.name}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Girar imagem
            <select
              className="select"
              value={tv.rotation}
              onChange={(e) => dispatch({ type: 'tv/update', id: tv.id, patch: { rotation: Number(e.target.value) as TvRotation } })}
            >
              {ROTATIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* The alarm: where it plays. */}
      <section className="tv-settings__group">
        <h4 className="tv-settings__title">Som</h4>
        <label className="field">
          Saída de som da TV
          <select
            className="select"
            value={tv.audioDeviceId}
            onChange={(e) => dispatch({ type: 'tv/update', id: tv.id, patch: { audioDeviceId: e.target.value } })}
          >
            <option value="">Padrão do Windows</option>
            {outputs.map((o) => (
              <option key={o.deviceId} value={o.deviceId}>
                {o.label || 'Saída sem nome'}
              </option>
            ))}
          </select>
        </label>
        <Switch
          label="Tocar alarme nesta TV"
          description={
            tv.alarmOnTv && sharesNotebookOutput
              ? 'Mesma saída do notebook: o alarme toca uma vez só, pelo notebook. Para tocar nesta TV, escolha a saída HDMI dela.'
              : 'O alarme do fim da rodada também toca pela saída de som desta TV.'
          }
          warn={tv.alarmOnTv && sharesNotebookOutput}
          checked={tv.alarmOnTv}
          onChange={(alarmOnTv) => dispatch({ type: 'tv/update', id: tv.id, patch: { alarmOnTv } })}
        />
      </section>

      {/* What the TV shows besides the timers. */}
      <section className="tv-settings__group">
        <h4 className="tv-settings__title">Calendário</h4>
        <Switch
          label="Tela de hoje"
          description="Sem timers, a TV mostra os torneios do dia, com o check-in e o QR code."
          checked={tv.showToday}
          onChange={(showToday) => dispatch({ type: 'tv/update', id: tv.id, patch: { showToday } })}
        />
        <Switch
          label="Tela de torneio em destaque"
          description="Um torneio marcado como destaque no calendário ganha uma tela só dele, animada, com contagem regressiva, inscrição, premiação e QR code."
          checked={tv.showFeatured}
          onChange={(showFeatured) => dispatch({ type: 'tv/update', id: tv.id, patch: { showFeatured } })}
        />
        <Switch
          label="Tela de próximos torneios"
          description="Sem timers, a TV mostra os torneios dos próximos dias. Com as duas telas desligadas, ela fica só com a logo e a hora."
          checked={tv.showUpcoming}
          onChange={(showUpcoming) => dispatch({ type: 'tv/update', id: tv.id, patch: { showUpcoming } })}
        />
        <Switch
          label="Slideshow do calendário durante os torneios"
          description="Com torneios nesta TV, ela alterna: timers por 60 s, depois os torneios de hoje e dos próximos dias. Nos minutos finais, no tempo extra e no alarme, os timers ficam fixos."
          checked={tv.slideshow}
          onChange={(slideshow) => dispatch({ type: 'tv/update', id: tv.id, patch: { slideshow } })}
        />
      </section>

      {/* A TV with its screen connected is that screen: only one without a screen can be removed. */}
      {!matched && (
        <button type="button" className="btn btn--danger-quiet tv-settings__remove" aria-label={`Remover ${tv.name}`} onClick={() => setRemoving(true)}>
          <TrashIcon />
          Remover esta TV
        </button>
      )}
      {removing && (
        <ConfirmDialog
          title={`Remover ${tv.name}?`}
          confirmLabel="Remover TV"
          danger
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            dispatch({ type: 'tv/remove', id: tv.id })
            setRemoving(false)
          }}
        >
          A janela desta TV será fechada e esta tela não vira TV de novo sozinha (use “+ Adicionar TV” em Configurações). Os campeonatos continuam no painel.
        </ConfirmDialog>
      )}
    </div>
  )
}

interface SwitchProps {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
  /** The description is a warning (shown in amber). */
  warn?: boolean
}

/** An on/off setting on a whole line: what it is, what it does, and the switch on the right. */
export function Switch({ label, description, checked, onChange, warn = false }: SwitchProps) {
  return (
    <label className={`switch-row${checked ? ' switch-row--on' : ''}`}>
      <span className="switch-row__text">
        <strong>{label}</strong>
        <small className={warn ? 'switch-row__warn' : undefined}>{description}</small>
      </span>
      <input type="checkbox" role="switch" className="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
