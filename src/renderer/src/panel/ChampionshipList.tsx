import type { AppState } from '@shared/model'
import { ChampionshipCard } from './ChampionshipCard'

interface Props {
  state: AppState
  now: number
  onCreate: () => void
  onEdit: (id: string) => void
}

export function ChampionshipList({ state, now, onCreate, onEdit }: Props) {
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
          />
        ))}
      </div>
    </aside>
  )
}
