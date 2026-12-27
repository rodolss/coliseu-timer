import type { CSSProperties } from 'react'
import type { Championship } from '@shared/model'
import { tablesPlace } from '@shared/tables'
import { imageSrc } from '../media'
import { popularGameName } from '../panel/labels'
import { QrCode } from './QrCode'

/** Someone on the list, as the TV shows them. */
export interface RosterPerson {
  name: string
  paid: boolean
}

interface Props {
  championship: Championship
  people: RosterPerson[]
  /** While check-in is open: the code to enter, kept beside the list. */
  checkin?: { url: string; logo: string } | null
}

const COLUMNS = 4

/** The names in four columns read downwards, as even as they go: with 5, 2 + 1 + 1 + 1. */
function inColumns(people: RosterPerson[]): RosterPerson[][] {
  const [each, extra] = [Math.floor(people.length / COLUMNS), people.length % COLUMNS]
  let from = 0
  return Array.from({ length: COLUMNS }, (_, i) => people.slice(from, (from += each + (i < extra ? 1 : 0)))).filter((c) => c.length > 0)
}

/** About how wide someone's line is, in letters: capitals and the tag take more room, and a very long name is cut. */
const lineWidth = ({ name, paid }: RosterPerson) => Math.min(28, name.length + 0.3 * (name.match(/\p{Lu}/gu)?.length ?? 0)) + (paid ? 5 : 0)

/** Who is registered, for the players to check: which tournament, names, how many, and a tag on whoever paid. It never points out who did not. */
export function RosterBoard({ championship: c, people, checkin = null }: Props) {
  const place = tablesPlace(c.players, c.firstTable)
  const columns = inColumns(people)
  // Every name has to fit: the letter follows the longest column and the widest line of each.
  const chars = columns.reduce((sum, column) => sum + Math.max(...column.map(lineWidth)), 0)
  const size = { '--rows': Math.max(1, columns[0]?.length ?? 0), '--chars': Math.max(1, chars) } as CSSProperties
  return (
    <div className="roster-board" data-testid="tv-roster">
      <div className={`roster-board__body${place ? ' roster-board__body--place' : ''}`} style={size}>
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
          {place && <p className="roster-board__place">{place}</p>}
          <h3>
            {people.length} {people.length === 1 ? 'inscrito' : 'inscritos'}
          </h3>
          <div className="roster-board__columns">
            {columns.map((column, i) => (
              <ul key={i}>
                {column.map((p) => (
                  <li key={p.name}>
                    <span>{p.name}</span>
                    {p.paid && <b>Pago</b>}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
