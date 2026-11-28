import { matchDisplay, type DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { TvCard } from './TvCard'

interface Props {
  state: AppState
  now: number
  displays: DisplayInfo[] | null
  onOpenSettings: () => void
}

export function TvBoard({ state, now, displays, onOpenSettings }: Props) {
  if (state.tvs.length === 0) {
    return (
      <div className="empty-hint">
        <p>Nenhuma TV configurada. Abra Configurações para adicionar.</p>
        <button type="button" className="btn btn--primary" onClick={onOpenSettings}>
          Abrir Configurações
        </button>
      </div>
    )
  }
  return (
    <div className="tv-board">
      {state.tvs.map((tv) => (
        <TvCard
          key={tv.id}
          tv={tv}
          championships={state.championships}
          now={now}
          display={displays === null ? undefined : matchDisplay(tv.display, displays)}
          testMode={state.settings.testMode}
        />
      ))}
    </div>
  )
}
