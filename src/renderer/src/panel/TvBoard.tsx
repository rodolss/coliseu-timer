import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { startLockedUntil } from '@shared/commands'
import { assignDisplays, type DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import { dispatch } from '../api'
import { cardAt, moveTo, tvMoveTarget, type Point } from './reorder'
import { TvCard } from './TvCard'

interface Props {
  state: AppState
  now: number
  displays: DisplayInfo[] | null
  onOpenSettings: () => void
  onTvSettings: (tvId: string) => void
}

/** Pixels the pointer must move before a press on a title becomes a drag (so a click stays a click). */
const DRAG_THRESHOLD = 6
// Ease-in-out: the motion is spread over the whole duration, so the slide reads as slow and smooth.
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'
const SHIFT_MS = 840
const SETTLE_MS = 720

interface Drag {
  id: string
  /** Where the pointer grabbed the card, relative to its top-left corner. */
  grab: Point
  start: Point
  pointer: Point
  active: boolean
  order: string[]
  /** The card the pointer is over now: the order changes only when it enters another one. */
  over: string | null
}

/**
 * The TVs of the screens connected right now. A TV whose screen is unplugged leaves the board and
 * comes back by itself (with its name, championships and settings) when the screen returns; those
 * are listed below and can be forgotten. In test mode every TV shows, as a window.
 *
 * TVs are reordered by dragging a card by its title: the card floats under the pointer and the
 * others glide out of its way.
 */
export function TvBoard({ state, now, displays, onTvSettings }: Props) {
  const testMode = state.settings.testMode
  const assigned = displays ? assignDisplays(state.tvs, displays) : null
  // Connected = its screen is plugged in (the computer's own screen counts: it is shown too).
  const connected = (tvId: string) => !!assigned?.get(tvId)
  // Until the screens are known, show every TV rather than flashing an empty board.
  // The computer's own screen (primary) can be hidden from the panel; its TV keeps working.
  const isMain = (tvId: string) => assigned?.get(tvId)?.primary === true
  const mainTv = state.tvs.find((tv) => isMain(tv.id))
  const mainHidden = state.settings.hideMainTv && !!mainTv
  const visible = mainHidden ? state.tvs.filter((tv) => tv.id !== mainTv.id) : state.tvs
  const shown = testMode || !assigned ? visible : visible.filter((tv) => connected(tv.id))
  const unplugged = testMode || !assigned ? [] : state.tvs.filter((tv) => !connected(tv.id))
  const shownIds = shown.map((tv) => tv.id)

  const [drag, setDrag] = useState<Drag | null>(null)
  // With one or two TVs every card is open. With more, the cards close to one line each and only
  // the one the organizer opens shows its preview and message, so the whole list fits on screen.
  const compact = shown.length > 2
  const [openTv, setOpenTv] = useState<string | null>(null)
  const isOpen = (tvId: string) => !compact || openTv === tvId
  const toggle = (tvId: string) => setOpenTv((current) => (current === tvId ? null : tvId))
  // After a drop, keep the new order on screen until the saved order arrives from the main process.
  const [dropped, setDropped] = useState<string[] | null>(null)
  if (dropped && dropped.join('|') === shownIds.join('|')) setDropped(null)

  const boardRef = useRef<HTMLDivElement>(null)
  const cards = useRef(new Map<string, HTMLDivElement>())
  const lastPos = useRef(new Map<string, Point>())

  const order = drag?.active ? drag.order : (dropped ?? shownIds)
  const byId = new Map(shown.map((tv) => [tv.id, tv]))
  const ordered = order.map((id) => byId.get(id)).filter((tv) => tv !== undefined)

  const startDrag = (tvId: string, e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('button, input, select, textarea, a')) return
    const rect = cards.current.get(tvId)?.getBoundingClientRect()
    const pointer = { x: e.clientX, y: e.clientY }
    setDrag({
      id: tvId,
      grab: { x: pointer.x - (rect?.left ?? 0), y: pointer.y - (rect?.top ?? 0) },
      start: pointer,
      pointer,
      active: false,
      order: shownIds,
      over: null
    })
  }

  /** The dropped card glides from where it floated into its slot. */
  const settle = (id: string) => {
    const el = cards.current.get(id)
    if (!el) return
    el.style.transition = `transform ${SETTLE_MS}ms ${EASE}, box-shadow ${SETTLE_MS}ms ${EASE}`
    el.style.transform = ''
    el.classList.remove('tv-slot-wrap--lifted')
  }

  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const pointer = { x: e.clientX, y: e.clientY }
      setDrag((d) => {
        if (!d) return d
        const active = d.active || Math.hypot(pointer.x - d.start.x, pointer.y - d.start.y) >= DRAG_THRESHOLD
        if (!active) return d
        const others = d.order
          .filter((id) => id !== d.id)
          .flatMap((id) => {
            const el = cards.current.get(id)
            return el ? [{ id, rect: el.getBoundingClientRect() }] : []
          })
        const over = cardAt(pointer, others)
        // Swap only on entering a card: the card that just moved away slides under the pointer for a
        // moment, and must not swap straight back.
        const order = over && over !== d.over ? moveTo(d.order, d.id, d.order.indexOf(over)) : d.order
        return { ...d, active: true, pointer, order, over }
      })
    }
    const up = () => {
      setDrag((d) => {
        if (d?.active) {
          const target = tvMoveTarget(
            state.tvs.map((tv) => tv.id),
            shownIds,
            d.id,
            d.order
          )
          if (target) {
            dispatch({ type: 'tv/move', ...target })
            setDropped(d.order)
          }
          settle(d.id)
        }
        return null
      })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    // Re-subscribe only when a drag starts or ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null])

  // Animate every layout change (FLIP): cards slide from where they were to where they are now;
  // the dragged card follows the pointer.
  useLayoutEffect(() => {
    const board = boardRef.current?.getBoundingClientRect()
    for (const [id, el] of cards.current) {
      const slot = { x: el.offsetLeft, y: el.offsetTop }
      if (drag?.active && id === drag.id) {
        const x = drag.pointer.x - drag.grab.x - ((board?.left ?? 0) + slot.x)
        const y = drag.pointer.y - drag.grab.y - ((board?.top ?? 0) + slot.y)
        el.style.transition = 'box-shadow 200ms ease'
        el.style.transform = `translate(${x}px, ${y}px) scale(1.035)`
        el.classList.add('tv-slot-wrap--lifted')
      } else {
        const before = lastPos.current.get(id)
        if (before && (before.x !== slot.x || before.y !== slot.y)) {
          el.style.transition = 'none'
          el.style.transform = `translate(${before.x - slot.x}px, ${before.y - slot.y}px)`
          void el.offsetWidth // apply the starting point before animating to the slot
          el.style.transition = `transform ${SHIFT_MS}ms ${EASE}`
          el.style.transform = ''
        }
      }
      lastPos.current.set(id, slot)
    }
  })

  return (
    <>
      {shown.length === 0 ? (
        <div className="empty-hint">
          <p>Nenhuma tela de TV conectada. Ligue uma TV ao computador (modo “Estender”): ela aparece aqui sozinha.</p>
        </div>
      ) : (
        <div className={`tv-board${drag?.active ? ' tv-board--dragging' : ''}`} ref={boardRef}>
          {ordered.map((tv) => (
            <div
              key={tv.id}
              className="tv-slot-wrap"
              data-tv-id={tv.id}
              // React detaches and re-attaches this ref on every render: keep the last known place
              // (lastPos) here, or the cards would have nowhere to glide from and would just jump.
              ref={(el) => {
                if (el) cards.current.set(tv.id, el)
                else cards.current.delete(tv.id)
              }}
            >
              <TvCard
                tv={tv}
                championships={state.championships}
                now={now}
                display={assigned ? (assigned.get(tv.id) ?? null) : undefined}
                testMode={testMode}
                onSettings={() => onTvSettings(tv.id)}
                onHide={isMain(tv.id) ? () => dispatch({ type: 'settings/update', patch: { hideMainTv: true } }) : undefined}
                onTitlePointerDown={(e) => startDrag(tv.id, e)}
                startLockedUntil={(id) => startLockedUntil(state, id, now)}
                collapsible={compact}
                open={isOpen(tv.id)}
                onToggle={() => toggle(tv.id)}
              />
            </div>
          ))}
        </div>
      )}
      {mainHidden && mainTv && (
        <p className="tv-board__unplugged">
          {mainTv.name} oculta. Continua funcionando.{' '}
          <button type="button" className="link-danger" onClick={() => dispatch({ type: 'settings/update', patch: { hideMainTv: false } })}>
            Mostrar {mainTv.name}
          </button>
        </p>
      )}
      {unplugged.length > 0 && (
        <p className="tv-board__unplugged">
          Sem tela conectada: {unplugged.map((tv) => tv.name).join(', ')}. Voltam sozinhas quando a tela for conectada.{' '}
          {unplugged.map((tv) => (
            <button key={tv.id} type="button" className="link-danger" onClick={() => dispatch({ type: 'tv/remove', id: tv.id })}>
              Esquecer {tv.name}
            </button>
          ))}
        </p>
      )}
    </>
  )
}
