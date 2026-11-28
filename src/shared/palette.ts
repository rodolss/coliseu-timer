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
