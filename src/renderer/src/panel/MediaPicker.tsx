import { GAME_LOGOS, isGameLogo, logoRef } from '@shared/game-logos'
import { api } from '../api'
import { imageSrc } from '../media'

/** The game logo shown behind the timer: one of the shipped logos, or an image chosen from the computer. */
export function MediaPicker({ value, onChange }: { value: string | null; onChange: (image: string | null) => void }) {
  const pick = async () => {
    const picked = await api().pickMedia('image')
    if (picked) onChange(picked.file)
  }
  const selectValue = value === null ? '' : isGameLogo(value) ? value : 'custom'
  return (
    <div className="media-picker">
      <label className="field">
        Logo do jogo
        <select
          className="select"
          value={selectValue}
          onChange={(e) => {
            if (e.target.value === 'upload') void pick()
            else if (e.target.value !== 'custom') onChange(e.target.value || null)
          }}
        >
          <option value="">Sem logo</option>
          {GAME_LOGOS.map((g) => (
            <option key={g.id} value={logoRef(g.id)}>
              {g.label}
            </option>
          ))}
          {selectValue === 'custom' && <option value="custom">Imagem própria</option>}
          <option value="upload">Escolher imagem do computador…</option>
        </select>
      </label>
      {value && <img className="media-picker__thumb" src={imageSrc(value)} alt="" />}
    </div>
  )
}
