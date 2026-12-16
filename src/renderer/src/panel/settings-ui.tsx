import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { TvRotation } from '@shared/model'
import { CheckIcon } from '../components/icons'

/** A group of settings about one subject, with what it is for. */
export function SettingsCard({ title, hint, action, children }: { title: string; hint?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="scard">
      <div className="scard__head">
        <div>
          <h4>{title}</h4>
          {hint && <p>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

/** One setting on a line: its name and what it does, the control on the right. */
export function SettingsRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="srow">
      <span className="srow__text">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </div>
  )
}

const ROTATION_CHOICES: { value: TvRotation; short: string; label: string }[] = [
  { value: 0, short: 'Normal', label: 'Normal' },
  { value: 90, short: '↻ 90°', label: 'Girar 90° para a direita' },
  { value: 180, short: '180°', label: 'Girar 180° (de cabeça para baixo)' },
  { value: 270, short: '↺ 90°', label: 'Girar 90° para a esquerda' }
]

/** How the TV picture is turned, all four side by side; none lit when the TVs differ. */
export function RotationPicker({ label, value, onChange }: { label: string; value: TvRotation | null; onChange: (rotation: TvRotation) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {ROTATION_CHOICES.map((c) => (
        <button key={c.value} type="button" role="radio" aria-checked={value === c.value} aria-label={c.label} title={c.label} onClick={() => onChange(c.value)}>
          {c.short}
        </button>
      ))}
    </div>
  )
}

/** A small number with − and +; `what` completes the buttons' names ("Mais toques ao fim do tempo"). */
export function Stepper({ what, value, min, max, format, onChange }: { what: string; value: number; min: number; max: number; format: (n: number) => string; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`Menos ${what}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <output>{format(value)}</output>
      <button type="button" aria-label={`Mais ${what}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  )
}

const SAVED_MS = 2000

/** "Salvo", for a moment, whenever what the settings write changes. */
export function SavedBadge({ saved }: { saved: unknown }) {
  const key = JSON.stringify(saved)
  const last = useRef(key)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (last.current === key) return
    last.current = key
    setShown(true)
    const timer = setTimeout(() => setShown(false), SAVED_MS)
    return () => clearTimeout(timer)
  }, [key])
  return (
    <div className="saved-slot">
      {shown && (
        <span className="saved-badge" role="status">
          <CheckIcon />
          Salvo
        </span>
      )}
    </div>
  )
}
