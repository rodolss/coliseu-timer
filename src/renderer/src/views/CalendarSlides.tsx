import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatClock, formatTime } from '@shared/format'
import type { AppState, Tv } from '@shared/model'
import { boardEntries, countdownLabel, localDate, priceLabel, type BoardEntry } from '@shared/schedule'
import { Ticker } from '../components/Ticker'
import { imageSrc, LOGO_SRC } from '../media'

/** How long each slide stays (ms). Every TV shows the same slide at the same time. */
export const SLIDE_MS = 15_000
/** At most this many tournaments per slide; the board then keeps only those that fit whole. */
const MAX_ROWS = 18

const WEEKDAYS = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO']

/** A day heading: AMANHÃ · TERÇA 01/12, or SÁBADO 06/12. */
function dayLabel(ms: number, now: number): string {
  const d = new Date(ms)
  const date = `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return localDate(ms) === localDate(tomorrow.getTime()) ? `AMANHÃ · ${date}` : date
}

function statusOf(entry: BoardEntry, now: number): { text: string; tone: string; sub?: string } {
  if (entry.status === 'running') return { text: 'EM ANDAMENTO', tone: 'running' }
  if (entry.status === 'checkin') {
    // Quietly, how long until check-in closes (the start), to the second.
    const sub = now < entry.startAt ? `ENCERRA EM ${formatTime(entry.startAt - now)}` : 'INÍCIO EM INSTANTES'
    return { text: 'CHECK-IN ABERTO', tone: 'checkin', sub }
  }
  // Today: a clock to the second (02:30:00); another day: 3 DIAS.
  const left = entry.checkinAt - now
  const sameDay = localDate(entry.checkinAt) === localDate(now)
  return { text: `CHECK-IN EM ${sameDay ? formatTime(left) : countdownLabel(left)}`, tone: 'scheduled' }
}

function Board({ title, entries: all, state, now, withDate }: { title: string; entries: BoardEntry[]; state: AppState; now: number; withDate: boolean }) {
  // Shows only the tournaments that fit whole: the last ones are dropped, before the slide is
  // painted, until the last line ends inside the screen (any TV size, standing or lying).
  const list = useRef<HTMLOListElement>(null)
  const keys = all.map((e) => e.key).join('|')
  const [fit, setFit] = useState({ keys, count: all.length })
  if (fit.keys !== keys) setFit({ keys, count: all.length })
  const entries = all.slice(0, fit.keys === keys ? fit.count : all.length)
  useLayoutEffect(() => {
    const ol = list.current
    const last = ol?.lastElementChild as HTMLElement | null | undefined
    if (!ol || !last || entries.length <= 1) return
    if (last.offsetTop + last.offsetHeight > ol.clientHeight + 1) setFit((f) => ({ ...f, count: Math.max(1, f.count - 1) }))
  })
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
        <span>Horário</span>
        <span />
        <span>Torneio</span>
        <span>Status</span>
      </div>
      <ol className="board__rows" ref={list}>
        {entries.flatMap((entry, i) => {
          const preset = state.presets.find((p) => p.id === entry.event.presetId)
          const status = statusOf(entry, now)
          // Grouped by day: a heading each time the day changes, its tournaments below it.
          const newDay = withDate && (i === 0 || localDate(entries[i - 1]!.startAt) !== localDate(entry.startAt))
          const heading = newDay ? [
            <li key={`day-${localDate(entry.startAt)}`} className="board__day" data-testid="board-day" style={{ '--i': i } as CSSProperties}>
              {dayLabel(entry.startAt, now)}
            </li>
          ] : []
          return [...heading, (
            <li
              key={entry.key}
              className="board__row"
              data-testid="board-row"
              data-status={status.tone}
              style={{ '--c': preset?.color ?? '#e10600', '--i': i } as CSSProperties}
            >
              <span className="board__when">
                <span className="board__time">{formatClock(entry.startAt)}</span>
              </span>
              <span className="board__game">{preset?.image && <img src={imageSrc(preset.image)} alt="" />}</span>
              <span className="board__name">
                <strong>{entry.event.name}</strong>
                {(entry.event.priceCents !== null || entry.event.note) && (
                  <small className="board__info">
                    {entry.event.priceCents !== null && (
                      <b className="board__price" data-testid="board-price">
                        {priceLabel(entry.event.priceCents)}
                      </b>
                    )}
                    {/* The note runs like the TV's news ticker; the fee stays put in front of it. */}
                    {entry.event.note && <Ticker className="board__note" text={entry.event.note} testId="board-note" />}
                  </small>
                )}
              </span>
              <span className="board__state">
                <span className="board__status">{status.text}</span>
                {status.sub && (
                  <small className="board__substatus" data-testid="board-substatus">
                    {status.sub}
                  </small>
                )}
              </span>
            </li>
          )]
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
  const todays = entries.filter(isToday).slice(0, MAX_ROWS)
  const upcoming = entries.filter((e) => !isToday(e)).slice(0, MAX_ROWS)
  const slides: { key: string; render: () => ReactNode }[] = []
  if (todays.length) slides.push({ key: 'today', render: () => <Board title="HOJE" entries={todays} state={state} now={now} withDate={false} /> })
  if (upcoming.length) {
    slides.push({ key: 'upcoming', render: () => <Board title="PRÓXIMOS 30 DIAS" entries={upcoming} state={state} now={now} withDate /> })
  }
  slides.push({ key: 'rest', render: () => <RestScreen tv={tv} now={now} /> })
  const slide = slides[Math.floor(now / SLIDE_MS) % slides.length]!
  return <div key={slide.key} className="tv-slide">{slide.render()}</div>
}
