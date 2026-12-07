import { makeTv } from '@renderer/fixtures'
import type { Scene } from '../scene'
import { lorcana, running, store } from './store'
import { Tv } from './Tv'

/** Liga Lorcana's TV: its timer, then, once its tables are told, where its players sit. */
const scene: Scene = {
  state: () => {
    const s = store()
    const liga = running(lorcana(s, { players: 24, firstTable: 14 }), 1)
    return { ...s, championships: [liga], tvs: [makeTv({ id: 'tv', name: 'TV Lorcana', layout: 1, slots: [liga.id] })] }
  },
  View: Tv,
  acts: {
    show: (api) => api.dispatch({ type: 'championship/showTables', id: 'lorcana' })
  }
}

export default scene
