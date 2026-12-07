export interface PaletteColor {
  id: string
  label: string
  hex: string
}

export const PALETTE: PaletteColor[] = [
  { id: 'red', label: 'Vermelho Coliseu', hex: '#e10613' },
  { id: 'blue', label: 'Azul Místico', hex: '#2563eb' },
  { id: 'green', label: 'Verde Esmeralda', hex: '#059669' },
  { id: 'amber', label: 'Dourado Âmbar', hex: '#d97706' },
  { id: 'purple', label: 'Roxo Arcano', hex: '#7c3aed' },
  { id: 'cyan', label: 'Ciano', hex: '#0891b2' },
  { id: 'pink', label: 'Rosa', hex: '#db2777' },
  { id: 'orange', label: 'Laranja', hex: '#ea580c' }
]

export const DEFAULT_COLOR = '#e10613'

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}

/** How bright a color looks (WCAG relative luminance, 0 = black, 1 = white). */
function luminance(hex: string): number {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/**
 * The text color for a button painted in this color: white, as always, unless white cannot be read
 * on it (contrast under 3:1, as on white or yellow), then nearly black.
 */
export function readableOn(color: string): '#ffffff' | '#111111' {
  if (!isHexColor(color)) return '#ffffff'
  const onWhite = 1.05 / (luminance(color) + 0.05)
  return onWhite < 3 ? '#111111' : '#ffffff'
}
