/** Pages open on what is recent. */
export const DEFAULT_DAYS = 30

const PERIODS: [number, string][] = [
  [30, '30 dias'],
  [90, '3 meses'],
  [180, '6 meses'],
  [365, '1 ano']
]

/** How far back a page of numbers looks, in days. With `always`, also everything there is (Infinity). */
export function PeriodPicker({ days, onChange, always = false }: { days: number; onChange: (days: number) => void; always?: boolean }) {
  return (
    <div className="segmented period" role="radiogroup" aria-label="Período">
      {[...PERIODS, ...(always ? [[Infinity, 'Todo o período'] as [number, string]] : [])].map(([value, label]) => (
        <button key={value} type="button" role="radio" aria-checked={days === value} onClick={() => onChange(value)}>
          {label}
        </button>
      ))}
    </div>
  )
}
