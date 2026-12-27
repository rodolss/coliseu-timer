import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'

/** What an option means: its name and a sentence or two. */
export type HelpItem = readonly [name: string, text: string]

/** Closes the explanation that is open: only one shows at a time. */
let closeOpen: (() => void) | null = null

/** Beside the "?", below it, or above when it is low on the window. */
function placeBeside(el: HTMLElement): CSSProperties {
  const r = el.getBoundingClientRect()
  const left = Math.max(12, Math.min(r.left - 12, window.innerWidth - 372))
  return r.bottom > window.innerHeight * 0.6 ? { left, bottom: window.innerHeight - r.top + 8 } : { left, top: r.bottom + 8 }
}

/** A "?" that explains, on a click, what each option of a line means. A click elsewhere or Esc closes it. */
export function HelpTip({ topic, items }: { topic: string; items: readonly HelpItem[] }) {
  const button = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const open = place !== null

  useEffect(() => {
    if (!open) return
    const close = () => setPlace(null)
    closeOpen?.()
    closeOpen = close
    const onPointer = (e: PointerEvent) => {
      const at = e.target as Node
      if (!button.current?.contains(at) && !box.current?.contains(at)) close()
    }
    // Before the window's own Esc: that would close the whole dialog.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      if (closeOpen === close) closeOpen = null
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <>
      <button ref={button} type="button" className="help-tip" aria-label={`Ajuda: ${topic}`} aria-expanded={open} title="O que é isto?" onClick={() => setPlace(open || !button.current ? null : placeBeside(button.current))}>
        ?
      </button>
      {place &&
        createPortal(
          <div ref={box} className="help-tip__box" role="note" aria-label={topic} style={place}>
            <strong>{topic}</strong>
            <dl>
              {items.map(([name, text]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </div>,
          document.body
        )}
    </>
  )
}
