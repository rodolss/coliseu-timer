import { assignDisplays, type DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { TvCard } from './TvCard'

interface Props {
  state: AppState
  now: number
  displays: DisplayInfo[] | null
  onOpenSettings: () => void
  onTvSettings: (tvId: string) => void
}

export function TvBoard({ state, now, displays, onOpenSettings, onTvSettings }: Props) {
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
  const assigned = displays ? assignDisplays(state.tvs, displays) : null
  return (
    <div className="tv-board">
      {state.tvs.map((tv) => (
        <TvCard
          key={tv.id}
          tv={tv}
          championships={state.championships}
          now={now}
          display={assigned ? (assigned.get(tv.id) ?? null) : undefined}
          testMode={state.settings.testMode}
          onSettings={() => onTvSettings(tv.id)}
        />
      ))}
    </div>
  )
}
