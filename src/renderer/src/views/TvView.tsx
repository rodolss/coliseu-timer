import { useState, type CSSProperties } from 'react'
import { forecastEnd } from '@shared/history'
import { drawOnTv } from '@shared/draw'
import { formatClock, formatTime, needsAttention, timerPhase } from '@shared/format'
import { remainingAt } from '@shared/timer'
import { checkinLinkFor, localDate, localTime, priceLabel, todayBoard } from '@shared/schedule'
import { layoutGrid } from '@shared/layout'
import type { AppState, Championship, Tv, TvLayout } from '@shared/model'
import { TvAudio } from '../audio/TvAudio'
import { Crossfade } from '../components/Crossfade'
import { DrawArena } from '../components/DrawArena'
import { GrowingSlots } from '../components/GrowingSlots'
import { SharedContent } from '../components/SharedContent'
import { Ticker } from '../components/Ticker'
import { useAppState, useLiteClass, useNow } from '../hooks'
import { brandLogo, brandName } from '../media'
import '../styles/tv.css'
import '../styles/tv-premium.css'
import '../styles/lite.css'
import { CalendarSlides, RestScreen } from './CalendarSlides'
import { TvSlot } from './TvSlot'

interface ScreenProps {
  tv: Tv
  championships: Championship[]
  now: number
  /** When each championship's tournament should end. */
  forecastAt?: (c: Championship) => number | null
  /** The whole state, for the calendar slides shown while the TV has no timers. */
  state?: AppState
}

export function TvScreen({ tv, championships, now, forecastAt, state }: ScreenProps) {
  const byId = new Map(championships.map((c) => [c.id, c]))
  // The TV shows only the slots that have a championship, arranged for how many there are
  // (4 slots with 2 championships → two big timers side by side). Empty slots stay on the panel only.
  const shown = tv.slots.flatMap((id, slot) => {
    const c = id ? byId.get(id) : undefined
    return c ? [{ slot, championship: c }] : []
  })
  const clock = formatClock(now)
  const onTv = new Set(shown.map(({ championship }) => championship.id))
  const bar = () => {
    // Without a message, the bar says what comes next today on the calendar.
    const next = state && !tv.message.trim() ? nextUp(state, now, onTv) : null
    return (
      <footer className="tv__bar" data-testid="tv-bar">
        <img className="tv__bar-logo" src={brandLogo(state?.settings)} alt={brandName(state?.settings)} />
        {/* The message runs like a news ticker. */}
        {tv.message.trim() ? (
          <Ticker className="tv__bar-message" text={tv.message} />
        ) : next ? (
          <Ticker className="tv__bar-message tv__bar-next" text={next} testId="tv-next" />
        ) : (
          <span className="tv__bar-message" />
        )}
        <time className="tv__bar-clock">{clock}</time>
      </footer>
    )
  }
  const hold = shown.some(({ championship }) => needsAttention(championship, now))

  // A draw comes before everything, even a timer that needs to be seen: it is short, and the times stay in the corner.
  const drawing = shown
    .flatMap(({ championship: c }) => {
      const draw = drawOnTv(c, now)
      return draw ? [{ c, draw }] : []
    })
    .sort((a, b) => b.draw.at - a.draw.at)[0]
  if (drawing) {
    const { c, draw } = drawing
    const nameOf = new Map(state?.players.map((p) => [p.id, p.name]))
    // Whoever was drawn before is out; the winner went in with the others.
    const before = new Set(c.drawn?.filter((id) => id !== draw.winner))
    const names = (state?.rosters.find((r) => r.id === c.id)?.entries ?? []).filter((e) => !before.has(e.playerId)).flatMap((e) => nameOf.get(e.playerId) ?? [])
    return (
      <Crossfade id="draw" className="tv-mode">
        <main className="tv">
          <div className="draw-screen" data-testid="tv-draw">
            <DrawArena key={draw.at} names={names} winner={nameOf.get(draw.winner) ?? ''} at={draw.at} now={now} />
            <div className="draw-screen__timers">
              {shown
                .filter(({ championship }) => !championship.ended)
                .map(({ championship }) => (
                  <span key={championship.id} data-phase={timerPhase(championship.timer, now)}>
                    {championship.name}
                    <time>{formatTime(remainingAt(championship.timer, now))}</time>
                  </span>
                ))}
            </div>
          </div>
          {bar()}
        </main>
      </Crossfade>
    )
  }

  // Content shared on the screen covers whatever it shows, until a timer needs to be seen.
  if (tv.shares.length > 0 && !hold) {
    return (
      <Crossfade id="share" className="tv-mode">
        <main className="tv">
          <SharedContent shares={tv.shares} className="tv__share" printTestId="tv-share" />
          {bar()}
        </main>
      </Crossfade>
    )
  }

  // No timers: the calendar slideshow (today, featured, next 8 days, Coliseu screen), or just the Coliseu screen.
  if (shown.length === 0) {
    return (
      // The calendar and the tournaments cross-fade when the first championship comes or the last leaves.
      <Crossfade id="calendar" className="tv-mode">
        {state ? <CalendarSlides tv={tv} state={state} now={now} /> : <RestScreen tv={tv} now={now} logo={brandLogo(undefined)} name={brandName(undefined)} />}
      </Crossfade>
    )
  }

  const { cols, rows } = layoutGrid(shown.length as TvLayout)
  const peopleOf = (id: string) => {
    const entries = state?.rosters.find((r) => r.id === id)?.entries ?? []
    const byId = new Map(state?.players.map((p) => [p.id, p.name]))
    return entries
      .map((e) => ({ name: byId.get(e.playerId) ?? '', paid: e.paidAt !== null }))
      .filter((p) => p.name)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }
  // A calendar tournament in check-in shows the QR code to check in, until it starts.
  const checkinFor = (id: string) => {
    const url = state ? checkinLinkFor(state, id, now) : null
    if (!url) return null
    const event = state ? eventOf(state, id) : null
    return { url, logo: brandLogo(state?.settings), startAt: event?.startAt ?? null, price: event?.price ?? null }
  }
  const timers = () => (
    <main className="tv" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
      {/* A championship added grows in while the others make room; one taken off shrinks away. */}
      <GrowingSlots
        className="tv__grid"
        items={shown.map(({ championship }) => ({ key: championship.id, value: championship }))}
        render={(championship) => <TvSlot people={peopleOf(championship.id)} championship={championship} now={now} forecast={forecastAt?.(championship) ?? null} checkin={checkinFor(championship.id)} />}
      />
      {bar()}
    </main>
  )
  // With its slideshow on, the TV alternates its timers with the calendar slides, but keeps the
  // timers on while one needs to be seen.
  if (tv.slideshow && state) {
    return (
      <Crossfade id="tournaments" className="tv-mode">
        <CalendarSlides tv={tv} state={state} now={now} timers={timers} holdTimers={hold} />
      </Crossfade>
    )
  }
  return (
    <Crossfade id="tournaments" className="tv-mode">
      {timers()}
    </Crossfade>
  )
}

/** The calendar tournament a championship was made for, if any: when it starts and what it costs. */
function eventOf(state: AppState, championshipId: string): { startAt: number; price: string } | null {
  const key = Object.keys(state.scheduleLinks).find((k) => state.scheduleLinks[k] === championshipId)
  if (!key) return null
  const at = key.lastIndexOf('@')
  const event = state.schedule.find((e) => e.id === key.slice(0, at))
  if (!event) return null
  return { startAt: localTime(key.slice(at + 1), event.startTime), price: priceLabel(event.priceCents) }
}

/** "Próximo torneio · 20:00 Pauper · check-in aberto": the next calendar tournament today, not on this TV. */
export function nextUp(state: AppState, now: number, onTv: Set<string>): string | null {
  const today = localDate(now)
  const entry = todayBoard(state, now).find(
    (e) => !e.manual && e.status !== 'running' && localDate(e.startAt) === today && !(e.championship && onTv.has(e.championship.id))
  )
  if (!entry) return null
  const when = entry.status === 'checkin' ? 'check-in aberto' : `check-in às ${formatClock(entry.checkinAt)}`
  return `Próximo torneio · ${formatClock(entry.startAt)} ${entry.event.name} · ${when}`
}

/** Periods of the whole-picture orbit (burn-in protection): unrelated, so the path rarely repeats. */
const ORBIT_X_MS = 127_000
const ORBIT_Y_MS = 89_000

export function TvView({ tvId }: { tvId: string }) {
  const state = useAppState()
  const now = useNow()
  const tv = state?.tvs.find((t) => t.id === tvId)
  useLiteClass(state?.settings.liteMode ?? false)
  const rotation = tv?.rotation ?? 0
  // Against burn-in on every screen this TV shows: the whole picture orbits a few pixels, slowly,
  // on two unrelated periods, timed from the wall clock (taken once when the window opens).
  const [orbit] = useState(() => ({ x: Date.now() % ORBIT_X_MS, y: Date.now() % ORBIT_Y_MS }))
  return (
    <div className="tv-rotor" data-rotation={rotation} data-testid="tv-rotor" style={{ '--rotation': `${rotation}deg` } as CSSProperties}>
      <div
        className="tv-orbit"
        data-testid="tv-orbit"
        style={{ '--orbit-x-delay': `-${orbit.x}ms`, '--orbit-y-delay': `-${orbit.y}ms` } as CSSProperties}
      >
        {state && tv ? <TvAudio state={state} tv={tv} now={now} /> : null}
        {state && tv ? <TvScreen tv={tv} championships={state.championships} now={now} forecastAt={(c) => forecastEnd(c, state, now)?.at ?? null} state={state} /> : <main className="tv tv--blank" />}
      </div>
    </div>
  )
}
