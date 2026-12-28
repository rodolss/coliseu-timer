import type { CSSProperties } from 'react'
import type { AppState, ScheduledEvent } from '@shared/model'
import { boardEntries, localDate, localTime, nextDate, priceLabel, type BoardEntry } from '@shared/schedule'
import { CalendarIcon } from '../components/icons'
import { imageSrc } from '../media'
import { stateOf, until } from './TodayStrip'

const DAY = 24 * 60 * 60_000
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
/** Days listed under the next tournament. */
const MAX_DAYS = 6

/** What comes next, soonest first: the next 30 days, and the first date of whatever is further ahead. */
export function upcoming(state: AppState, now: number): BoardEntry[] {
  const board = boardEntries(state, now)
  const seen = new Set(board.map((e) => e.event.id))
  const later = state.schedule.flatMap((event): BoardEntry[] => {
    const date = seen.has(event.id) ? null : nextDate(event, now)
    if (!date || localTime(date, event.startTime) <= now + 30 * DAY) return []
    const startAt = localTime(date, event.startTime)
    return [{ key: `${event.id}@${date}`, event, startAt, checkinAt: startAt - event.checkinMinutes * 60_000, status: 'scheduled', championship: null }]
  })
  return [...board, ...later].sort((a, b) => a.startAt - b.startAt)
}

/** Hoje, Amanhã, Sexta · 04/12 */
export function dayTitle(date: string, now: number): string {
  if (date === localDate(now)) return 'Hoje'
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(y!, m! - 1, d!, 12)
  const today = new Date(now)
  if (localDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12).getTime()) === date) return 'Amanhã'
  return `${WEEKDAYS[day.getDay()]} · ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

const price = (cents: number | null) => (cents ? priceLabel(cents).replace('INSCRIÇÃO ', '') : 'Gratuito')

/** A tournament in a line: time, game and format, fee. */
export function AgendaItem({ state, event, detail, onOpen }: { state: AppState; event: ScheduledEvent; detail?: string; onOpen: (event: ScheduledEvent) => void }) {
  const preset = state.presets.find((p) => p.id === event.presetId)
  return (
    <button type="button" className={`agenda__item${event.featured ? ' agenda__item--featured' : ''}`} style={{ '--c': preset?.color ?? 'var(--red)' } as CSSProperties} onClick={() => onOpen(event)}>
      <time className="agenda__time">{event.startTime}</time>
      <span className="agenda__text">
        <strong>
          {event.featured && '★ '}
          {event.name}
        </strong>
        <small>{detail ?? `${preset?.name ?? 'Sem jogo'} · ${price(event.priceCents)}`}</small>
      </span>
      {preset?.image && <img className="agenda__logo" src={imageSrc(preset.image)} alt="" />}
    </button>
  )
}

/** The next tournament, large, in its game's colour. */
export function NextUp({ state, entry, now, onOpen }: { state: AppState; entry: BoardEntry; now: number; onOpen: (event: ScheduledEvent) => void }) {
  const { event } = entry
  const preset = state.presets.find((p) => p.id === event.presetId)
  const s = stateOf(entry, now)
  return (
    <button type="button" className={`next-up${event.featured ? ' next-up--featured' : ''}`} style={{ '--c': preset?.color ?? 'var(--red)' } as CSSProperties} onClick={() => onOpen(event)}>
      <span className="next-up__head">
        <span className="next-up__kicker">{entry.status === 'running' ? 'Acontecendo agora' : 'Próximo torneio'}</span>
        {entry.status !== 'running' && entry.startAt > now && <span className="next-up__when">{until(entry.startAt - now)}</span>}
      </span>
      {preset?.image ? <img className="next-up__logo" src={imageSrc(preset.image)} alt={preset.name} /> : <span className="next-up__game">{preset?.name ?? 'Torneio'}</span>}
      <strong className="next-up__name">{event.name}</strong>
      <span className="next-up__facts">
        <span>
          {dayTitle(localDate(entry.startAt), now)}, {event.startTime}
        </span>
        <span>{price(event.priceCents)}</span>
      </span>
      <span className={`next-up__state next-up__state--${s.tone}`}>{s.text}</span>
      {event.note && <span className="next-up__note">{event.note}</span>}
    </button>
  )
}

/** Beside the month: the next tournament and the days after it, or everything on the day chosen. */
export function CalendarAgenda({ state, now, preset, day, onDay, onOpen, onNew }: { state: AppState; now: number; preset: string | null; day: { date: string; events: ScheduledEvent[] } | null; onDay: (date: string | null) => void; onOpen: (event: ScheduledEvent) => void; onNew: () => void }) {
  if (day) {
    return (
      <aside className="agenda" aria-label="Torneios do dia">
        <header className="agenda__head">
          <h3>{dayTitle(day.date, now)}</h3>
          <button type="button" className="link-btn" onClick={() => onDay(null)}>
            Ver próximos
          </button>
        </header>
        <div className="agenda__day">
          {day.events.map((e) => (
            <AgendaItem key={e.id} state={state} event={e} onOpen={onOpen} />
          ))}
        </div>
      </aside>
    )
  }
  const entries = upcoming(state, now).filter((e) => !preset || e.event.presetId === preset)
  const [first, ...rest] = entries
  if (!first) {
    return (
      <aside className="agenda" aria-label="Próximos torneios">
        <div className="agenda__empty">
          <CalendarIcon />
          <strong>{state.schedule.length ? 'Nada pela frente deste jogo' : 'Seu calendário começa aqui'}</strong>
          <p>Agende um torneio e ele aparece nas TVs sem timer. Quando o check-in abrir, vira campeonato sozinho.</p>
          <button type="button" className="btn" onClick={onNew}>
            Agendar torneio
          </button>
        </div>
      </aside>
    )
  }
  const days = new Map<string, BoardEntry[]>()
  for (const e of rest) {
    const date = localDate(e.startAt)
    if (days.has(date) || days.size < MAX_DAYS) days.set(date, [...(days.get(date) ?? []), e])
  }
  return (
    <aside className="agenda" aria-label="Próximos torneios">
      <NextUp state={state} entry={first} now={now} onOpen={onOpen} />
      {[...days].map(([date, list]) => (
        <section key={date} className="agenda__day">
          <h3>{dayTitle(date, now)}</h3>
          {list.map((e) => (
            <AgendaItem key={e.key} state={state} event={e.event} detail={e.status === 'scheduled' ? undefined : stateOf(e, now).text} onOpen={onOpen} />
          ))}
        </section>
      ))}
    </aside>
  )
}
