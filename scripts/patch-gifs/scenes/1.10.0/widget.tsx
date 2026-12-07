import { useEffect, useRef, useState } from 'react'
import { widgetSize } from '@shared/widget'
import { WidgetView } from '@renderer/views/WidgetView'
import type { Scene } from '../scene'
import { floor, lorcana, running, store } from './store'

const TASKBAR = 48

/**
 * A Windows desktop with the timer widget above the clock. In the program the main process moves
 * the widget's window with the mouse; here the scene moves it, when the widget says it is dragged.
 */
function View() {
  const size = widgetSize(3)
  const [pos, setPos] = useState({ x: window.innerWidth - size.width - 12, y: window.innerHeight - TASKBAR - size.height - 12 })
  const grab = useRef<{ dx: number; dy: number } | null>(null)
  const mouse = useRef({ x: 0, y: 0 })
  useEffect(() => {
    const move = (e: MouseEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY }
      const g = grab.current
      if (g) setPos({ x: e.clientX - g.dx, y: e.clientY - g.dy })
    }
    const drag = (e: Event) => {
      const phase = (e as CustomEvent<'start' | 'end'>).detail
      if (phase === 'end') grab.current = null
      else
        setPos((p) => {
          grab.current = { dx: mouse.current.x - p.x, dy: mouse.current.y - p.y }
          return p
        })
    }
    window.addEventListener('mousemove', move, true)
    window.addEventListener('scene:widget-drag', drag)
    return () => {
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('scene:widget-drag', drag)
    }
  }, [])
  const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="desk">
      <style>{DESK_CSS}</style>
      <div className="desk__window">
        <span className="desk__bar">
          <i />
          <i />
          <i />
        </span>
        <span className="desk__doc" />
      </div>
      <div className="desk__widget" style={{ left: pos.x, top: pos.y, width: size.width, height: size.height }}>
        <WidgetView />
      </div>
      <footer className="desk__taskbar">
        <span className="desk__apps">
          {['#3b82f6', '#e10613', '#f59e0b', '#22c55e', '#a855f7'].map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
        </span>
        <span className="desk__clock">
          {time}
          <small>{new Date().toLocaleDateString('pt-BR')}</small>
        </span>
      </footer>
    </div>
  )
}

const DESK_CSS = `
.desk { position: fixed; inset: 0; overflow: hidden; background:
  radial-gradient(70% 90% at 75% 20%, #1d4ed8 0%, transparent 60%),
  radial-gradient(60% 80% at 15% 85%, #7c3aed 0%, transparent 55%),
  linear-gradient(160deg, #0b1636, #120a2a); }
.desk__window { position: absolute; left: 90px; top: 70px; width: 560px; height: 380px; border-radius: 10px; overflow: hidden;
  background: rgba(245, 245, 245, 0.92); box-shadow: 0 30px 60px rgba(0,0,0,.45); }
.desk__bar { display: flex; gap: 7px; padding: 11px 14px; background: #e9e9ee; }
.desk__bar i { width: 11px; height: 11px; border-radius: 50%; background: #c9c9d2; }
.desk__doc { position: absolute; inset: 52px 26px 26px; background:
  repeating-linear-gradient(180deg, #d9d9e0 0 10px, transparent 10px 26px); opacity: .7; }
.desk__widget { position: absolute; }
.desk__taskbar { position: absolute; left: 0; right: 0; bottom: 0; height: ${TASKBAR}px; display: flex; align-items: center;
  justify-content: center; background: rgba(22, 24, 34, 0.86); backdrop-filter: blur(20px); border-top: 1px solid rgba(255,255,255,.08); }
.desk__apps { display: flex; gap: 10px; }
.desk__apps i { width: 26px; height: 26px; border-radius: 7px; opacity: .9; }
.desk__clock { position: absolute; right: 18px; display: grid; justify-items: end; color: #fff; font: 600 12px 'Segoe UI', sans-serif; }
.desk__clock small { font-weight: 400; opacity: .8; }
`

const scene: Scene = {
  state: () => {
    const s = store()
    return { ...s, championships: [...floor(s), running(lorcana(s, { players: 24, firstTable: 14 }), 6)] }
  },
  View
}

export default scene
