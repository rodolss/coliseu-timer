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

/** Who is registered, for the players to check: which tournament, names and how many. Never who paid. */
export function RosterBoard({ championship: c, names, checkin = null }: Props) {
  // Every name has to fit: more people, more columns and a smaller letter.
  const columns = names.length > 36 ? 3 : names.length > 12 ? 2 : 1
  const size = { '--cols': columns, '--rows': Math.max(1, Math.ceil(names.length / columns)) } as CSSProperties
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
          <ul>
            {names.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
