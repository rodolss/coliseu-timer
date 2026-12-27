import { makeTv } from '@renderer/fixtures'
import { createTimer } from '@shared/timer'
import type { Scene } from '../scene'
import { floor, store } from '../1.10.0/store'
import { Panel } from '../1.10.0/Panel'

const DAY = 86_400_000
const NAMES = ['Ana Souza', 'Bruno Lima', 'Caio Reis', 'Duda Alves', 'Edu Melo', 'Fabi Rocha', 'Gabi Nunes', 'Hugo Dias']
const players = NAMES.map((name, i) => ({ id: `p${i}`, name, phone: '', aliases: [] }))
const entry = (i: number, paid: boolean) => ({ playerId: `p${i}`, paidAt: paid ? Date.now() : null })

/** A Commander with its registrations open, a Standard from last week with one unpaid, and last month's. */
const scene: Scene = {
  state: () => {
    const s = store()
    const [magic] = floor(s)
    const list = (id: string, name: string, game: string, daysAgo: number, fee: number, count: number, unpaid: number[]) => ({
      id,
      name,
      game,
      createdAt: Date.now() - daysAgo * DAY,
      fee,
      entries: Array.from({ length: count }, (_, i) => entry(i, !unpaid.includes(i)))
    })
    return {
      ...s,
      settings: { ...s.settings, lastSeenVersion: '1.12.0', voiceAnnouncements: false },
      championships: [{ ...magic!, players: 6, firstTable: null, startedAt: null, registrationClosedAt: null, timer: createTimer(magic!.durationMs, magic!) }],
      tvs: [makeTv({ id: 'tv', name: 'TV Entrada', slots: [magic!.id], display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })],
      players,
      rosters: [
        list(magic!.id, 'Commander', 'Magic: The Gathering', 0, 20, 6, [1, 3, 5]),
        list('old', 'Standard', 'One Piece Card Game', 7, 20, 8, [1]),
        list('pk', 'Liga', 'Pokémon TCG', 3, 50, 7, []),
        list('nov', 'Commander', 'Magic: The Gathering', 30, 20, 5, [])
      ]
    }
  },
  View: Panel
}

export default scene
