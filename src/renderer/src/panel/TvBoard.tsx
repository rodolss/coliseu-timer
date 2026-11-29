import { assignDisplays, type DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { dispatch } from '../api'
import { TvCard } from './TvCard'

interface Props {
  state: AppState
  now: number
  displays: DisplayInfo[] | null
  onOpenSettings: () => void
  onTvSettings: (tvId: string) => void
}

/**
 * The TVs of the screens connected right now. A TV whose screen is unplugged leaves the board and
 * comes back by itself (with its name, championships and settings) when the screen returns; those
 * are listed below and can be forgotten. In test mode every TV shows, as a window.
 */
export function TvBoard({ state, now, displays, onTvSettings }: Props) {
  const testMode = state.settings.testMode
  const assigned = displays ? assignDisplays(state.tvs, displays) : null
  // Connected = its screen is plugged in (the computer's own screen counts: it is shown too).
  const connected = (tvId: string) => !!assigned?.get(tvId)
  // Until the screens are known, show every TV rather than flashing an empty board.
  const shown = testMode || !assigned ? state.tvs : state.tvs.filter((tv) => connected(tv.id))
  const unplugged = testMode || !assigned ? [] : state.tvs.filter((tv) => !connected(tv.id))

  return (
    <>
      {shown.length === 0 ? (
        <div className="empty-hint">
          <p>Nenhuma tela de TV conectada. Ligue uma TV ao computador (modo “Estender”): ela aparece aqui sozinha.</p>
        </div>
      ) : (
        <div className="tv-board">
          {shown.map((tv) => (
            <TvCard
              key={tv.id}
              tv={tv}
              championships={state.championships}
              now={now}
              display={assigned ? (assigned.get(tv.id) ?? null) : undefined}
              testMode={testMode}
              onSettings={() => onTvSettings(tv.id)}
              onTvDropped={(id) => dispatch({ type: 'tv/move', id, toIndex: state.tvs.findIndex((t) => t.id === tv.id) })}
            />
          ))}
        </div>
      )}
      {unplugged.length > 0 && (
        <p className="tv-board__unplugged">
          Sem tela conectada: {unplugged.map((tv) => tv.name).join(', ')}. Voltam sozinhas quando a tela for conectada.{' '}
          {unplugged.map((tv) => (
            <button key={tv.id} type="button" className="link-danger" onClick={() => dispatch({ type: 'tv/remove', id: tv.id })}>
              Esquecer {tv.name}
            </button>
          ))}
        </p>
      )}
    </>
  )
}
