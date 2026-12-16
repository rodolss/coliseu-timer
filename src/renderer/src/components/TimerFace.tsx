import type { CSSProperties } from 'react'
import { formatClock, formatTime, statusLabel, timerPhase, timerRing, visualState } from '@shared/format'
import type { Championship } from '@shared/model'
import { remainingAt } from '@shared/timer'
import { imageSrc } from '../media'

interface Props {
  championship: Championship
  now: number
  size: 'mini' | 'card' | 'tv'
}

export function TimerFace({ championship, now, size }: Props) {
  const { timer, color } = championship
  const state = visualState(timer, now)
  const ring = timerRing(timer, now)
  const style = { '--c': color, '--p': `${ring.left}%`, '--red-end': `${ring.red}%`, '--yellow-end': `${ring.yellow}%` } as CSSProperties
  return (
    <div className={`timer-face timer-face--${size}${championship.image ? ' timer-face--with-logo' : ''}`} data-state={state} data-phase={timerPhase(timer, now)} data-paused={timer.status === 'paused' || undefined} data-testid="timer-face" style={style}>
      <div className="timer-face__ring">
        <div className="timer-face__inner">
          {championship.image && (
            <img className="timer-face__logo" src={imageSrc(championship.image)} alt="" data-testid="timer-face-logo" />
          )}
          <time className="timer-face__time">{formatTime(remainingAt(timer, now))}</time>
          <span className="timer-face__status">{faceLabel(championship, now, size)}</span>
        </div>
      </div>
    </div>
  )
}

/**
 * The line under the time. On the TV, a running round says when it ends on the wall clock
 * ("Termina às 21:32"): the ring already shows it is running, and players plan by the clock.
 */
function faceLabel(c: Championship, now: number, size: Props['size']): string {
  const left = remainingAt(c.timer, now)
  if (size === 'tv' && c.timer.status === 'running' && left > 0) return `Termina às ${formatClock(now + left)}`
  return statusLabel(c.timer, now)
}
