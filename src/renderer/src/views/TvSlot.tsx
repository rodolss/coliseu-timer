import type { CSSProperties } from 'react'
import { shouldAlarm } from '@shared/alarms'
import { formatClock, formatTime, needsAttention, playersLabel, roundLabel, slotMessage, timerPhase, visualState } from '@shared/format'
import { formatDuration } from '@shared/history'
import { tablesOnTv } from '@shared/tables'
import { remainingAt } from '@shared/timer'
import type { Championship } from '@shared/model'
import { Crossfade } from '../components/Crossfade'
import { RosterBoard, type RosterPerson } from '../components/RosterBoard'
import { PrizeBoard } from '../components/PrizeBoard'
import { QrCode } from '../components/QrCode'
import { SharedContent } from '../components/SharedContent'
import { TimerFace } from '../components/TimerFace'
import { imageSrc, LOGO_SRC } from '../media'
import { popularGameName } from '../panel/labels'

interface Props {
  championship: Championship | null
  /** Who is registered, when the list is shown. */
  people?: RosterPerson[]
  now: number
  /** When the tournament should end (shown quietly once it has started). */
  forecast?: number | null
  /**
   * Check-in is open: the link to check in (a QR code), the store logo for its middle, and, for a
   * calendar tournament, when it starts and what it costs.
   */
  checkin?: { url: string; logo: string; startAt?: number | null; price?: string | null } | null
}

export function TvSlot({ people = [], championship, now, forecast = null, checkin = null }: Props) {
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
  // Shared content (a print or a window shown live) takes the slot; the timer becomes a strip on top.
  // From the yellow on the ring comes back in front of it.
  const hidden = needsAttention(championship, now)
  const shared = !hidden && championship.shares.length > 0
  // Right after the tables are told: which ones the players use, beside the timer.
  const tables = tablesOnTv(championship, now)
  return (
    <section
      className={`tv-slot${alert ? ' tv-slot--alert' : ''}`}
      data-state={state}
      data-phase={championship.ended ? undefined : timerPhase(championship.timer, now)}
      data-testid="tv-slot"
      style={{ '--c': championship.color } as CSSProperties}
    >
      <header className="tv-slot__head" data-testid={shared ? 'tv-slot-strip' : undefined}>
        <span className="color-dot" />
        {/* The format is the title; the game under it tells two "Standard" apart. */}
        <div className="tv-slot__titles">
          <h2 className="tv-slot__name">{championship.name}</h2>
          <span className="tv-slot__game">
            {popularGameName(championship)}
            {forecast !== null && championship.startedAt !== null && !championship.ended && (
              <span className="tv-slot__forecast" data-testid="tv-forecast">
                {' '}
                · Fim previsto {formatClock(forecast)}
              </span>
            )}
          </span>
        </div>
        <span className="tv-slot__round">{roundLabel(championship.round, championship.totalRounds)}</span>
        {shared && (
          <time className="tv-slot__strip-time">{championship.ended ? 'ENCERRADO' : formatTime(remainingAt(championship.timer, now))}</time>
        )}
      </header>
      {/* The slot's content cross-fades: timer, check-in QR code, shared content, tournament over. */}
      <Crossfade id={shared ? 'shared' : championship.ended ? 'ended' : checkin ? 'checkin' : tables ? 'tables' : 'timer'} className="tv-slot__body">
      {shared ? (
        // Pairings, standings, a window live: they take the slot; the timer stays in the strip above.
        <SharedContent shares={championship.shares} className="tv-slot__print" printTestId="tv-slot-print" prize={<PrizeBoard championship={championship} />} roster={<RosterBoard championship={championship} people={people} checkin={checkin} />} />
      ) : championship.ended ? (
        // The tournament is over: no timer, just the news (and any content the organizer shares).
        <div className="tv-slot__ended">
          {championship.image && <img className="tv-slot__ended-logo" src={imageSrc(championship.image)} alt="" />}
          <strong className="tv-slot__ended-title">TORNEIO ENCERRADO</strong>
          {championship.startedAt !== null && championship.endedAt !== null && (
            <span className="tv-slot__ended-duration">Duração: {formatDuration(championship.endedAt - championship.startedAt)}</span>
          )}
          <span className="tv-slot__ended-text">Confira os resultados</span>
        </div>
      ) : checkin ? (
        // Check-in is open and the tournament has not started: the QR code next to the timer.
        <div className="tv-slot__face tv-slot__face--qr">
          <TimerFace championship={championship} now={now} size="tv" />
          <div className="tv-slot__qr">
            <QrCode url={checkin.url} logo={checkin.logo} />
            <strong>Check-in aberto</strong>
            {checkin.startAt != null && (
              <span className="tv-slot__qr-start" data-testid="tv-checkin-start">
                Começa às {formatClock(checkin.startAt)}
              </span>
            )}
            {checkin.price && <span className="tv-slot__qr-price">{checkin.price}</span>}
          </div>
        </div>
      ) : tables ? (
        <div className="tv-slot__face tv-slot__face--tables">
          <TimerFace championship={championship} now={now} size="tv" />
          <div className="tv-slot__tables" data-testid="tv-tables">
            <span className="tv-slot__tables-label">{tables.first === tables.last ? 'Mesa' : 'Mesas'}</span>
            <strong className="tv-slot__tables-range">{tables.first === tables.last ? tables.first : `${tables.first} a ${tables.last}`}</strong>
            {championship.players !== null && <span className="tv-slot__tables-players">{playersLabel(championship.players)}</span>}
          </div>
        </div>
      ) : (
        <div className="tv-slot__face">
          <TimerFace championship={championship} now={now} size="tv" />
        </div>
      )}
      </Crossfade>
      {message && <div className="tv-slot__message">{message}</div>}
    </section>
  )
}
