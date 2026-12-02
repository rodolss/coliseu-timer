import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatClock, formatTime } from '@shared/format'
import type { AppState, Tv } from '@shared/model'
import { checkinLink, countdownLabel, localDate, priceLabel, todayBoard, type BoardEntry } from '@shared/schedule'
import { Crossfade } from '../components/Crossfade'
import { QrCode } from '../components/QrCode'
import { Ticker } from '../components/Ticker'
import { brandLogo, brandName, imageSrc } from '../media'
import { FeaturedSlide } from './FeaturedSlide'

/**
 * How long each slide stays (ms). The slideshow follows the clock, so every TV shows the same
 * slide at the same time. The next days get longer: their list scrolls through all of them.
 */
export const SLIDE_MS = { timers: 60_000, today: 15_000, featured: 20_000, upcoming: 35_000, rest: 15_000 } as const
/** The today slide stays this long when it shows a check-in QR code. */
const TODAY_WITH_QR_MS = 30_000
/** How far ahead the next-days slide looks. */
const UPCOMING_DAYS = 8
/** Periods of the Coliseu screen's drift (burn-in protection): unrelated, so the path rarely repeats. */
const DRIFT_X_MS = 97_000
const DRIFT_Y_MS = 61_000
/** At most this many tournaments on the today slide; it keeps only those that fit whole. */
const MAX_ROWS = 18

/** A list that scrolls up over the whole slide: from when the slide came in to when it leaves. */
interface Scroll {
  durationMs: number
  /** How long the slide has been on screen. */
  elapsedMs: number
}

const WEEKDAYS = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO']

/** A day heading in two parts: the day (AMANHÃ · TERÇA, or SÁBADO) and its date (01/12). */
function dayParts(ms: number, now: number): { day: string; date: string } {
  const d = new Date(ms)
  const weekday = WEEKDAYS[d.getDay()]!
  const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return { day: localDate(ms) === localDate(tomorrow.getTime()) ? `AMANHÃ · ${weekday}` : weekday, date }
}

/** A day heading: AMANHÃ · TERÇA 01/12, or SÁBADO 06/12. */
function dayLabel(ms: number, now: number): string {
  const { day, date } = dayParts(ms, now)
  return `${day} ${date}`
}

const LONG_DATE = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
/** "Terça-feira, 1 de dezembro". */
function longDate(ms: number): string {
  const text = LONG_DATE.format(ms)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function statusOf(entry: BoardEntry, now: number): { text: string; tone: string; sub?: string } {
  if (entry.status === 'running') return { text: 'EM ANDAMENTO', tone: 'running' }
  if (entry.status === 'checkin') {
    // Quietly, how long until check-in closes (the start), to the second. A championship made by
    // hand has no set start: it waits for the organizer.
    const sub = entry.manual
      ? 'AGUARDANDO INÍCIO'
      : now < entry.startAt
        ? `ENCERRA EM ${formatTime(entry.startAt - now)}`
        : 'INÍCIO EM INSTANTES'
    return { text: 'CHECK-IN ABERTO', tone: 'checkin', sub }
  }
  // Today: a clock to the second (02:30:00); another day: 3 DIAS.
  const left = entry.checkinAt - now
  const sameDay = localDate(entry.checkinAt) === localDate(now)
  return { text: `CHECK-IN EM ${sameDay ? formatTime(left) : countdownLabel(left)}`, tone: 'scheduled' }
}

interface BoardProps {
  title: string
  entries: BoardEntry[]
  state: AppState
  now: number
  withDate: boolean
  /** Scroll through every tournament instead of keeping only those that fit. */
  scroll?: Scroll
}

function Board({ title, entries: all, state, now, withDate, scroll }: BoardProps) {
  const viewport = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  // Without scrolling, only the tournaments that fit whole are shown: the last ones are dropped,
  // before the slide is painted, until the last line ends inside the screen (any TV, any way up).
  const keys = all.map((e) => e.key).join('|')
  const [fit, setFit] = useState({ keys, count: all.length })
  if (fit.keys !== keys) setFit({ keys, count: all.length })
  const entries = scroll ? all : all.slice(0, fit.keys === keys ? fit.count : all.length)
  // Scrolling: how far the list goes past the screen, and where in the slide it started (taken once,
  // so the animation runs on its own clock from there).
  const [overflow, setOverflow] = useState(0)
  const [startedAt] = useState(() => scroll?.elapsedMs ?? 0)
  useLayoutEffect(() => {
    const box = viewport.current
    const ol = list.current
    if (!box || !ol) return
    if (scroll) {
      const past = Math.max(0, Math.ceil(ol.offsetHeight - box.clientHeight))
      if (past !== overflow) setOverflow(past)
      return
    }
    const last = ol.lastElementChild as HTMLElement | null
    if (!last || entries.length <= 1) return
    if (last.offsetTop + last.offsetHeight > box.clientHeight + 1) setFit((f) => ({ ...f, count: Math.max(1, f.count - 1) }))
  })
  const scrollStyle = scroll
    ? { '--scroll-ms': `${scroll.durationMs}ms`, '--scroll-delay': `-${startedAt}ms`, '--scroll-shift': `-${overflow}px` }
    : {}
  return (
    // Few tournaments today: bigger lines, so the board fills the screen instead of a black band.
    <main className={`tv tv--board${!scroll && all.length <= 3 ? ' tv--board-roomy' : !scroll && all.length <= 5 ? ' tv--board-cozy' : ''}`} data-testid="tv-board">
      <header className="board__head">
        <img className="board__logo" src={brandLogo(state.settings)} alt={brandName(state.settings)} />
        <div className="board__title">
          <span className="board__kicker">Torneios</span>
          <h1>{title}</h1>
        </div>
        <div className="board__now">
          <time className="board__clock">{formatClock(now)}</time>
          <span className="board__date">{longDate(now)}</span>
        </div>
      </header>
      <div className="board__cols" aria-hidden="true">
        <span>Horário</span>
        <span />
        <span>Torneio</span>
        <span>Status</span>
      </div>
      <div className="board__viewport" ref={viewport}>
      <ol
        className={`board__rows${scroll ? ' board__rows--scroll' : ''}${scroll && overflow > 0 ? ' board__rows--moving' : ''}`}
        ref={list}
        style={scrollStyle as CSSProperties}
      >
        {entries.flatMap((entry, i) => {
          const preset = state.presets.find((p) => p.id === entry.event.presetId)
          const status = statusOf(entry, now)
          // Check-in open with a link: a bigger line with the QR code to check in from a phone.
          const qr = withDate ? null : checkinLink(state, entry)
          // Grouped by day: a heading each time the day changes, its tournaments below it.
          const newDay = withDate && (i === 0 || localDate(entries[i - 1]!.startAt) !== localDate(entry.startAt))
          const heading = newDay ? [
            <li key={`day-${localDate(entry.startAt)}`} className="board__day" data-testid="board-day" style={{ '--i': i } as CSSProperties}>
              <span className="board__day-name">{dayParts(entry.startAt, now).day}</span> <span className="board__day-date">{dayParts(entry.startAt, now).date}</span>
            </li>
          ] : []
          return [...heading, (
            <li
              key={entry.key}
              className={`board__row${entry.event.featured ? ' board__row--featured' : ''}${qr ? ' board__row--qr' : ''}`}
              data-testid="board-row"
              data-status={status.tone}
              data-featured={entry.event.featured ? 'true' : undefined}
              style={{ '--c': preset?.color ?? '#e10600', '--i': i } as CSSProperties}
            >
              <span className="board__when">
                {/* A championship made by hand, not started yet, has no time: it is on now. */}
                {entry.manual && entry.status === 'checkin' ? (
                  <span className="board__time board__time--now">AGORA</span>
                ) : (
                  <span className="board__time">{formatClock(entry.startAt)}</span>
                )}
              </span>
              <span className="board__game">{preset?.image && <img src={imageSrc(preset.image)} alt="" />}</span>
              <span className="board__name">
                <span className="board__title-line">
                  {/* A big one-off tournament stands out from the weekly ones. */}
                  {entry.event.featured && (
                    <span className="board__featured" aria-label="Destaque">
                      ★
                    </span>
                  )}
                  <strong>{entry.event.name}</strong>
                </span>
                <small className="board__info">
                  {/* Once it is running, registrations are closed: that replaces the fee (empty fee = free). */}
                  {entry.status === 'running' ? (
                    <b className="board__price board__price--closed" data-testid="board-price">
                      INSCRIÇÕES ENCERRADAS
                    </b>
                  ) : (
                    // A championship made by hand has no fee on the calendar: say nothing rather
                    // than call it free.
                    !entry.manual && (
                      <b className="board__price" data-testid="board-price">
                        {priceLabel(entry.event.priceCents)}
                      </b>
                    )
                  )}
                  {/* The note runs like the TV's news ticker; the fee stays put in front of it. */}
                  {entry.event.note && <Ticker className="board__note" text={entry.event.note} testId="board-note" />}
                </small>
              </span>
              <span className="board__state">
                <span className="board__status">{status.text}</span>
                {status.sub && (
                  <small className="board__substatus" data-testid="board-substatus">
                    {status.sub}
                  </small>
                )}
              </span>
              {qr && (
                <span className="board__qr">
                  <QrCode url={qr} logo={brandLogo(state.settings)} />
                </span>
              )}
            </li>
          )]
        })}
      </ol>
      </div>
    </main>
  )
}

/** The next tournament on the calendar, as the resting screen announces it. */
export interface NextTournament {
  when: string
  name: string
  logo: string | null
  checkinOpen: boolean
}

/** The Coliseu resting screen: logo, clock, the TV's message and the next tournament. */
export function RestScreen({ tv, now, logo, name, next = null }: { tv: Tv; now: number; logo: string; name: string; next?: NextTournament | null }) {
  // Against burn-in: the content drifts slowly around the screen on two unrelated periods, so its
  // path takes very long to repeat. The drift follows the wall clock (taken once, when the screen
  // appears), so it carries on where it was instead of restarting from the centre every time.
  const [delays] = useState(() => ({ x: now % DRIFT_X_MS, y: now % DRIFT_Y_MS }))
  return (
    <main className="tv tv--idle" data-testid="tv-idle">
      <div
        className="tv-idle__drift"
        style={{ '--drift-x-delay': `-${delays.x}ms`, '--drift-y-delay': `-${delays.y}ms` } as CSSProperties}
      >
        <div className="tv-idle__drift-y">
          <img className="tv-idle__logo" src={logo} alt={name} />
          <time className="tv-idle__clock">{formatClock(now)}</time>
          <span className="tv-idle__date">{longDate(now)}</span>
          {tv.message && <p className="tv-idle__message">{tv.message}</p>}
          {next && (
            <div className={`tv-idle__next${next.checkinOpen ? ' tv-idle__next--open' : ''}`} data-testid="tv-idle-next">
              <span className="tv-idle__next-label">{next.checkinOpen ? 'Check-in aberto' : 'Próximo torneio'}</span>
              <span className="tv-idle__next-line">
                {next.logo && <img src={next.logo} alt="" />}
                <strong>{next.name}</strong>
                <span>{next.when}</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}

/**
 * A TV without timers runs a slideshow like an airport board: today's tournaments (15 s), each featured one on its own screen (20 s), the next
 * 8 days and every featured one (35 s, scrolling through all of them), then the Coliseu screen (15 s). Slides with
 * nothing to show are skipped.
 */
interface SlidesProps {
  tv: Tv
  state: AppState
  now: number
  /**
   * The TV's timers, when its slideshow runs during tournaments: they take the Coliseu screen's
   * place in the cycle (60 s, first).
   */
  timers?: () => ReactNode
  /** A timer needs to be seen now (final minutes, overtime, alarm): show the timers only. */
  holdTimers?: boolean
}

/** The first tournament still to come (not running yet), as the resting screen announces it. */
function nextTournament(state: AppState, entries: BoardEntry[], now: number): NextTournament | null {
  const entry = entries.find((e) => !e.manual && e.status !== 'running')
  if (!entry) return null
  const preset = state.presets.find((p) => p.id === entry.event.presetId)
  const day = localDate(entry.startAt) === localDate(now) ? 'HOJE' : dayLabel(entry.startAt, now)
  return { when: `${day} · ${formatClock(entry.startAt)}`, name: entry.event.name, logo: preset?.image ? imageSrc(preset.image) : null, checkinOpen: entry.status === 'checkin' }
}

export function CalendarSlides({ tv, state, now, timers, holdTimers = false }: SlidesProps) {
  const entries = todayBoard(state, now)
  const today = localDate(now)
  const isToday = (e: BoardEntry) => e.status !== 'scheduled' || localDate(e.startAt) === today
  const todays = entries.filter(isToday).slice(0, MAX_ROWS)
  // Whole days: up to the end of the 8th day from today (an evening tournament that day counts).
  const horizon = new Date(now)
  horizon.setHours(0, 0, 0, 0)
  horizon.setDate(horizon.getDate() + UPCOMING_DAYS + 1)
  // A featured tournament is always announced, however far ahead it is.
  const upcoming = entries.filter((e) => !isToday(e) && (e.startAt < horizon.getTime() || e.event.featured))
  type Kind = keyof typeof SLIDE_MS
  // Each TV chooses which calendar screens it shows; with both off it keeps to the logo and clock.
  // Featured tournaments still to come get a screen of their own, one per cycle in turn.
  const featured = entries.filter((e) => e.event.featured && !e.manual && e.status !== 'running')
  const calendar: Kind[] = [
    ...(todays.length && tv.showToday ? ['today' as const] : []),
    ...(featured.length && tv.showFeatured ? ['featured' as const] : []),
    ...(upcoming.length && tv.showUpcoming ? ['upcoming' as const] : [])
  ]
  const kinds: Kind[] = timers ? ['timers', ...calendar] : [...calendar, 'rest']
  // A check-in QR code on the today slide keeps it on longer, for people to get their phones out.
  const durations: Record<Kind, number> = {
    ...SLIDE_MS,
    today: todays.some((e) => checkinLink(state, e)) ? TODAY_WITH_QR_MS : SLIDE_MS.today
  }
  // Where the clock is in the cycle of slides: which one is on, and for how long it has been.
  const cycle = kinds.reduce((sum, k) => sum + durations[k], 0)
  let into = now % cycle
  let kind: Kind = kinds[0]!
  for (const k of kinds) {
    kind = k
    if (into < durations[k]) break
    into -= durations[k]
  }
  // Several featured tournaments: each cycle shows the next one.
  const spotlight = featured.length ? featured[Math.floor(now / cycle) % featured.length]! : null
  const render: Record<Kind, () => ReactNode> = {
    featured: () => (spotlight ? <FeaturedSlide entry={spotlight} state={state} now={now} /> : null),
    today: () => <Board title="Hoje" entries={todays} state={state} now={now} withDate={false} />,
    upcoming: () => (
      <Board
        title="Programação"
        entries={upcoming}
        state={state}
        now={now}
        withDate
        scroll={{ durationMs: SLIDE_MS.upcoming, elapsedMs: into }}
      />
    ),
    rest: () => <RestScreen tv={tv} now={now} logo={brandLogo(state.settings)} name={brandName(state.settings)} next={nextTournament(state, entries, now)} />,
    timers: () => timers?.()
  }
  const shown: Kind = timers && holdTimers ? 'timers' : kind
  return (
    // Slides cross-fade into each other; a timer that needs attention holds the timers on.
    <Crossfade id={shown === 'featured' && spotlight ? `featured:${spotlight.key}` : shown} className="tv-slide">
      {render[shown]()}
    </Crossfade>
  )
}
