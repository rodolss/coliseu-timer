import type { CSSProperties } from 'react'
import { PALETTE } from '@shared/palette'

export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const custom = !PALETTE.some((c) => c.hex.toLowerCase() === value.toLowerCase())
  return (
    <fieldset className="fieldset">
      <legend>Cor</legend>
      <div className="swatches" role="radiogroup" aria-label="Cor">
        {PALETTE.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={c.hex.toLowerCase() === value.toLowerCase()}
            aria-label={c.label}
            title={c.label}
            className="swatch"
            style={{ '--c': c.hex } as CSSProperties}
            onClick={() => onChange(c.hex)}
          />
        ))}
        <label className={`swatch swatch--custom${custom ? ' is-selected' : ''}`} title="Outra cor" style={{ '--c': value } as CSSProperties}>
          <input type="color" aria-label="Outra cor" value={value} onChange={(e) => onChange(e.target.value)} />
        </label>
      </div>
    </fieldset>
  )
}
