import type { Scene } from '../scene'
import { Panel } from './Panel'
import { floor, lorcana, running, store } from './store'

/** Three tournaments on, each on its tables: Commander 1–13, Liga Lorcana 14–25, Standard 43–52. */
const scene: Scene = {
  state: () => {
    const s = store()
    const [magic, onePiece] = floor(s)
    return { ...s, championships: [magic!, running(lorcana(s, { players: 24, firstTable: 14 }), 4), onePiece!] }
  },
  View: Panel
}

export default scene
