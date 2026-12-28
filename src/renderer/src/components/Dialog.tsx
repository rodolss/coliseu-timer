import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Open dialogs, innermost last: only the top one reacts to Escape. */
const openDialogs: number[] = []
let nextDialogId = 0

interface DialogProps {
  title: string
  kicker?: string
  onClose: () => void
  children: ReactNode
  actions?: ReactNode
  wide?: boolean
  /** Extra large: for a whole calendar month. */
  xl?: boolean
  /** An extra class on the dialog box (a screen with its own width). */
  className?: string
}

export function Dialog({ title, kicker, onClose, children, actions, wide = false, xl = false, className }: DialogProps) {
  const titleId = useId()
  const stackId = useRef(0)
  if (stackId.current === 0) stackId.current = ++nextDialogId
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const id = stackId.current
    openDialogs.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openDialogs[openDialogs.length - 1] === id) onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openDialogs.splice(openDialogs.indexOf(id), 1)
    }
  }, [])

  // Rendered on the page itself, not inside the card that opened it: a card that lifts on hover
  // (transform) would otherwise become the frame of this fixed overlay and squeeze it inside.
  return createPortal(
    <div
      className="dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className={`dialog${wide ? ' dialog--wide' : ''}${xl ? ' dialog--xl' : ''}${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="dialog__head">
          <div>
            {kicker && <p className="kicker">{kicker}</p>}
            <h2 className="dialog__title" id={titleId}>
              {title}
            </h2>
          </div>
          <button type="button" className="dialog__close" aria-label="Fechar janela" title="Fechar (Esc)" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <div className="dialog__body">{children}</div>
        {actions && <div className="dialog__actions">{actions}</div>}
      </section>
    </div>,
    document.body
  )
}

interface ConfirmProps {
  title: string
  children?: ReactNode
  confirmLabel: string
  /** For when the action itself is called cancelling. */
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ title, children, confirmLabel, cancelLabel = 'Cancelar', danger = false, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      actions={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className={danger ? 'btn btn--danger' : 'btn btn--primary'} onClick={onConfirm} autoFocus>
            {confirmLabel}
          </button>
        </>
      }
    >
      {children}
    </Dialog>
  )
}
