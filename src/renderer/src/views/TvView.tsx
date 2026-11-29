import { useRef, type CSSProperties } from 'react'
import { tvAlarmIds } from '@shared/alarms'
import { formatClock } from '@shared/format'
import { layoutGrid } from '@shared/layout'
import type { Championship, Tv, TvLayout } from '@shared/model'
import { useAlarms } from '../audio/useAlarms'
import { useLayoutAnimation } from '../components/useLayoutAnimation'
import { useAppState, useDeviceKey, useNow } from '../hooks'
import { LOGO_SRC } from '../media'
import '../styles/tv.css'
import { TvSlot } from './TvSlot'

export function TvScreen({ tv, championships, now }: { tv: Tv; championships: Championship[]; now: number }) {
  const byId = new Map(championships.map((c) => [c.id, c]))
  // The TV shows only the slots that have a championship, arranged for how many there are
  // (4 slots with 2 championships → two big timers side by side). Empty slots stay on the panel only.
  const shown = tv.slots.flatMap((id, slot) => {
    const c = id ? byId.get(id) : undefined
    return c ? [{ slot, championship: c }] : []
  })
  const clock = formatClock(now)
  // A championship added or taken off: the slots glide and resize instead of jumping.
  const gridRef = useRef<HTMLDivElement>(null)
  useLayoutAnimation(gridRef, `${tv.rotation}:${shown.map(({ championship }) => championship.id).join('|')}`)

  if (shown.length === 0) {
    return (
      <main className="tv tv--idle" data-testid="tv-idle">
        <img className="tv-idle__logo" src={LOGO_SRC} alt="ColiseuTCG" />
        <time className="tv-idle__clock">{clock}</time>
        {tv.message && <p className="tv-idle__message">{tv.message}</p>}
      </main>
    )
  }

  const { cols, rows } = layoutGrid(shown.length as TvLayout)
  return (
    <main className="tv" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
      <div className="tv__grid" ref={gridRef}>
        {shown.map(({ championship }) => (
          <TvSlot key={championship.id} championship={championship} now={now} />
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
  const deviceKey = useDeviceKey()
  // Only the alarms no other output already plays (the panel, or an earlier TV on this output).
  const audible = state && tv ? tvAlarmIds(state, tv.id, deviceKey) : null
  const toSound = audible?.size ? state!.championships.filter((c) => audible.has(c.id)) : NONE
  useAlarms(toSound, now, tv?.audioDeviceId ?? '', true, { ready: state !== null, seedFrom: state?.championships ?? NONE })
  const rotation = tv?.rotation ?? 0
  return (
    <div className="tv-rotor" data-rotation={rotation} data-testid="tv-rotor" style={{ '--rotation': `${rotation}deg` } as CSSProperties}>
      {state && tv ? <TvScreen tv={tv} championships={state.championships} now={now} /> : <main className="tv tv--blank" />}
    </div>
  )
}
