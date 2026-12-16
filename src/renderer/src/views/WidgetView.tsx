import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { formatTime, timerPhase, visualState } from '@shared/format'
import type { Championship } from '@shared/model'
import { remainingAt } from '@shared/timer'
import { WIDGET_MAX_ROWS, widgetChampionships } from '@shared/widget'
import { api } from '../api'
import { useAppState, useLiteClass, useNow } from '../hooks'
import { imageSrc } from '../media'
import '../styles/widget.css'
import '../styles/lite.css'

/** How far (in pixels) the mouse may move while pressed and still count as a click. */
const CLICK_SLOP = 4

/**
 * The desktop widget: a small always-on-top card, above the Windows clock until the organizer
 * drags it elsewhere, with each championship's game logo, its format and the time left. It shows
 * while the panel is not in front; a click brings the panel back.
 */
export function WidgetView() {
  const state = useAppState()
  // Once a second, at the start of it: the widget shares the TVs' process, which spread their
  // redraws over the rest of the second (see TvView).
  const now = useNow(1000, { phaseMs: 0 })
  useLiteClass(state?.settings.liteMode ?? false)
  // The window is transparent: nothing of the page's own backdrop may show behind the cards.
  useEffect(() => {
    document.documentElement.classList.add('widget-root')
  }, [])
  const rows = state ? widgetChampionships(state).slice(0, WIDGET_MAX_ROWS) : []
  const drag = useWidgetDrag()
  return (
    <button
      type="button"
      className="widget"
      {...drag.handlers}
      // Grabbing the game logo must move the widget, not start the browser's drag of the picture
      // (that would cancel the pointer and stop the widget's drag at once).
      onDragStart={(e) => e.preventDefault()}
      onClick={() => {
        if (!drag.consumeDrag()) api().focusPanel()
      }}
      title="Abrir o painel"
      aria-label="Abrir o painel"
    >
      {rows.map((c) => (
        <Row key={c.id} championship={c} now={now} />
      ))}
    </button>
  )
}

/**
 * Press and move past a few pixels: the widget is dragged (the main process moves the window with
 * the cursor). Press and let go in place: a click.
 */
function useWidgetDrag() {
  const press = useRef<{ x: number; y: number } | null>(null)
  const dragging = useRef(false)
  // The click that comes with the release that ends a drag must not open the panel.
  const dragged = useRef(false)

  const finish = (): void => {
    if (dragging.current) {
      dragging.current = false
      dragged.current = true
      api().widgetDrag('end')
    }
    press.current = null
  }

  return {
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return
        press.current = { x: e.screenX, y: e.screenY }
        dragged.current = false
        e.currentTarget.setPointerCapture?.(e.pointerId)
      },
      onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
        if (!press.current) return
        // The release happened somewhere this page did not hear about.
        if ((e.buttons & 1) === 0) return finish()
        if (dragging.current) return
        if (Math.hypot(e.screenX - press.current.x, e.screenY - press.current.y) > CLICK_SLOP) {
          dragging.current = true
          api().widgetDrag('start')
        }
      },
      onPointerUp: finish,
      onPointerCancel: finish
    },
    consumeDrag: (): boolean => {
      const was = dragged.current
      dragged.current = false
      return was
    }
  }
}

function Row({ championship: c, now }: { championship: Championship; now: number }) {
  const state = visualState(c.timer, now)
  // Paused in any phase, extra time included (there the colour says "extra time", not "paused").
  const paused = c.timer.status === 'paused'
  const ready = c.startedAt === null && c.timer.status === 'ready'
  return (
    <span className="widget__row" data-state={state} data-phase={timerPhase(c.timer, now)} data-paused={paused || undefined} style={{ '--c': c.color } as CSSProperties}>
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
        {ready && (
          <span className="widget__status widget__status--ready" data-testid="widget-ready">
            Pronto
          </span>
        )}
      </span>
      <time className="widget__time">{formatTime(remainingAt(c.timer, now))}</time>
    </span>
  )
}
