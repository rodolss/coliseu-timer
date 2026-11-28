import type { CSSProperties } from 'react'
import { shouldAlarm } from '@shared/alarms'
import { roundLabel, slotMessage, visualState } from '@shared/format'
import type { Championship } from '@shared/model'
import { TimerFace } from '../components/TimerFace'
import { LOGO_SRC, mediaSrc } from '../media'

export function TvSlot({ championship, now }: { championship: Championship | null; now: number }) {
  if (!championship) {
    return (
      <section className="tv-slot tv-slot--empty" data-testid="tv-slot">
        <img className="tv-slot__ghost" src={LOGO_SRC} alt="" data-testid="tv-slot-empty" />
      </section>
    )
  }
  const state = visualState(championship.timer, now)
  const message = slotMessage(championship, now)
  const alert = shouldAlarm(championship, now)
  return (
    <section
      className={`tv-slot${alert ? ' tv-slot--alert' : ''}`}
      data-state={state}
      data-testid="tv-slot"
      style={{ '--c': championship.color } as CSSProperties}
    >
      <header className="tv-slot__head">
        <span className="color-dot" />
        {championship.image && <img className="badge-image" src={mediaSrc(championship.image)} alt="" />}
        <h2 className="tv-slot__name">{championship.name}</h2>
        <span className="tv-slot__round">{roundLabel(championship.round, championship.totalRounds)}</span>
      </header>
      <div className="tv-slot__face">
        <TimerFace championship={championship} now={now} size="tv" />
      </div>
      {message && <div className="tv-slot__message">{message}</div>}
    </section>
  )
}
