import { useEffect, useState } from 'react'
import {
  assignDisplays,
  displayDescription,
  toDisplayRef,
  unassignedSecondaryDisplays,
  type DisplayInfo
} from '@shared/displays'
import type { AppState, Tv, TvRotation } from '@shared/model'

/** Turns the TV picture in the program only; Windows keeps its own orientation. */
const ROTATIONS: [TvRotation, string][] = [
  [0, 'Normal'],
  [90, 'Girar 90° para a direita'],
  [270, 'Girar 90° para a esquerda'],
  [180, 'Girar 180° (de cabeça para baixo)']
]
import { api, dispatch } from '../api'
import { ConfirmDialog, Dialog } from '../components/Dialog'
import { TrashIcon } from '../components/icons'
import { useAudioOutputs, useDeviceKey, useDisplays } from '../hooks'

export function SettingsDialog({ state, onClose }: { state: AppState; onClose: () => void }) {
  const displays = useDisplays()
  const outputs = useAudioOutputs()
  const deviceKey = useDeviceKey()
  const taskbarOnTv = !state.settings.testMode && (displays ?? []).some((d) => !d.primary && d.taskbar)
  const assigned = displays ? assignDisplays(state.tvs, displays) : null
  const owners = new Map<number, Tv>()
  for (const tv of state.tvs) {
    const display = assigned?.get(tv.id)
    if (display) owners.set(display.id, tv)
  }

  const addTv = () => {
    const free = unassignedSecondaryDisplays(state.tvs, displays ?? [])[0]
    dispatch({ type: 'tv/create', name: `TV ${state.tvs.length + 1}`, display: free ? toDisplayRef(free) : null })
  }

  return (
    <Dialog
      title="Configurações"
      kicker="Telas, som e sistema"
      onClose={onClose}
      wide
      actions={
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <section className="settings-section">
        <div className="settings-section__head">
          <h3>TVs</h3>
          <button type="button" className="btn btn--sm" onClick={() => api().identifyDisplays()}>
            Identificar telas
          </button>
          <button type="button" className="btn btn--sm btn--primary" onClick={addTv}>
            + Adicionar TV
          </button>
        </div>
        {taskbarOnTv && (
          <p className="banner banner--inline">
            A barra de tarefas do Windows aparece por cima de uma TV. No Windows, abra Configurações › Personalização › Barra de
            tarefas › Comportamentos da barra de tarefas e desmarque “Mostrar minha barra de tarefas em todas as telas”.
          </p>
        )}
        {state.tvs.length === 0 && <p className="empty-hint__text">Nenhuma TV. Clique em “+ Adicionar TV”.</p>}
        <div className="settings-tvs">
          {state.tvs.map((tv) => (
            <TvSettingsRow
              key={tv.id}
              tv={tv}
              displays={displays}
              matched={assigned?.get(tv.id) ?? null}
              owners={owners}
              outputs={outputs}
              sharesNotebookOutput={deviceKey(tv.audioDeviceId) === deviceKey(state.settings.panelAudioDeviceId)}
            />
          ))}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section__head">
          <h3>Meu Computador</h3>
        </div>
        <label className="field">
          Saída de som do notebook
          <select
            className="select"
            value={state.settings.panelAudioDeviceId}
            onChange={(e) => dispatch({ type: 'settings/update', patch: { panelAudioDeviceId: e.target.value } })}
          >
            <option value="">Padrão do Windows</option>
            {outputs.map((o) => (
              <option key={o.deviceId} value={o.deviceId}>
                {o.label || 'Saída sem nome'}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={state.settings.openAtLogin}
            onChange={(e) => dispatch({ type: 'settings/update', patch: { openAtLogin: e.target.checked } })}
          />
          Iniciar com o Windows
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={state.settings.testMode}
            onChange={(e) => dispatch({ type: 'settings/update', patch: { testMode: e.target.checked } })}
          />
          Modo de teste (TVs em janelas)
        </label>
      </section>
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
    <div className="settings-tv">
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
      <div className="settings-tv__end">
        <label className="check">
          <input
            type="checkbox"
            checked={tv.alarmOnTv}
            onChange={(e) => dispatch({ type: 'tv/update', id: tv.id, patch: { alarmOnTv: e.target.checked } })}
          />
          Tocar alarme nesta TV
        </label>
        <button type="button" className="btn btn--ghost btn--icon" aria-label={`Remover ${tv.name}`} title="Remover TV" onClick={() => setRemoving(true)}>
          <TrashIcon />
        </button>
      </div>
      {tv.alarmOnTv && sharesNotebookOutput && (
        <p className="settings-tv__hint">
          Mesma saída do notebook: o alarme toca uma vez só, pelo notebook. Para tocar nesta TV, escolha a saída HDMI dela.
        </p>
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
          A janela desta TV será fechada. Os campeonatos continuam no painel.
        </ConfirmDialog>
      )}
    </div>
  )
}
