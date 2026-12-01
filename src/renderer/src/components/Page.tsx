import type { ReactNode } from 'react'

/**
 * A page of the organizer screen (Calendário, Modelos, Histórico, Configurações): it takes the
 * whole working area beside the menu, with its title and actions on top. Forms still open as
 * dialogs over it.
 */
export function Page({ title, subtitle, actions, children, className }: { title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`page${className ? ` ${className}` : ''}`} aria-label={title}>
      <header className="page-head">
        <div className="page-head__text">
          <h1 className="page-head__title">{title}</h1>
          {subtitle && <p className="page-head__summary">{subtitle}</p>}
        </div>
        {actions && <div className="page-head__actions">{actions}</div>}
      </header>
      <div className="page__body">{children}</div>
    </section>
  )
}
