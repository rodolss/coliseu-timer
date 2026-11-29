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
            calendarDay={calendarDay(state, c.id)}
            checkinFallback={eventCheckinUrl(state, c.id) || state.settings.checkinUrl || null}
          />
        ))}
      </div>
    </aside>
  )
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** The calendar day a championship was made for ("domingo, 29/11 às 16:55"), or null if made by hand. */
function calendarDay(state: AppState, championshipId: string): string | null {
  const key = Object.keys(state.scheduleLinks).find((k) => state.scheduleLinks[k] === championshipId)
  if (!key) return null
  const at = key.lastIndexOf('@')
  const event = state.schedule.find((e) => e.id === key.slice(0, at))
  if (!event) return null
  const [y, m, d] = key.slice(at + 1).split('-').map(Number)
  const day = new Date(y!, m! - 1, d!)
  return `${WEEKDAYS[day.getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')} às ${event.startTime}`
}

/** The check-in link of the calendar event a championship was made for, if any. */
function eventCheckinUrl(state: AppState, championshipId: string): string {
  const key = Object.keys(state.scheduleLinks).find((k) => state.scheduleLinks[k] === championshipId)
  if (!key) return ''
  return state.schedule.find((e) => e.id === key.slice(0, key.lastIndexOf('@')))?.checkinUrl ?? ''
}
