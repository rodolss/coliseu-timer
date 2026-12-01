import { useEffect, useState } from 'react'
import type { WindowSource } from '@shared/api'
import type { Championship } from '@shared/model'
import { api, dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { BrowserSetupDialog } from './BrowserSetupDialog'

/**
 * Lists the open windows with a preview; picking one takes its print and shows it on the TV, big,
 * in this championship's slot (the timer becomes a strip on top).
 */
export function SnapshotDialog({ championship, onClose }: { championship: Championship; onClose: () => void }) {
  const [windows, setWindows] = useState<WindowSource[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [setup, setSetup] = useState(false)

  const load = () => {
    setWindows(null)
    void api()
      .listWindows()
      .then(setWindows)
  }
  useEffect(load, [])

  const pickLive = (source: WindowSource) => {
    dispatch({ type: 'championship/setLive', id: championship.id, source: source.id })
    onClose()
  }

  const pick = async (source: WindowSource) => {
    setBusy(source.id)
    setError('')
    const file = await api().captureWindow(source.id)
    setBusy(null)
    if (!file) {
      setError('Não foi possível tirar o print dessa janela. Ela pode ter sido fechada ou minimizada: deixe-a aberta e tente de novo.')
      return
    }
    dispatch({ type: 'championship/setSnapshot', id: championship.id, file })
    onClose()
  }

  return (
    <Dialog
      title={`Conteúdo para ${championship.name}`}
      kicker="Mostrar na TV"
      onClose={onClose}
      wide
      actions={
        <>
          <button type="button" className="btn dialog__actions-left" onClick={() => setSetup(true)}>
            Configurar Navegador
          </button>
          <button type="button" className="btn" onClick={load}>
            Atualizar lista
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
        </>
      }
    >
      <p className="dialog__hint">
        Escolha a janela do pareamento ou da classificação. <strong>Ao vivo</strong> mostra a janela na TV em tempo real, até você
        remover, fechar ou minimizar a janela, ou fechar o programa. <strong>Print</strong> mostra uma foto dela, que sai da TV em 7
        minutos. Em qualquer um, a janela não pode estar minimizada.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {windows === null && <p className="empty-hint__text">Procurando janelas…</p>}
      {windows?.length === 0 && (
        <p className="empty-hint__text">Nenhuma janela aberta. Abra a página do pareamento no navegador e clique em “Atualizar lista”.</p>
      )}
      <div className="window-grid">
        {windows?.map((w) => (
          <div key={w.id} className="window-pick">
            <img className="window-pick__preview" src={w.thumbnail} alt={`Prévia: ${w.name}`} />
            <span className="window-pick__name">
              {w.icon && <img className="window-pick__icon" src={w.icon} alt="" />}
              {w.name}
            </span>
            <span className="window-pick__actions">
              <button type="button" className="btn btn--sm btn--primary" disabled={busy !== null} aria-label={`Ao vivo: ${w.name}`} onClick={() => pickLive(w)}>
                Ao vivo
              </button>
              <button type="button" className="btn btn--sm" disabled={busy !== null} aria-label={`Print: ${w.name}`} onClick={() => void pick(w)}>
                {busy === w.id ? 'Tirando print…' : 'Print'}
              </button>
            </span>
          </div>
        ))}
      </div>
      {setup && <BrowserSetupDialog onClose={() => setSetup(false)} />}
    </Dialog>
  )
}
