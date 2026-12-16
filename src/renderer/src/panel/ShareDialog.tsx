import { useState } from 'react'
import type { ShareContent, ShareTarget } from '@shared/commands'
import type { Championship, Tv } from '@shared/model'
import type { ShareMode } from '@shared/share'
import { dispatch } from '../api'
import { SnapshotDialog } from './SnapshotDialog'

const put = (target: ShareTarget, content: ShareContent, mode: ShareMode) => dispatch({ type: 'share/put', target, content, mode })

interface Props {
  /** The screen it was opened from: it comes checked. */
  tv: Tv
  targets: { id: string; name: string }[]
  /** 'replace' for a first share, 'add' for a second; a swap changes one thing of this screen only. */
  mode: ShareMode
  onClose: () => void
}

/** Content for whole screens, with or without tournaments: which screens, then which window. */
export function ShareDialog({ tv, targets, mode, onClose }: Props) {
  const [chosen, setChosen] = useState([tv.id])
  const several = typeof mode === 'string' && targets.length > 1
  // In the screens' order, and only those still there.
  const ids = several ? targets.filter((t) => chosen.includes(t.id)).map((t) => t.id) : [tv.id]
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  return (
    <SnapshotDialog
      title={several ? 'Conteúdo para as telas' : `Conteúdo para ${tv.name}`}
      printStays="fica na tela até você remover"
      disabled={ids.length === 0}
      onLive={(source, name) => put({ tvs: ids }, { kind: 'live', source, name }, mode)}
      onPrint={(file) => put({ tvs: ids }, { kind: 'print', file }, mode)}
      onClose={onClose}
    >
      {several && (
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
export function ChampionshipShareDialog({ championship: c, mode = 'replace', onClose }: { championship: Championship; mode?: ShareMode; onClose: () => void }) {
  return (
    <SnapshotDialog
      title={`Conteúdo para ${c.name}`}
      printStays="sai da TV em 7 minutos"
      onLive={(source, name) => put({ championship: c.id }, { kind: 'live', source, name }, mode)}
      onPrint={(file) => put({ championship: c.id }, { kind: 'print', file }, mode)}
      onClose={onClose}
    />
  )
}
