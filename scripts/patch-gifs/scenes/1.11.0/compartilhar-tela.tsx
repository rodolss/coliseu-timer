import { useEffect, useState } from 'react'
import { makeTv } from '@renderer/fixtures'
import type { Scene } from '../scene'
import { store } from '../1.10.0/store'
import { Panel } from '../1.10.0/Panel'
import { Tv } from '../1.10.0/Tv'

const PRINT = 'pareamento.png'

/** The pairing page of a tournament, drawn: what the open window shows and what its print keeps. */
const ROWS = ['Ana × Bruno', 'Caio × Duda', 'Edu × Fabi', 'Gabi × Hugo', 'Iara × João', 'Kaique × Lia']
const PAGE = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" font-family="Segoe UI, Arial">
    <rect width="1600" height="900" fill="#f4f4f5"/>
    <rect width="1600" height="150" fill="#1e3a8a"/>
    <text x="70" y="98" font-size="64" font-weight="700" fill="#fff">Pareamentos · Rodada 2</text>
    ${ROWS.map(
      (names, i) => `<rect x="70" y="${190 + i * 112}" width="1460" height="92" rx="12" fill="#fff"/>
      <text x="110" y="${252 + i * 112}" font-size="44" font-weight="700" fill="#1e3a8a">Mesa ${i + 1}</text>
      <text x="420" y="${252 + i * 112}" font-size="44" fill="#18181b">${names}</text>`
    ).join('')}
  </svg>`
)}`

/** The panel, where a screen with no tournament gets a print; then that screen itself. */
function View() {
  const [onTv, setOnTv] = useState(false)
  useState(() => {
    window.coliseu.listWindows = () => Promise.resolve([{ id: 'window:1:0', name: 'Pareamentos - Navegador', thumbnail: PAGE, icon: null }])
    window.coliseu.captureWindow = () => Promise.resolve(PRINT)
  })
  useEffect(() => {
    const show = () => setOnTv(true)
    window.addEventListener('scene:tv', show)
    // No disk here: the print's file is the drawn page.
    const swap = new MutationObserver(() =>
      document.querySelectorAll<HTMLImageElement>(`img[src$="${PRINT}"]`).forEach((img) => (img.src = PAGE))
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
    return {
      ...s,
      settings: { ...s.settings, lastSeenVersion: '1.11.0', voiceAnnouncements: false },
      tvs: [makeTv({ id: 'tv', name: 'TV Entrada', display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 }, message: 'Rodada 2: procure sua mesa' })]
    }
  },
  View,
  acts: { tv: () => window.dispatchEvent(new CustomEvent('scene:tv')) }
}

export default scene
