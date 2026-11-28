import { useState } from 'react'
import { formatsFor, OTHER_GAMES } from '@shared/game-formats'
import type { GameLogoId } from '@shared/game-logos'
import type { AppState } from '@shared/model'
import { dispatch } from '../api'

const NEW = '__new__'

interface Props {
  state: AppState
  /** The game of the chosen preset (its official formats are offered), or null for other games. */
  game: GameLogoId | null
  /** The championship title: the tournament format. */
  value: string
  onChange: (format: string) => void
}

/**
 * Picks the tournament format, which becomes the championship title on the TV: the game's
 * official formats, the ones you created, or a new one (kept for that game from then on).
 */
export function FormatPicker({ state, game, value, onChange }: Props) {
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const gameKey = game ?? OTHER_GAMES
  const { official, custom } = formatsFor(state, game)
  const known = [...official, ...custom]
  // A title that is not in the lists (an old championship, a format just created) stays selectable.
  const extra = value && !known.includes(value) ? value : null

  const add = () => {
    const name = draft.trim()
    if (!name) return
    dispatch({ type: 'format/add', game: gameKey, name })
    onChange(name)
    setDraft('')
    setCreating(false)
  }

  return (
    <div className="format-picker form-row__grow">
      <label className="field">
        Formato / tipo de torneio
        <select
          className="select"
          value={creating ? NEW : value}
          onChange={(e) => {
            if (e.target.value === NEW) {
              setCreating(true)
              return
            }
            setCreating(false)
            onChange(e.target.value)
          }}
        >
          <option value="">Escolha o formato…</option>
          {extra && <option value={extra}>{extra}</option>}
          {official.length > 0 && (
            <optgroup label="Oficiais">
              {official.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
          )}
          {custom.length > 0 && (
            <optgroup label="Criados por você">
              {custom.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
          )}
          <option value={NEW}>+ Criar novo formato…</option>
        </select>
      </label>
      {creating && (
        <div className="format-picker__new">
          <label className="field form-row__grow">
            Nome do novo formato
            <input
              className="input"
              value={draft}
              autoFocus
              placeholder="Ex.: Cube, Liga da casa"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  add()
                }
              }}
            />
          </label>
          <button type="button" className="btn" onClick={add}>
            Adicionar formato
          </button>
        </div>
      )}
      {!creating && custom.includes(value) && (
        <button
          type="button"
          className="link-danger format-picker__delete"
          onClick={() => {
            dispatch({ type: 'format/remove', game: gameKey, name: value })
            onChange('')
          }}
        >
          Excluir este formato
        </button>
      )}
    </div>
  )
}
