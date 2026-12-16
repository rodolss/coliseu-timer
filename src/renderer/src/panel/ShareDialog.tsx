import { useState } from 'react'
import type { Championship, Tv } from '@shared/model'
import { dispatch } from '../api'
import { SnapshotDialog } from './SnapshotDialog'

interface Props {
  /** The screen it was opened from: it comes checked. */
  tv: Tv
  targets: { id: string; name: string }[]
  onClose: () => void
}

/** Content for whole screens, with or without tournaments: which screens, then which window. */
export function ShareDialog({ tv, targets, onClose }: Props) {
  const [chosen, setChosen] = useState([tv.id])
  // In the screens' order, and only those still there.
  const ids = targets.filter((t) => chosen.includes(t.id)).map((t) => t.id)
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  return (
    <SnapshotDialog
      title={targets.length > 1 ? 'Conteúdo para as telas' : `Conteúdo para ${tv.name}`}
      printStays="fica na tela até você remover"
      disabled={ids.length === 0}
      onLive={(source) => dispatch({ type: 'tv/setLive', ids, source })}
      onPrint={(file) => dispatch({ type: 'tv/setSnapshot', ids, file })}
      onClose={onClose}
    >
      {targets.length > 1 && (
        <div className="share-targets" role="group" aria-label="Telas">
          <label>
            <input type="checkbox" checked={ids.length === targets.length} onChange={(e) => setChosen(e.target.checked ? targets.map((t) => t.id) : [])} />
            Todas
          </label>
          {targets.map((t) => (
            <label key={t.id}>
              <input type="checkbox" checked={chosen.includes(t.id)} onChange={() => toggle(t.id)} />
              {t.name}
            </label>
          ))}
        </div>
      )}
    </SnapshotDialog>
  )
}

/** Content for a championship: it shows in its slot, on the TVs it is on. */
export function ChampionshipShareDialog({ championship: c, onClose }: { championship: Championship; onClose: () => void }) {
  return (
    <SnapshotDialog
      title={`Conteúdo para ${c.name}`}
      printStays="sai da TV em 7 minutos"
      onLive={(source) => dispatch({ type: 'championship/setLive', id: c.id, source })}
      onPrint={(file) => dispatch({ type: 'championship/setSnapshot', id: c.id, file })}
      onClose={onClose}
    />
  )
}
