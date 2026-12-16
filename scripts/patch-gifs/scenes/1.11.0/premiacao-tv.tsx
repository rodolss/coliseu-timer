import { useEffect, useState } from 'react'
import { makeTv } from '@renderer/fixtures'
import type { Scene } from '../scene'
import { store, tournament } from '../1.10.0/store'
import { Panel } from '../1.10.0/Panel'
import { Tv } from '../1.10.0/Tv'

const PRINT = 'classificacao.png'
const STANDINGS = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="900" font-family="Segoe UI, Arial">
    <rect width="1000" height="900" fill="#f4f4f5"/>
    <rect width="1000" height="150" fill="#1e3a8a"/>
    <text x="50" y="98" font-size="58" font-weight="700" fill="#fff">Classificação final</text>
    ${['Caio · 12 pts', 'Ana · 9 pts', 'Gabi · 9 pts', 'Lia · 9 pts', 'Edu · 6 pts', 'João · 6 pts']
      .map(
        (row, i) => `<rect x="40" y="${190 + i * 112}" width="920" height="92" rx="12" fill="#fff"/>
        <text x="80" y="${252 + i * 112}" font-size="44" font-weight="700" fill="#1e3a8a">${i + 1}º</text>
        <text x="200" y="${252 + i * 112}" font-size="44" fill="#18181b">${row}</text>`
      )
      .join('')}
  </svg>`
)}`

/** An ended tournament on the panel, its standings already on the TV; then the TV itself. */
function View() {
  const [onTv, setOnTv] = useState(false)
  useEffect(() => {
    const show = () => setOnTv(true)
    window.addEventListener('scene:tv', show)
    // No disk here: the print's file is the drawn page.
    const swap = new MutationObserver(() =>
      document.querySelectorAll<HTMLImageElement>(`img[src$="${PRINT}"]`).forEach((img) => (img.src = STANDINGS))
    )
    swap.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] })
    return () => {
      window.removeEventListener('scene:tv', show)
      swap.disconnect()
    }
  }, [])
  return onTv ? <Tv /> : <Panel />
}

const scene: Scene = {
  state: () => {
    const s = store()
    const at = Date.now() - 3 * 60 * 60_000
    const magic = tournament(s, 'MAGIC', {
      id: 'magic',
      name: 'Commander',
      players: 16,
      ended: true,
      startedAt: at,
      endedAt: Date.now(),
      shares: [{ kind: 'print', file: PRINT, until: null }]
    })
    return {
      ...s,
      settings: { ...s.settings, lastSeenVersion: '1.11.0', voiceAnnouncements: false },
      championships: [magic],
      tvs: [makeTv({ id: 'tv', name: 'TV Entrada', slots: [magic.id], display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })]
    }
  },
  View,
  acts: { tv: () => window.dispatchEvent(new CustomEvent('scene:tv')) }
}

export default scene
