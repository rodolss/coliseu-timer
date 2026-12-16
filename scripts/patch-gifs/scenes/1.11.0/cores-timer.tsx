import { makeTv } from '@renderer/fixtures'
import type { Championship } from '@shared/model'
import { createTimer, startTimer } from '@shared/timer'
import type { Scene } from '../scene'
import { store, tournament } from '../1.10.0/store'
import { Tv } from '../1.10.0/Tv'

/** The tournament with this much of its round left, right now (silent: the recording makes no sound). */
function withLeft(c: Championship, msLeft: number): Championship {
  const at = Date.now() - (c.durationMs - msLeft)
  // A fresh timer: one already running would not start again.
  const timer = createTimer(c.durationMs, { overtimeEnabled: c.overtimeEnabled, overtimeDurationMs: c.overtimeDurationMs })
  return { ...c, volume: 0, startedAt: at, timer: startTimer(timer, at) }
}

/**
 * A TV with two tournaments side by side: Commander a few seconds from its last 5 minutes (it turns
 * yellow), One Piece with time to spare (green), until it is made to reach zero (yellow, then red).
 */
const scene: Scene = {
  state: () => {
    const s = store()
    const commander = withLeft(tournament(s, 'MAGIC', { id: 'magic', name: 'Commander', players: 25, firstTable: 1 }), 5 * 60_000 + 4_500)
    const standard = withLeft(tournament(s, 'ONE PIECE', { id: 'onepiece', name: 'Standard', players: 19, firstTable: 43 }), 12 * 60_000)
    return {
      ...s,
      settings: { ...s.settings, voiceAnnouncements: false },
      championships: [commander, standard],
      tvs: [makeTv({ id: 'tv', name: 'TV Torneios', layout: 2, slots: [commander.id, standard.id] })]
    }
  },
  View: Tv,
  acts: {
    fim: (api) => {
      const s = api.state()
      api.set({ ...s, championships: s.championships.map((c) => (c.id === 'onepiece' ? withLeft(c, 3_500) : c)) })
    }
  }
}

export default scene
