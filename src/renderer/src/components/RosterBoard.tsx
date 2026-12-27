import type { CSSProperties } from 'react'
import type { Championship } from '@shared/model'
import { imageSrc } from '../media'
import { popularGameName } from '../panel/labels'
import { QrCode } from './QrCode'

interface Props {
  championship: Championship
  names: string[]
  /** While check-in is open: the code to enter, kept beside the list. */
  checkin?: { url: string; logo: string } | null
}

const COLUMNS = 4

/** The names in four columns read downwards, as even as they go: with 5, 2 + 1 + 1 + 1. */
function inColumns(names: string[]): string[][] {
  const [each, extra] = [Math.floor(names.length / COLUMNS), names.length % COLUMNS]
  let from = 0
  return Array.from({ length: COLUMNS }, (_, i) => names.slice(from, (from += each + (i < extra ? 1 : 0)))).filter((c) => c.length > 0)
}

/** Who is registered, for the players to check: which tournament, names and how many. Never who paid. */
export function RosterBoard({ championship: c, names, checkin = null }: Props) {
  const columns = inColumns(names)
  // Every name has to fit: the letter follows the longest column and the longest name (a very long one is cut).
  const longest = Math.min(26, Math.max(10, ...names.map((n) => n.length)))
  const size = { '--rows': Math.max(1, columns[0]?.length ?? 0), '--chars': longest } as CSSProperties
  return (
    <div className="roster-board" data-testid="tv-roster">
      <div className="roster-board__body" style={size}>
        <aside className="roster-board__game">
          {c.image && <img src={imageSrc(c.image)} alt="" data-testid="roster-logo" />}
          <div className="roster-board__title">
            <strong>{c.name}</strong>
            <span>{popularGameName(c)}</span>
          </div>
          {checkin && (
            <div className="roster-board__qr">
              <QrCode url={checkin.url} logo={checkin.logo} />
              <b>Check-in aberto</b>
            </div>
          )}
        </aside>
        <div className="roster-board__names">
          <h3>
            {names.length} {names.length === 1 ? 'inscrito' : 'inscritos'}
          </h3>
          <div className="roster-board__columns">
            {columns.map((column, i) => (
              <ul key={i}>
                {column.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
