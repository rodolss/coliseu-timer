import { useState } from 'react'
import { startLockedUntil } from '@shared/commands'
import { assignDisplays, type DisplayInfo } from '@shared/displays'
import { forecastEnd } from '@shared/history'
import type { AppState } from '@shared/model'
import type { AlarmProgress } from '../audio/AlarmPlayer'
import { busyTables, storeTables, tablesInUse } from '@shared/tables'
import { TablesIcon } from '../components/icons'
import { ChampionshipCard } from './ChampionshipCard'
import { TablesDialog } from './TablesDialog'

interface Props {
  state: AppState
  now: number
  onCreate: () => void
  onEdit: (id: string) => void
  /** The screens connected now: the computer's own screen (where no timer opens) is not offered in "Na TV". */
  displays?: DisplayInfo[] | null
  /** Opens the calendar (the empty screen offers it). */
  onCalendar?: () => void
  /** Alarm progress per moment key (`<championship id>:timeUp|final`). */
  alarms?: ReadonlyMap<string, AlarmProgress>
}

/** The championships being run: the heart of the organizer screen, as a grid of cards. */
export function ChampionshipList({ state, now, onCreate, onEdit, onCalendar, alarms, displays = null }: Props) {
  const assigned = displays ? assignDisplays(state.tvs, displays) : null
  const choosable = state.tvs.filter((tv) => !assigned?.get(tv.id)?.primary)
  const count = state.championships.length
  const running = state.championships.filter((c) => c.timer.status === 'running').length
  const [showTables, setShowTables] = useState(false)
  const tables = storeTables(state.settings.storeCapacity)
  const inUse = tablesInUse(tables, busyTables(state.championships, ''))
  return (
    <section className="champ-list" aria-label="Campeonatos">
      <header className="section-head">
        <h2 className="section-head__title">
          Campeonatos <span className="section-head__count">{count}</span>
        </h2>
        <span className="section-head__hint">{count === 0 ? 'Nenhum ativo' : running > 0 ? `${running} em andamento` : `${count} ${count === 1 ? 'ativo' : 'ativos'}`}</span>
        {/* How the tournaments are spread over the store's tables. */}
        {count > 0 && (
          <button
            type="button"
            className="tables-chip"
            aria-label="Ver mesas"
            title={`${inUse} de ${tables} mesas em uso`}
            onClick={() => setShowTables(true)}
          >
            <TablesIcon />
            <span>Ver mesas</span>
            <span className="tables-chip__meter" aria-hidden="true">
              <span style={{ width: `${tables ? (inUse / tables) * 100 : 0}%` }} />
            </span>
            <span className="tables-chip__count">
              {inUse}/{tables}
            </span>
          </button>
        )}
      </header>
      {showTables && <TablesDialog state={state} now={now} onClose={() => setShowTables(false)} />}
      {count === 0 ? (
        <div className="empty-state">
          <div className="empty-state__art" aria-hidden="true">
            <TrophyArt />
          </div>
          <h3>Nenhum campeonato rodando</h3>
          <p>Crie um campeonato para controlar o tempo das rodadas e mostrá-lo nas TVs. Os torneios do calendário aparecem aqui sozinhos quando o check-in abre.</p>
          <div className="empty-state__actions">
            <button type="button" className="btn btn--primary" onClick={onCreate}>
              + Novo campeonato
            </button>
            {onCalendar && (
              <button type="button" className="btn" onClick={onCalendar}>
                Abrir calendário
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="champ-grid">
          {state.championships.map((c) => (
            <ChampionshipCard
              key={c.id}
              state={state}
              championship={c}
              now={now}
              tvNames={state.tvs.filter((tv) => tv.slots.includes(c.id)).map((tv) => tv.name)}
              tvs={choosable.map((tv) => ({
                id: tv.id,
                name: tv.name,
                on: tv.slots.includes(c.id),
                full: tv.slots.filter((id) => id !== null).length >= 4
              }))}
              onEdit={() => onEdit(c.id)}
              alarm={alarms?.get(`${c.id}:final`) ?? alarms?.get(`${c.id}:timeUp`) ?? null}
              forecast={forecastEnd(c, state, now)}
              startLockedUntil={startLockedUntil(state, c.id, now)}
              calendarDay={calendarDay(state, c.id)}
              checkinFallback={eventCheckinUrl(state, c.id) || state.settings.checkinUrl || null}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/** A simple trophy drawing for the empty screen. */
function TrophyArt() {
  return (
    <svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M30 16h36v18a18 18 0 0 1-36 0z" />
      <path d="M30 22H18v6a12 12 0 0 0 12 12M66 22h12v6a12 12 0 0 1-12 12M48 52v14M36 80h24M40 66h16v14H40z" />
    </svg>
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
