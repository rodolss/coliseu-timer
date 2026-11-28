import type { CSSProperties } from 'react'
import { formatClock } from '@shared/format'
import { layoutGrid } from '@shared/layout'
import type { Championship, Tv } from '@shared/model'
import { useAlarms } from '../audio/useAlarms'
import { useAppState, useNow } from '../hooks'
import { LOGO_SRC } from '../media'
import '../styles/tv.css'
import { TvSlot } from './TvSlot'

export function TvScreen({ tv, championships, now }: { tv: Tv; championships: Championship[]; now: number }) {
  const byId = new Map(championships.map((c) => [c.id, c]))
  const slots = tv.slots.map((id) => (id ? (byId.get(id) ?? null) : null))
  const clock = formatClock(now)

  if (slots.every((c) => c === null)) {
    return (
      <main className="tv tv--idle" data-testid="tv-idle">
        <img className="tv-idle__logo" src={LOGO_SRC} alt="ColiseuTCG" />
        <time className="tv-idle__clock">{clock}</time>
        {tv.message && <p className="tv-idle__message">{tv.message}</p>}
      </main>
    )
  }

  const { cols, rows } = layoutGrid(tv.layout)
  return (
    <main className="tv" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
      <div className="tv__grid">
        {slots.map((c, i) => (
          <TvSlot key={i} championship={c} now={now} />
        ))}
      </div>
      <footer className="tv__bar" data-testid="tv-bar">
        <img className="tv__bar-logo" src={LOGO_SRC} alt="ColiseuTCG" />
        <span className="tv__bar-message">{tv.message}</span>
        <time className="tv__bar-clock">{clock}</time>
      </footer>
    </main>
  )
}

const NONE: Championship[] = []

export function TvView({ tvId }: { tvId: string }) {
  const state = useAppState()
  const now = useNow()
  const tv = state?.tvs.find((t) => t.id === tvId)
  const onScreen = tv && state ? state.championships.filter((c) => tv.slots.includes(c.id)) : NONE
  useAlarms(onScreen, now, tv?.audioDeviceId ?? '', tv?.alarmOnTv ?? false)
  if (!state || !tv) return <main className="tv tv--blank" />
  return <TvScreen tv={tv} championships={state.championships} now={now} />
}
