import { useEffect, useRef, useState } from 'react'
import type { ChangeKind, PatchNote } from '@shared/patch-notes'
import { Dialog } from '../components/Dialog'
import { patchMedia } from '../patch-media'

const KIND_LABEL: Record<ChangeKind, string> = { novo: 'Novo', melhoria: 'Melhoria', correcao: 'Correção' }

interface Props {
  notes: PatchNote
  onClose: () => void
  /** Where a change's animation comes from (the shipped GIFs; tests give their own). */
  mediaSrc?: (name: string) => string | null
}

/**
 * What is new in this version, one change per page: its animation, what it is, what it does and
 * where to find it. Shown once, the first time the program opens after an update (and again from
 * the version under the clock). The steps, the buttons and the arrow keys turn the pages.
 */
export function PatchNotesDialog({ notes, onClose, mediaSrc = patchMedia }: Props) {
  const total = notes.items.length
  const [page, setPage] = useState(0)
  // Which way the last turn went: the new page slides in from that side.
  const [dir, setDir] = useState<'next' | 'prev'>('next')
  const go = (to: number) => {
    const next = Math.min(total - 1, Math.max(0, to))
    setDir(next < page ? 'prev' : 'next')
    setPage(next)
  }
  // The arrow keys listen once, and always turn from the page open now.
  const goRef = useRef(go)
  goRef.current = go
  const pageRef = useRef(page)
  pageRef.current = page

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goRef.current(pageRef.current + 1)
      else if (e.key === 'ArrowLeft') goRef.current(pageRef.current - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const item = notes.items[page]!
  const src = item.media ? mediaSrc(item.media) : null
  const last = page === total - 1

  return (
    <Dialog
      title={`Novidades da versão ${notes.version}`}
      kicker="Programa atualizado"
      onClose={onClose}
      className="patch-dialog"
      actions={
        <>
          {total > 1 && (
            <nav className="patch-steps dialog__actions-left" aria-label="Novidades">
              {notes.items.map((it, i) => (
                <button
                  key={it.heading}
                  type="button"
                  className="patch-steps__step"
                  aria-label={it.heading}
                  title={it.heading}
                  aria-current={i === page ? 'step' : undefined}
                  data-seen={i < page || undefined}
                  onClick={() => go(i)}
                />
              ))}
            </nav>
          )}
          {total > 1 && (
            <button type="button" className="btn btn--ghost" disabled={page === 0} onClick={() => go(page - 1)}>
              Anterior
            </button>
          )}
          {last ? (
            <button type="button" className="btn btn--primary" onClick={onClose} autoFocus>
              Entendi
            </button>
          ) : (
            <button type="button" className="btn btn--primary patch-dialog__next" onClick={() => go(page + 1)} autoFocus>
              Próxima
            </button>
          )}
        </>
      }
    >
      <p className="patch-dialog__headline">{notes.title}</p>
      <article key={page} className="patch-page" data-dir={dir} data-kind={item.kind ?? 'novo'} aria-live="polite">
        <figure className="patch-page__media">
          {src ? (
            <img src={src} alt={item.heading} />
          ) : (
            <div className="patch-poster" data-testid="patch-poster" aria-hidden="true">
              <KindIcon kind={item.kind ?? 'novo'} />
              <span className="patch-poster__number">{String(page + 1).padStart(2, '0')}</span>
            </div>
          )}
        </figure>
        <div className="patch-page__text">
          <p className="patch-page__meta">
            {item.kind && <span className="patch-tag">{KIND_LABEL[item.kind]}</span>}
            <span className="patch-page__count">
              {page + 1} de {total}
            </span>
          </p>
          <h3 className="patch-page__heading">{item.heading}</h3>
          <p className="patch-page__body">{item.text}</p>
          {item.where && (
            <p className="patch-page__where">
              <span className="patch-page__where-label">Onde</span>
              <span>{item.where}</span>
            </p>
          )}
        </div>
      </article>
    </Dialog>
  )
}

/** A sparkle for something new, an arrow up for an improvement, a check for a fix. */
function KindIcon({ kind }: { kind: ChangeKind }) {
  return (
    <svg className="patch-poster__icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {kind === 'novo' && <path d="M24 6l4.2 11.8L40 22l-11.8 4.2L24 38l-4.2-11.8L8 22l11.8-4.2zM38 6v6M35 9h6M10 34v6M7 37h6" />}
      {kind === 'melhoria' && <path d="M24 40V10M12 22L24 10l12 12M10 40h28" />}
      {kind === 'correcao' && <path d="M10 25l9 9 19-20M24 44a20 20 0 1 1 0-40 20 20 0 0 1 0 40z" />}
    </svg>
  )
}
