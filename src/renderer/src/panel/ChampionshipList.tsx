import { startLockedUntil } from '@shared/commands'
import { forecastEnd } from '@shared/history'
import type { AppState } from '@shared/model'
import type { AlarmProgress } from '../audio/AlarmPlayer'
import { ChampionshipCard } from './ChampionshipCard'

interface Props {
  state: AppState
  now: number
  onCreate: () => void
  onEdit: (id: string) => void
  /** Alarm progress per moment key (`<championship id>:timeUp|final`). */
  alarms?: ReadonlyMap<string, AlarmProgress>
}

export function ChampionshipList({ state, now, onCreate, onEdit, alarms }: Props) {
  return (
    <aside className="champ-list" aria-label="Campeonatos">
      <header className="champ-list__head">
        <div>
          <p className="kicker">Campeonatos</p>
          <h2 className="champ-list__title">
            {state.championships.length === 0
              ? 'Nenhum ativo'
              : `${state.championships.length} ${state.championships.length === 1 ? 'ativo' : 'ativos'}`}
          </h2>
        </div>
        <button type="button" className="btn btn--primary" onClick={onCreate}>
          + Novo campeonato
        </button>
      </header>
      <div className="champ-list__items">
        {state.championships.length === 0 && (
          <p className="empty-hint__text">Crie um campeonato e arraste-o para um espaço de TV.</p>
        )}
        {state.championships.map((c) => (
          <ChampionshipCard
            key={c.id}
            championship={c}
            now={now}
            tvNames={state.tvs.filter((tv) => tv.slots.includes(c.id)).map((tv) => tv.name)}
            onEdit={() => onEdit(c.id)}
            alarm={alarms?.get(`${c.id}:final`) ?? alarms?.get(`${c.id}:timeUp`) ?? null}
            forecast={forecastEnd(c, state, now)}
            startLockedUntil={startLockedUntil(state, c.id, now)}
          />
        ))}
      </div>
    </aside>
  )
}
