import type { CSSProperties } from 'react'
import { formatTime, progressPercent, statusLabel, visualState } from '@shared/format'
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
  const style = { '--c': color, '--p': `${progressPercent(timer, now)}%` } as CSSProperties
  return (
    <div className={`timer-face timer-face--${size}${championship.image ? ' timer-face--with-logo' : ''}`} data-state={state} data-testid="timer-face" style={style}>
      <div className="timer-face__ring">
        <div className="timer-face__inner">
          {championship.image && (
            <img className="timer-face__logo" src={imageSrc(championship.image)} alt="" data-testid="timer-face-logo" />
          )}
          <time className="timer-face__time">{formatTime(remainingAt(timer, now))}</time>
          <span className="timer-face__status">{statusLabel(timer, now)}</span>
        </div>
      </div>
    </div>
  )
}
