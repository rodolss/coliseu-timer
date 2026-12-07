import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

interface Ripple {
  id: number
  x: number
  y: number
}

/**
 * The mouse, drawn: a hidden window has no cursor of its own, so the recording would show things
 * happen by themselves. It follows the mouse the recorder moves, and rings where it clicks.
 */
export function Cursor() {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [down, setDown] = useState(false)
  const [ripples, setRipples] = useState<Ripple[]>([])
  useEffect(() => {
    let next = 0
    const move = (e: MouseEvent) => setPos({ x: e.clientX, y: e.clientY })
    const press = (e: MouseEvent) => {
      const id = ++next
      setDown(true)
      setRipples((r) => [...r, { id, x: e.clientX, y: e.clientY }])
      window.setTimeout(() => setRipples((r) => r.filter((p) => p.id !== id)), 650)
    }
    const release = () => setDown(false)
    window.addEventListener('mousemove', move, true)
    window.addEventListener('mousedown', press, true)
    window.addEventListener('mouseup', release, true)
    return () => {
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('mousedown', press, true)
      window.removeEventListener('mouseup', release, true)
    }
  }, [])
  return createPortal(
    <>
      {ripples.map((r) => (
        <span key={r.id} className="scene-ripple" style={{ left: r.x, top: r.y }} />
      ))}
      {pos && (
        <span className="scene-cursor" data-down={down || undefined} style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}>
          <svg viewBox="0 0 24 24" width="26" height="26">
            <path d="M4 2.5v17.2l4.6-4.4 3 6.8 3.1-1.4-3-6.7h6.4z" fill="#fff" stroke="#111" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </>,
    document.body
  )
}
