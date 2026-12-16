import { makeTv } from '@renderer/fixtures'
import type { Scene } from '../scene'
import { floor, lorcana, running, store } from '../1.10.0/store'
import { Panel } from '../1.10.0/Panel'

const screen = (id: number, label: string) => ({ id, label, width: 1920, height: 1080 })

/**
 * The panel with four TVs. The computer numbers their screens in its own order (not the TVs'), so
 * "TV Entrada" is screen 3: the number beside each TV says which screen is which.
 */
const scene: Scene = {
  state: () => {
    const s = store()
    const [magic, onepiece] = floor(s)
    const liga = running(lorcana(s, { players: 24, firstTable: 14 }), 6)
    return {
      ...s,
      // The notes of this version were seen already: they would open over the panel.
      settings: { ...s.settings, lastSeenVersion: '1.11.0' },
      championships: [magic!, onepiece!, liga],
      tvs: [
        makeTv({ id: 'entrada', name: 'TV Entrada', layout: 1, slots: [magic!.id], display: screen(2, 'SAMSUNG') }),
        makeTv({ id: 'fundo', name: 'TV Fundo', layout: 1, slots: [onepiece!.id], display: screen(3, 'LG') }),
        makeTv({ id: 'lorcana', name: 'TV Lorcana', layout: 1, slots: [liga.id], display: screen(4, 'TCL') }),
        makeTv({ id: 'agenda', name: 'TV Agenda', layout: 1, slots: [null], display: screen(5, 'AOC') })
      ]
    }
  },
  View: Panel,
  displayOrder: [3, 5, 2, 4]
}

export default scene
