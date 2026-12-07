import { makeTv } from '@renderer/fixtures'
import type { Scene } from '../scene'
import { floor, lorcana, running, store } from './store'
import { Tv } from './Tv'

/** The TV in the pictures of the room: Commander and Liga Lorcana side by side. */
const scene: Scene = {
  state: () => {
    const s = store()
    const [magic] = floor(s)
    const liga = running(lorcana(s, { players: 24, firstTable: 14 }), 6)
    return { ...s, championships: [magic!, liga], tvs: [makeTv({ id: 'tv', name: 'TV Torneios', layout: 2, slots: [magic!.id, liga.id] })] }
  },
  View: Tv
}

export default scene
