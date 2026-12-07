import type { Scene } from '../scene'
import { Panel } from './Panel'
import { floor, lorcana, store } from './store'

/** Check-in is over: Liga Lorcana is about to start, with Commander and Standard already on their tables. */
const scene: Scene = {
  state: () => {
    const s = store()
    return { ...s, championships: [lorcana(s), ...floor(s)] }
  },
  View: Panel
}

export default scene
