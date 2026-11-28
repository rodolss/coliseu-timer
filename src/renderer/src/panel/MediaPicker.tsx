import { api } from '../api'
import { mediaSrc } from '../media'

/** Optional image (game logo) chosen from the computer and copied into the app. */
export function MediaPicker({ value, onChange }: { value: string | null; onChange: (file: string | null) => void }) {
  const pick = async () => {
    const picked = await api().pickMedia('image')
    if (picked) onChange(picked.file)
  }
  return (
    <div className="media-picker">
      <span className="field__label">Imagem (opcional)</span>
      <div className="media-picker__row">
        {value ? <img className="media-picker__thumb" src={mediaSrc(value)} alt="" /> : <span className="media-picker__empty">Sem imagem</span>}
        <button type="button" className="btn btn--sm" onClick={() => void pick()}>
          {value ? 'Trocar imagem…' : 'Escolher imagem…'}
        </button>
        {value && (
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => onChange(null)}>
            Remover
          </button>
        )}
      </div>
    </div>
  )
}
