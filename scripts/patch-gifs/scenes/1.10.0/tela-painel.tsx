import type { Scene } from '../scene'
import { Panel } from './Panel'
import { floor, lorcana, running, store } from './store'

/** The notebook's screen in the pictures of the room. */
const scene: Scene = {
  state: () => {
    const s = store()
    return { ...s, championships: [...floor(s), running(lorcana(s, { players: 24, firstTable: 14 }), 6)] }
  },
  View: Panel
}

export default scene
