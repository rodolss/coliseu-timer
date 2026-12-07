import { makeChampionship, makeState } from '@renderer/fixtures'
import { PanelView } from '@renderer/views/PanelView'
import { startTimer } from '@shared/timer'
import type { Scene } from '../scene'

/**
 * The first time the program opens after the update: the panel, and the newest version's notes
 * showing by themselves, as the store will see them (`npm run novidades`).
 */
const scene: Scene = {
  state: () => {
    const s = makeState()
    const magic = s.presets.find((p) => p.name === 'MAGIC')!
    const commander = makeChampionship({ name: 'Commander', presetId: magic.id, color: '#ffffff', image: magic.image, players: 25, firstTable: 1 })
    const at = Date.now() - 20 * 60_000
    return { ...s, championships: [{ ...commander, startedAt: at, timer: startTimer(commander.timer, at) }], settings: { ...s.settings, lastSeenVersion: '0.0.0' } }
  },
  View: PanelView
}

export default scene
