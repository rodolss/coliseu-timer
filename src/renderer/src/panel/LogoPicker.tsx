import type { CSSProperties } from 'react'
import { GAME_LOGOS, logoRef } from '@shared/game-logos'
import { api } from '../api'
import { Menu, MenuDivider, MenuItem, MenuLabel } from '../components/Menu'
import { imageSrc } from '../media'

interface Props {
  value: string | null
  onChange: (image: string | null) => void
  /** Shown in the frame when there is no logo (the model's initial). */
  initial: string
  color: string
}

/**
 * The model's logo as a frame to click: it opens a menu with the shipped game logos, an image
 * from the computer, or no logo.
 */
export function LogoPicker({ value, onChange, initial, color }: Props) {
  const upload = async () => {
    const picked = await api().pickMedia('image')
    if (picked) onChange(picked.file)
  }
  return (
    <Menu
      align="start"
      className="logo-picker"
      ariaLabel={value ? 'Alterar logo do jogo' : 'Incluir logo do jogo'}
      title={value ? 'Clique para alterar a logo' : 'Clique para incluir a logo'}
      menuLabel="Logo do jogo"
      menuClassName="menu--logos"
      label={
        <span className="logo-picker__frame" style={{ '--c': color } as CSSProperties}>
          {value ? <img src={imageSrc(value)} alt="" /> : <span className="logo-picker__initial">{initial || '?'}</span>}
          <span className="logo-picker__hint">{value ? 'Alterar logo' : 'Incluir logo'}</span>
        </span>
      }
    >
      {(close) => (
        <>
          <MenuLabel>Logos dos jogos</MenuLabel>
          <div className="logo-grid">
            {GAME_LOGOS.map((g) => (
              <button
                key={g.id}
                type="button"
                role="menuitemradio"
                aria-checked={value === logoRef(g.id)}
                aria-label={g.label}
                title={g.label}
                className="logo-grid__item"
                onClick={() => {
                  onChange(logoRef(g.id))
                  close()
                }}
              >
                <img src={imageSrc(logoRef(g.id))} alt="" />
              </button>
            ))}
          </div>
          <MenuDivider />
          <MenuItem
            onSelect={() => {
              close()
              void upload()
            }}
            hint="PNG, JPG ou WEBP"
          >
            Escolher imagem do computador…
          </MenuItem>
          {value && (
            <MenuItem
              danger
              onSelect={() => {
                onChange(null)
                close()
              }}
            >
              Remover logo
            </MenuItem>
          )}
        </>
      )}
    </Menu>
  )
}
