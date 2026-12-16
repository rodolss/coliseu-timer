import { useEffect, useState } from 'react'
import { makeTv } from '@renderer/fixtures'
import type { Scene } from '../scene'
import { store } from '../1.10.0/store'
import { Panel } from '../1.10.0/Panel'
import { Tv } from '../1.10.0/Tv'

/** A page of a tournament, drawn: what an open window shows and what its print keeps. */
const page = (title: string, label: string, rows: string[]) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="900" font-family="Segoe UI, Arial">
      <rect width="1000" height="900" fill="#f4f4f5"/>
      <rect width="1000" height="150" fill="#1e3a8a"/>
      <text x="50" y="98" font-size="58" font-weight="700" fill="#fff">${title}</text>
      ${rows
        .map(
          (row, i) => `<rect x="40" y="${190 + i * 112}" width="920" height="92" rx="12" fill="#fff"/>
          <text x="80" y="${252 + i * 112}" font-size="44" font-weight="700" fill="#1e3a8a">${label} ${i + 1}</text>
          <text x="400" y="${252 + i * 112}" font-size="44" fill="#18181b">${row}</text>`
        )
        .join('')}
    </svg>`
  )}`

const PAGES: Record<string, { name: string; file: string; picture: string }> = {
  'window:1:0': { name: 'Pareamentos - Navegador', file: 'pareamento.png', picture: page('Pareamentos · Rodada 2', 'Mesa', ['Ana × Bruno', 'Caio × Duda', 'Edu × Fabi', 'Gabi × Hugo', 'Iara × João', 'Kaique × Lia']) },
  'window:2:0': { name: 'Classificação - Navegador', file: 'classificacao.png', picture: page('Classificação', 'Lugar', ['Caio · 9 pts', 'Ana · 9 pts', 'Gabi · 6 pts', 'Lia · 6 pts', 'Edu · 3 pts', 'João · 3 pts']) }
}

/** The panel, where a screen with no tournament gets a print; then that screen itself. */
function View() {
  const [onTv, setOnTv] = useState(false)
  useState(() => {
    window.coliseu.listWindows = () => Promise.resolve(Object.entries(PAGES).map(([id, p]) => ({ id, name: p.name, thumbnail: p.picture, icon: null })))
    window.coliseu.captureWindow = (id) => Promise.resolve(PAGES[id]!.file)
  })
  useEffect(() => {
    const show = () => setOnTv(true)
    window.addEventListener('scene:tv', show)
    // No disk here: each print's file is its drawn page.
    const swap = new MutationObserver(() =>
      Object.values(PAGES).forEach((p) =>
        document.querySelectorAll<HTMLImageElement>(`img[src$="${p.file}"]`).forEach((img) => (img.src = p.picture))
      )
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
