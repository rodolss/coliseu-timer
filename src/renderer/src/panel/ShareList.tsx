import { formatTime } from '@shared/format'
import { MAX_SHARES, shareKey, type Share } from '@shared/share'
import { LiveIcon, ShareIcon, TrophyIcon } from '../components/icons'
import { mediaSrc } from '../media'

interface Props {
  shares: Share[]
  now: number
  /** "TV" on a championship, "tela" on a screen. */
  where: 'TV' | 'tela'
  /** Tooltip of the button that shares the first thing. */
  hint: string
  onShare: () => void
  onAdd: () => void
  onSwap: (key: string) => void
  onRemove: (key: string) => void
}

/** What a championship or a screen is showing besides the timers: each one can be swapped or removed. */
export function ShareList({ shares, now, where, hint, onShare, onAdd, onSwap, onRemove }: Props) {
  if (shares.length === 0) {
    return (
      <button type="button" className="chip-btn chip-btn--add" onClick={onShare} title={hint}>
        <ShareIcon />
        Compartilhar Conteúdo
      </button>
    )
  }
  return (
    <>
      {shares.map((s) => {
        const key = shareKey(s)
        return (
          <span key={key} className={`share${s.kind === 'live' ? ' share--live' : ''}`}>
            {s.kind === 'live' ? <LiveIcon /> : s.kind === 'prize' || s.kind === 'roster' ? <TrophyIcon /> : <img className="share__thumb" src={mediaSrc(s.file)} alt={`Print na ${where}`} />}
            <span className="share__label" title={s.kind === 'live' ? s.name : undefined}>
              {s.kind === 'live' ? `Ao vivo: ${s.name}` : s.kind === 'prize' ? `Premiação na ${where}` : s.kind === 'roster' ? `Inscritos na ${where}` : s.until !== null ? `sai em ${formatTime(Math.max(0, s.until - now))}` : `Print na ${where}`}
            </span>
            <button type="button" className="link-btn" onClick={() => onSwap(key)}>
              Trocar Conteúdo
            </button>
            <button type="button" className="link-btn link-btn--danger" title={`Tirar o conteúdo da ${where}`} onClick={() => onRemove(key)}>
              Remover
            </button>
          </span>
        )
      })}
      {shares.length < MAX_SHARES && (
        <button type="button" className="chip-btn chip-btn--add" onClick={onAdd} title="Mostrar um segundo conteúdo, ao lado deste">
          <ShareIcon />
          Adicionar outro
        </button>
      )}
    </>
  )
}
