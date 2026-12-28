const monthName = (month: string): string => {
  const [y, m] = month.split('-').map(Number)
  return new Date(y!, m! - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
}

/** Small columns, one a month against the best of them, the current month last. `wide` fills the box and writes names and values. */
export function MonthColumns({ months, one, many, wide = false }: { months: { month: string; value: number }[]; one: string; many: string; wide?: boolean }) {
  const top = Math.max(1, ...months.map((m) => m.value))
  return (
    <span className={`months${wide ? ' months--wide' : ''}`} role="img" aria-label={months.map((m) => `${monthName(m.month)}: ${m.value}`).join(', ')}>
      {months.map((m) => (
        <span key={m.month} className="months__column" title={`${monthName(m.month)}: ${m.value} ${m.value === 1 ? one : many}`}>
          {wide && <b>{m.value}</b>}
          <span className="months__plot">
            <i style={{ height: `${(m.value / top) * 100}%` }} />
          </span>
          {wide && <small>{monthName(m.month)}</small>}
        </span>
      ))}
    </span>
  )
}
