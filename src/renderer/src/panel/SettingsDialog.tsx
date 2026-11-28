import { useState } from 'react'
import { toDisplayRef, tvsToAdd, unassignedSecondaryDisplays } from '@shared/displays'
import type { AllTvsPatch } from '@shared/commands'
import type { AppState, TvRotation } from '@shared/model'
import { api, dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { useAudioOutputs, useDisplays } from '../hooks'
import { ROTATIONS } from './TvSettingsDialog'

/** The value every TV shares, or 'mixed' when they differ. */
function common<T>(values: T[]): T | 'mixed' {
  return values.every((v) => v === values[0]) ? values[0]! : 'mixed'
}

export function SettingsDialog({ state, onClose }: { state: AppState; onClose: () => void }) {
  const displays = useDisplays()
  const outputs = useAudioOutputs()
  const [message, setMessage] = useState('')
  const taskbarOnTv = !state.settings.testMode && (displays ?? []).some((d) => !d.primary && d.taskbar)
  const tvs = state.tvs
  const rotation = common(tvs.map((tv) => tv.rotation))
  const alarmOn = common(tvs.map((tv) => tv.alarmOnTv))
  const audio = common(tvs.map((tv) => tv.audioDeviceId))
  const updateAll = (patch: AllTvsPatch) => dispatch({ type: 'tvs/updateAll', patch })

  const addTv = () => {
    const forgotten = tvsToAdd(tvs, displays ?? [], [])[0]
    const free = unassignedSecondaryDisplays(tvs, displays ?? [])[0]
    dispatch({
      type: 'tv/create',
      name: forgotten?.name ?? `TV ${tvs.length + 1}`,
      display: forgotten?.display ?? (free ? toDisplayRef(free) : null)
    })
  }

  return (
    <Dialog
      title="Configurações"
      kicker="Todas as TVs e este computador"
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
          <h3>Todas as TVs</h3>
          <button type="button" className="btn btn--sm" onClick={() => api().identifyDisplays()}>
            Identificar telas
          </button>
          <button type="button" className="btn btn--sm" onClick={addTv}>
            + Adicionar TV
          </button>
        </div>
        <p className="field-hint">
          Cada tela ligada ao computador aparece sozinha como uma TV no painel. Para ajustar uma TV só, use a engrenagem no card dela.
          Aqui você muda todas de uma vez.
        </p>
        {taskbarOnTv && (
          <p className="banner banner--inline">
            A barra de tarefas do Windows aparece por cima de uma TV. No Windows, abra Configurações › Personalização › Barra de
            tarefas › Comportamentos da barra de tarefas e desmarque “Mostrar minha barra de tarefas em todas as telas”.
          </p>
        )}
        {tvs.length === 0 ? (
          <p className="empty-hint__text">Nenhuma TV. Ligue uma tela ao computador ou clique em “+ Adicionar TV”.</p>
        ) : (
          <div className="settings-all">
            <label className="field">
              Girar imagem de todas as TVs
              <select
                className="select"
                value={rotation}
                onChange={(e) => e.target.value !== 'mixed' && updateAll({ rotation: Number(e.target.value) as TvRotation })}
              >
                {rotation === 'mixed' && <option value="mixed">Cada TV de um jeito</option>}
                {ROTATIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Saída de som de todas as TVs
              <select className="select" value={audio} onChange={(e) => e.target.value !== 'mixed' && updateAll({ audioDeviceId: e.target.value })}>
                {audio === 'mixed' && <option value="mixed">Cada TV de um jeito</option>}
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
                checked={alarmOn === true}
                ref={(el) => {
                  if (el) el.indeterminate = alarmOn === 'mixed'
                }}
                onChange={() => updateAll({ alarmOnTv: alarmOn !== true })}
              />
              Tocar alarme em todas as TVs
            </label>
            <div className="settings-all__message">
              <label className="field form-row__grow">
                Mensagem em todas as TVs
                <input className="input" value={message} placeholder="Ex.: Pausa de 10 minutos" onChange={(e) => setMessage(e.target.value)} />
              </label>
              <button type="button" className="btn" onClick={() => updateAll({ message })}>
                Enviar para todas
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setMessage('')
                  updateAll({ message: '' })
                }}
              >
                Limpar de todas
              </button>
            </div>
          </div>
        )}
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

