import { useState, type CSSProperties } from 'react'
import { forecastEnd } from '@shared/history'
import { tvAlarmIds } from '@shared/alarms'
import { formatClock } from '@shared/format'
import { checkinLinkFor, localDate, localTime, priceLabel, todayBoard } from '@shared/schedule'
import { remainingAt } from '@shared/timer'
import { layoutGrid } from '@shared/layout'
import type { AppState, Championship, Tv, TvLayout } from '@shared/model'
import { useAlarms } from '../audio/useAlarms'
import { useAnnouncements } from '../audio/useAnnouncements'
import { useSpeaker } from '../audio/Speaker'
import { Crossfade } from '../components/Crossfade'
import { GrowingSlots } from '../components/GrowingSlots'
import { Ticker } from '../components/Ticker'
import { useAppState, useDeviceKey, useLiteClass, useNow } from '../hooks'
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
  // A calendar tournament in check-in shows the QR code to check in, until it starts.
  const checkinFor = (id: string) => {
    const url = state ? checkinLinkFor(state, id, now) : null
    if (!url) return null
    const event = state ? eventOf(state, id) : null
    return { url, logo: brandLogo(state?.settings), startAt: event?.startAt ?? null, price: event?.price ?? null }
  }
  // Without a message, the bar says what comes next today on the calendar.
  const next = state && !tv.message.trim() ? nextUp(state, now, new Set(shown.map(({ championship }) => championship.id))) : null
  const timers = () => (
    <main className="tv" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
      {/* A championship added grows in while the others make room; one taken off shrinks away. */}
      <GrowingSlots
        className="tv__grid"
        items={shown.map(({ championship }) => ({ key: championship.id, value: championship }))}
        render={(championship) => <TvSlot championship={championship} now={now} forecast={forecastAt?.(championship) ?? null} checkin={checkinFor(championship.id)} />}
      />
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
    </main>
  )
  // With its slideshow on, the TV alternates its timers with the calendar slides, but keeps the
  // timers on while one needs to be seen.
  if (tv.slideshow && state) {
    const hold = shown.some(({ championship }) => needsAttention(championship, now))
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

/** Final minutes, overtime, waiting for results or an alarm: the players must see this timer. */
const ATTENTION_MS = 2 * 60_000

function needsAttention(c: Championship, now: number): boolean {
  if (c.ended) return false
  if (c.timer.status === 'finished') return !c.timer.acknowledged
  if (c.timer.status !== 'running' && c.timer.status !== 'paused') return false
  return remainingAt(c.timer, now) <= ATTENTION_MS
}

const NONE: Championship[] = []

/** Periods of the whole-picture orbit (burn-in protection): unrelated, so the path rarely repeats. */
const ORBIT_X_MS = 127_000
const ORBIT_Y_MS = 89_000

export function TvView({ tvId }: { tvId: string }) {
  const state = useAppState()
  const now = useNow()
  const tv = state?.tvs.find((t) => t.id === tvId)
  useLiteClass(state?.settings.liteMode ?? false)
  const deviceKey = useDeviceKey()
  // Only the alarms no other output already plays (the panel, or an earlier TV on this output).
  const audible = state && tv ? tvAlarmIds(state, tv.id, deviceKey) : null
  const toSound = audible?.size ? state!.championships.filter((c) => audible.has(c.id)) : NONE
  const { progress } = useAlarms(toSound, now, tv?.audioDeviceId ?? '', true, { ready: state !== null, seedFrom: state?.championships ?? NONE })
  // A TV says the announcements of the championships whose alarm it sounds (never twice on one output).
  const speaker = useSpeaker(tv?.audioDeviceId ?? '')
  useAnnouncements(state, now, {
    enabled: state?.settings.voiceAnnouncements ?? false,
    audible: (fact) => fact.championshipId !== null && !!audible?.has(fact.championshipId),
    progress,
    say: (ssml, volume) => speaker.say(ssml, volume)
  })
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
        {state && tv ? <TvScreen tv={tv} championships={state.championships} now={now} forecastAt={(c) => forecastEnd(c, state, now)?.at ?? null} state={state} /> : <main className="tv tv--blank" />}
      </div>
    </div>
  )
}
