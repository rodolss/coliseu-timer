import type { ReactNode } from 'react'
import { Dialog } from './Dialog'
import { Page } from './Page'

interface FrameProps {
  /** 'page': a page of the organizer screen (from the side menu); 'dialog': a window over it. */
  variant: 'page' | 'dialog'
  title: string
  kicker?: string
  /** The line under a page's title (a dialog shows the kicker instead). */
  subtitle?: ReactNode
  /** The dialog's buttons (Fechar…). */
  actions?: ReactNode
  /** The page's buttons, on the right of its title. */
  pageActions?: ReactNode
  onClose: () => void
  wide?: boolean
  xl?: boolean
  className?: string
  children: ReactNode
}

/** The same screen shown as a page of the panel or as a window over it. */
export function Frame({ variant, title, kicker, subtitle, actions, pageActions, onClose, wide, xl, className, children }: FrameProps) {
  if (variant === 'page') {
    return (
      <Page title={title} subtitle={subtitle ?? kicker} actions={pageActions} className={className}>
        {children}
      </Page>
    )
  }
  return (
    <Dialog title={title} kicker={kicker} onClose={onClose} actions={actions} wide={wide} xl={xl} className={className}>
      {children}
    </Dialog>
  )
}
