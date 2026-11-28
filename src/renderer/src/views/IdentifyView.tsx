export function IdentifyView({ n, label, primary }: { n: string; label: string; primary: boolean }) {
  return (
    <main className="identify">
      <span className="identify__number">{n}</span>
      <span className="identify__label">
        Tela {n}
        {label ? ` — ${label}` : ''}
        {primary ? ' (notebook)' : ''}
      </span>
    </main>
  )
}
