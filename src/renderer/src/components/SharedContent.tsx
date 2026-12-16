import { shareKey, type Share } from '@shared/share'
import { mediaSrc } from '../media'
import { LiveWindow } from './LiveWindow'

/** What is shared, alone or in pairs: side by side where the space is wide, stacked where it is tall. */
export function SharedContent({ shares, className, printTestId }: { shares: Share[]; className: string; printTestId: string }) {
  return (
    <div className={`shared ${className}`}>
      <div className="shared__grid">
        {shares.map((s) => (
          // Keyed by what it shows, so a live window keeps running when its neighbour changes.
          <div key={shareKey(s)} className="shared__cell">
            {s.kind === 'live' ? <LiveWindow sourceId={s.source} /> : <img src={mediaSrc(s.file)} alt="" data-testid={printTestId} />}
          </div>
        ))}
      </div>
    </div>
  )
}
