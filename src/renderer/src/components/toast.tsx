import { useEffect, useState } from 'react'
import { CheckIcon } from './icons'

/**
 * Small confirmations after an action ("Mensagem enviada para todas as TVs"): they appear at the
 * bottom of the panel and leave by themselves. Any part of the panel calls toast(); the Toaster
 * (once, in the panel) shows them.
 */
type Listener = (text: string, ms: number) => void
const listeners = new Set<Listener>()

const TOAST_MS = 3200

/** Shows a message for a few seconds (or ms, for one that must not be missed). */
export function toast(text: string, ms = TOAST_MS): void {
  for (const listener of listeners) listener(text, ms)
}

export function Toaster() {
  const [items, setItems] = useState<{ id: number; text: string }[]>([])
  useEffect(() => {
    let next = 0
    const add: Listener = (text, ms) => {
      const id = ++next
      setItems((list) => [...list.slice(-2), { id, text }])
      window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), ms)
    }
    listeners.add(add)
    return () => {
      listeners.delete(add)
    }
  }, [])
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="toast">
          <CheckIcon />
          {t.text}
        </div>
      ))}
    </div>
  )
}
