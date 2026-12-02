import { useEffect, type CSSProperties } from 'react'
import { formatTime, visualState } from '@shared/format'
import type { Championship } from '@shared/model'
import { remainingAt } from '@shared/timer'
import { WIDGET_MAX_ROWS, widgetChampionships } from '@shared/widget'
import { api } from '../api'
import { useAppState, useNow } from '../hooks'
import { imageSrc } from '../media'
import '../styles/widget.css'

/**
 * The desktop widget: a small always-on-top card above the Windows clock, with each running
 * championship's game logo, its format and the time left. It shows while the panel is not in
 * front; a click brings the panel back.
 */
export function WidgetView() {
  const state = useAppState()
  const now = useNow()
  // The window is transparent: nothing of the page's own backdrop may show behind the cards.
  useEffect(() => {
    document.documentElement.classList.add('widget-root')
  }, [])
  const rows = state ? widgetChampionships(state).slice(0, WIDGET_MAX_ROWS) : []
  return (
    <button type="button" className="widget" onClick={() => api().focusPanel()} title="Abrir o painel" aria-label="Abrir o painel">
      {rows.map((c) => (
        <Row key={c.id} championship={c} now={now} />
      ))}
    </button>
  )
}

function Row({ championship: c, now }: { championship: Championship; now: number }) {
  const state = visualState(c.timer, now)
  // Paused in any phase, extra time included (there the colour says "extra time", not "paused").
  const paused = c.timer.status === 'paused'
  return (
    <span className="widget__row" data-state={state} data-paused={paused || undefined} style={{ '--c': c.color } as CSSProperties}>
      <span className="widget__logo">{c.image ? <img src={imageSrc(c.image)} alt="" /> : <span className="color-dot" />}</span>
      <span className="widget__text">
        <span className="widget__name">{c.name}</span>
        {paused && (
          <span className="widget__status" data-testid="widget-paused">
            <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true">
              <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
            </svg>
            {state === 'overtime' ? 'Pausado · extra' : 'Pausado'}
          </span>
        )}
      </span>
      <time className="widget__time">{formatTime(remainingAt(c.timer, now))}</time>
    </span>
  )
}
