import type { CSSProperties, ReactNode } from 'react'
import { formatClock } from '@shared/format'
import type { AppState, Tv } from '@shared/model'
import { boardEntries, countdownLabel, localDate, type BoardEntry } from '@shared/schedule'
import { imageSrc, LOGO_SRC } from '../media'

/** How long each slide stays (ms). Every TV shows the same slide at the same time. */
export const SLIDE_MS = 15_000
const TODAY_ROWS = 7
const UPCOMING_ROWS = 8

const WEEKDAYS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']

function statusOf(entry: BoardEntry, now: number): { text: string; tone: string } {
  if (entry.status === 'running') return { text: 'EM ANDAMENTO', tone: 'running' }
  if (entry.status === 'checkin') return { text: 'CHECK-IN ABERTO', tone: 'checkin' }
  return { text: `CHECK-IN EM ${countdownLabel(entry.checkinAt - now)}`, tone: 'scheduled' }
}

function Board({ title, entries, state, now, withDate }: { title: string; entries: BoardEntry[]; state: AppState; now: number; withDate: boolean }) {
  return (
    <main className="tv tv--board" data-testid="tv-board">
      <header className="board__head">
        <img className="board__logo" src={LOGO_SRC} alt="ColiseuTCG" />
        <div className="board__title">
          <span className="board__kicker">Torneios</span>
          <h1>{title}</h1>
        </div>
        <time className="board__clock">{formatClock(now)}</time>
      </header>
      <div className="board__cols" aria-hidden="true">
        <span>{withDate ? 'Data' : 'Horário'}</span>
        <span />
        <span>Torneio</span>
        <span>Status</span>
      </div>
      <ol className="board__rows">
        {entries.map((entry, i) => {
          const preset = state.presets.find((p) => p.id === entry.event.presetId)
          const start = new Date(entry.startAt)
          const status = statusOf(entry, now)
          return (
            <li
              key={entry.key}
              className="board__row"
              data-testid="board-row"
              data-status={status.tone}
              style={{ '--c': preset?.color ?? '#e10600', '--i': i } as CSSProperties}
            >
              <span className="board__when">
                {withDate && (
                  <span className="board__date">
                    {WEEKDAYS[start.getDay()]} {String(start.getDate()).padStart(2, '0')}/{String(start.getMonth() + 1).padStart(2, '0')}
                  </span>
                )}
                <span className="board__time">{formatClock(entry.startAt)}</span>
              </span>
              <span className="board__game">{preset?.image && <img src={imageSrc(preset.image)} alt="" />}</span>
              <span className="board__name">
                <strong>{entry.event.name}</strong>
                {entry.event.note && <small>{entry.event.note}</small>}
              </span>
              <span className="board__status">{status.text}</span>
            </li>
          )
        })}
      </ol>
    </main>
  )
}

/** The Coliseu resting screen: logo, clock and the TV's message. */
export function RestScreen({ tv, now }: { tv: Tv; now: number }) {
  return (
    <main className="tv tv--idle" data-testid="tv-idle">
      <img className="tv-idle__logo" src={LOGO_SRC} alt="ColiseuTCG" />
      <time className="tv-idle__clock">{formatClock(now)}</time>
      {tv.message && <p className="tv-idle__message">{tv.message}</p>}
    </main>
  )
}

/**
 * A TV without timers runs a slideshow like an airport board: today's tournaments, then the next
 * 30 days, then the Coliseu screen. Slides with nothing to show are skipped.
 */
export function CalendarSlides({ tv, state, now }: { tv: Tv; state: AppState; now: number }) {
  const entries = boardEntries(state, now)
  const today = localDate(now)
  const isToday = (e: BoardEntry) => e.status !== 'scheduled' || localDate(e.startAt) === today
  const todays = entries.filter(isToday).slice(0, TODAY_ROWS)
  const upcoming = entries.filter((e) => !isToday(e)).slice(0, UPCOMING_ROWS)
  const slides: { key: string; render: () => ReactNode }[] = []
  if (todays.length) slides.push({ key: 'today', render: () => <Board title="HOJE" entries={todays} state={state} now={now} withDate={false} /> })
  if (upcoming.length) {
    slides.push({ key: 'upcoming', render: () => <Board title="PRÓXIMOS 30 DIAS" entries={upcoming} state={state} now={now} withDate /> })
  }
  slides.push({ key: 'rest', render: () => <RestScreen tv={tv} now={now} /> })
  const slide = slides[Math.floor(now / SLIDE_MS) % slides.length]!
  return <div key={slide.key} className="tv-slide">{slide.render()}</div>
}
