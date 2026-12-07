import type { CSSProperties, ReactNode } from 'react'
import type { Preset } from '@shared/model'
import { imageSrc } from '../media'

/**
 * The pieces both ways of making a tournament share (a championship now, or an event on the
 * calendar): the game picker, numbered blocks, and the summary beside the form. Same look, same
 * reading order: what (game, format) → when / how long → details.
 */

/** The games as logos to click. `blank` adds a "from scratch" choice (value ''). */
export function GameTiles({
  presets,
  value,
  onPick,
  blank = false
}: {
  presets: Preset[]
  value: string | null
  onPick: (presetId: string) => void
  blank?: boolean
}) {
  return (
    <div className="game-tiles" role="radiogroup" aria-label="Jogo">
      {presets.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={p.id === value}
          aria-label={p.name}
          title={p.name}
          className="game-tile"
          style={{ '--c': p.color } as CSSProperties}
          onClick={() => onPick(p.id)}
        >
          {p.image ? <img src={imageSrc(p.image)} alt="" /> : <span>{p.name}</span>}
        </button>
      ))}
      {blank && (
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          aria-label="Sem modelo (do zero)"
          title="Sem modelo: começar do zero"
          className="game-tile game-tile--blank"
          onClick={() => onPick('')}
        >
          <span>Do zero</span>
        </button>
      )}
    </div>
  )
}

/** A numbered part of the form, with an optional action on the right of its title. */
export function FormBlock({ step, title, action, children }: { step: number; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="form-block">
      <header className="form-block__head">
        <span className="form-block__step" aria-hidden="true">
          {step}
        </span>
        <h3 className="form-block__title">{title}</h3>
        {action && <span className="form-block__action">{action}</span>}
      </header>
      <div className="form-block__body">{children}</div>
    </section>
  )
}

/** What this tournament will be, beside the form: it updates while the operator fills it. */
export function SummaryCard({
  preset,
  title,
  rows
}: {
  /** The game: its color, logo and name (a model, or a tournament's own). */
  preset: Pick<Preset, 'color' | 'image' | 'name'> | null | undefined
  title: string
  rows: { label: string; value: string }[]
}) {
  return (
    <aside className="summary" style={{ '--c': preset?.color ?? 'var(--red)' } as CSSProperties} aria-label="Resumo">
      <div className="summary__game">
        {preset?.image ? <img src={imageSrc(preset.image)} alt="" /> : <span className="summary__nogame" aria-hidden="true" />}
        <p className="summary__game-name">{preset?.name ?? 'Sem jogo'}</p>
      </div>
      <h4 className="summary__title">{title || 'Escolha o formato'}</h4>
      <dl className="summary__rows">
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  )
}

/** "50 min", "1h 30min": how long a round (or the extra time) lasts. */
export function minutesLabel(ms: number): string {
  const total = Math.round(ms / 60_000)
  if (total < 60) return `${total} min`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m === 0 ? `${h}h` : `${h}h ${m}min`
}
