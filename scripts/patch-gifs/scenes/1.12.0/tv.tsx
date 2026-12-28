import { makeTv } from '@renderer/fixtures'
import { type DrawKind, newDraw } from '@shared/draw'
import { createTimer } from '@shared/timer'
import type { Scene, SceneApi } from '../scene'
import { floor, store } from '../1.10.0/store'
import { Tv } from '../1.10.0/Tv'
import { entry, NAMES, players } from './inscritos'

const ids = NAMES.map((_, i) => `p${i}`)

/** The tournament's TV: its registration list, or a draw already under way (`into` ms since it began). */
const scene: Scene = {
  state: () => {
    const s = store()
    const [magic] = floor(s)
    return {
      ...s,
      settings: { ...s.settings, checkinUrl: 'https://example.com/check-in', drawVolume: 0, voiceAnnouncements: false },
      championships: [{ ...magic!, players: NAMES.length, firstTable: 9, startedAt: null, timer: createTimer(magic!.durationMs, magic!) }],
      tvs: [makeTv({ id: 'tv', name: 'TV Entrada', layout: 1, slots: [magic!.id] })],
      players,
      rosters: [{ id: magic!.id, name: 'Commander', game: 'Magic: The Gathering', createdAt: Date.now(), fee: 25, entries: ids.map((_, i) => entry(i, i % 5 !== 1)) }]
    }
  },
  View: Tv,
  acts: {
    list: (api) => api.dispatch({ type: 'share/put', target: { championship: 'magic' }, content: { kind: 'roster' }, mode: 'replace' }),
    draw: ((api: SceneApi, kind: DrawKind, lengthMs: number, into: number) => {
      const s = api.state()
      api.set({ ...s, championships: s.championships.map((c) => ({ ...c, draw: newDraw(ids, 'p9', lengthMs, Date.now() - into, kind) })) })
    }) as (api: SceneApi) => void
  }
}

export default scene
