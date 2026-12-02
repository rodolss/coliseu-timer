import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface MenuProps {
  /** What the button shows. */
  label: ReactNode
  /** The button's name for screen readers and tests, when it shows only an icon. */
  ariaLabel?: string
  title?: string
  className?: string
  disabled?: boolean
  /** Which side of the button the menu lines up with. */
  align?: 'start' | 'end'
  /** The menu's name for screen readers. */
  menuLabel?: string
  /** An extra class on the floating menu (e.g. a wider one). */
  menuClassName?: string
  /** The menu's items; `close` closes it (after an item is picked). */
  children: (close: () => void) => ReactNode
}

/**
 * A button that opens a small menu of actions. The menu floats over the whole window (it is never
 * cut by a scrolling list), closes on a click elsewhere, on Esc, or when an item is picked.
 */
export function Menu({ label, ariaLabel, title, className = 'btn btn--ghost', disabled = false, align = 'end', menuLabel, menuClassName, children }: MenuProps) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', top: 0, left: 0, visibility: 'hidden' })
  const close = () => {
    setOpen(false)
    setStyle({ position: 'fixed', top: 0, left: 0, visibility: 'hidden' })
  }

  // Placed after it is drawn, by its real size: below the button when it fits, above when there is
  // more room there, and scrolling inside when the window is too short for the whole list.
  useLayoutEffect(() => {
    if (!open || !button.current) return
    const r = button.current.getBoundingClientRect()
    const height = list.current?.scrollHeight ?? 0
    const width = list.current?.offsetWidth ?? 280
    const margin = 8
    const below = window.innerHeight - r.bottom - margin - 6
    const above = r.top - margin - 6
    const placeBelow = height <= below || below >= above
    setStyle({
      position: 'fixed',
      ...(placeBelow ? { top: r.bottom + 6, maxHeight: below } : { bottom: window.innerHeight - r.top + 6, maxHeight: above }),
      ...(align === 'end' ? { right: Math.max(margin, Math.min(window.innerWidth - r.right, window.innerWidth - width - margin)) } : { left: Math.max(margin, Math.min(r.left, window.innerWidth - width - margin)) })
    })
  }, [open, align])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (!list.current?.contains(target) && !button.current?.contains(target)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
        button.current?.focus()
      }
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={ariaLabel}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
      </button>
      {open &&
        createPortal(
          <div ref={list} className={`menu${menuClassName ? ` ${menuClassName}` : ''}`} role="menu" aria-label={menuLabel} style={style}>
            {children(close)}
          </div>,
          document.body
        )}
    </>
  )
}

interface ItemProps {
  icon?: ReactNode
  children: ReactNode
  /** A second, quieter line. */
  hint?: ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** A choice that is on (a check mark shows). */
  checked?: boolean
}

export function MenuItem({ icon, children, hint, onSelect, danger = false, disabled = false, checked }: ItemProps) {
  return (
    <button
      type="button"
      role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={checked}
      className={`menu__item${danger ? ' menu__item--danger' : ''}`}
      disabled={disabled}
      onClick={onSelect}
    >
      <span className="menu__icon" aria-hidden="true">
        {checked !== undefined ? (checked ? '✓' : '') : icon}
      </span>
      <span className="menu__text">
        {children}
        {hint && <small>{hint}</small>}
      </span>
    </button>
  )
}

export const MenuDivider = () => <div className="menu__divider" role="separator" />

export const MenuLabel = ({ children }: { children: ReactNode }) => <div className="menu__label">{children}</div>
