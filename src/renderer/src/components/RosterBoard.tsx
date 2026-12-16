import type { CSSProperties } from 'react'

/** Who is registered, for the players to check: names and how many. Never who paid. */
export function RosterBoard({ names }: { names: string[] }) {
  // Every name has to fit: more people, more columns and a smaller letter.
  const columns = names.length > 36 ? 3 : names.length > 12 ? 2 : 1
  const size = { '--cols': columns, '--rows': Math.max(1, Math.ceil(names.length / columns)) } as CSSProperties
  return (
    <div className="roster-board" data-testid="tv-roster">
      <div className="roster-board__body" style={size}>
        <strong>Inscritos</strong>
        <span>
          {names.length} {names.length === 1 ? 'inscrito' : 'inscritos'}
        </span>
        <ul>
          {names.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
