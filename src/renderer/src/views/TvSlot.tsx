import type { CSSProperties } from 'react'
import { shouldAlarm } from '@shared/alarms'
import { formatTime, roundLabel, slotMessage, visualState } from '@shared/format'
import { remainingAt } from '@shared/timer'
import type { Championship } from '@shared/model'
import { TimerFace } from '../components/TimerFace'
import { imageSrc, LOGO_SRC, mediaSrc } from '../media'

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
      <header className="tv-slot__head" data-testid={championship.snapshot ? 'tv-slot-strip' : undefined}>
        <span className="color-dot" />
        <h2 className="tv-slot__name">{championship.name}</h2>
        <span className="tv-slot__round">{roundLabel(championship.round, championship.totalRounds)}</span>
        {championship.snapshot && (
          <time className="tv-slot__strip-time">{championship.ended ? 'ENCERRADO' : formatTime(remainingAt(championship.timer, now))}</time>
        )}
      </header>
      {championship.snapshot ? (
        // A print (pairings, standings) takes the slot; the timer stays visible in the strip above.
        <img className="tv-slot__print" src={mediaSrc(championship.snapshot)} alt="" data-testid="tv-slot-print" />
      ) : championship.ended ? (
        // The tournament is over: no timer, just the news (and any content the organizer shares).
        <div className="tv-slot__ended">
          {championship.image && <img className="tv-slot__ended-logo" src={imageSrc(championship.image)} alt="" />}
          <strong className="tv-slot__ended-title">TORNEIO ENCERRADO</strong>
          <span className="tv-slot__ended-text">Confira os resultados</span>
        </div>
      ) : (
        <div className="tv-slot__face">
          <TimerFace championship={championship} now={now} size="tv" />
        </div>
      )}
      {message && <div className="tv-slot__message">{message}</div>}
    </section>
  )
}
