import type { CSSProperties } from 'react'
import { formatClock } from '@shared/format'
import type { AppState } from '@shared/model'
import { boardEntries, localDate, type BoardEntry } from '@shared/schedule'
import { CalendarIcon } from '../components/icons'
import { imageSrc } from '../media'

/** "em 1h 20min", "em 45 min", "em 3 dias": how long until something happens. */
export function until(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000))
  if (minutes < 60) return `em ${minutes} min`
  const days = Math.floor(minutes / (24 * 60))
  const h = Math.floor(minutes / 60)
  if (days >= 3) return `em ${days} dias`
  if (days >= 1) return `em ${days} ${days === 1 ? 'dia' : 'dias'}${h % 24 ? ` e ${h % 24}h` : ''}`
  const m = minutes % 60
  return m ? `em ${h}h ${m}min` : `em ${h}h`
}

/** What a calendar tournament of today is doing, in a few words, and its colour. */
export function stateOf(entry: BoardEntry, now: number): { text: string; tone: 'info' | 'live' | 'neutral' } {
  if (entry.status === 'running') return { text: 'Em andamento', tone: 'live' }
  if (entry.status === 'checkin') {
    // Past its start time and not started yet: the organizer is the one to start it.
    if (entry.startAt <= now) return { text: 'Check-in aberto · aguardando você iniciar', tone: 'info' }
    return { text: `Check-in aberto · começa ${until(entry.startAt - now)}`, tone: 'info' }
  }
  return { text: `Check-in abre ${until(entry.checkinAt - now)}`, tone: 'neutral' }
}

/**
 * Today on the calendar, on top of the live screen: what starts when, and where its check-in
 * stands. The championships appear by themselves when check-in opens; this says what is coming.
 */
export function TodayStrip({ state, now, onOpenCalendar }: { state: AppState; now: number; onOpenCalendar: () => void }) {
  const today = localDate(now)
  const entries = boardEntries(state, now).filter((e) => localDate(e.startAt) === today)
  if (entries.length === 0) return null
  return (
    <section className="today" aria-label="Hoje no calendário">
      <header className="today__head">
        <CalendarIcon />
        <h2>Hoje no calendário</h2>
        <button type="button" className="link-btn" onClick={onOpenCalendar}>
          Ver calendário
        </button>
      </header>
      <ol className="today__list">
        {entries.map((entry) => {
          const preset = state.presets.find((p) => p.id === entry.event.presetId)
          const s = stateOf(entry, now)
          return (
            <li key={entry.key} className={`today__item today__item--${s.tone}`} style={{ '--c': preset?.color ?? 'var(--red)' } as CSSProperties}>
              <time className="today__time">{formatClock(entry.startAt)}</time>
              {preset?.image ? <img className="today__logo" src={imageSrc(preset.image)} alt="" /> : <span className="color-dot" />}
              <span className="today__text">
                <strong>{entry.event.name}</strong>
                <small>{s.text}</small>
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
