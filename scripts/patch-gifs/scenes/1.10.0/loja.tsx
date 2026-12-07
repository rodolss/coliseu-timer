import type { Scene } from '../scene'
import { Panel } from './Panel'
import { floor, store } from './store'

/** The panel, before the store's capacity is told (it starts at 60 players). */
const scene: Scene = {
  state: () => {
    const s = store()
    return { ...s, championships: floor(s), settings: { ...s.settings, storeCapacity: 60 } }
  },
  View: Panel
}

export default scene
