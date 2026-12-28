import { makeTv } from '@renderer/fixtures'
import type { ScheduledEvent } from '@shared/model'
import { createTimer } from '@shared/timer'
import type { Scene } from '../scene'
import { Panel } from '../1.10.0/Panel'
import { floor, store } from '../1.10.0/store'

const DAY = 86_400_000
export const NAMES = [
  'Ana Souza', 'Bruno Lima', 'Caio Reis', 'Duda Alves', 'Edu Melo', 'Fabi Rocha', 'Gabi Nunes', 'Hugo Dias',
  'Igor Paz', 'Júlia Costa', 'Kaká Moura', 'Lara Pinto', 'Mateus Sá', 'Nina Prado', 'Otto Braga', 'Pedro Luz'
]
export const players = NAMES.map((name, i) => ({ id: `p${i}`, name, phone: '', aliases: [] }))
export const entry = (i: number, paid: boolean) => ({ playerId: `p${i}`, paidAt: paid ? Date.now() : null })

const localDate = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

/** A Commander with its registrations open, and six months of tournaments behind it. */
const scene: Scene = {
  state: () => {
    const s = store()
    const [magic] = floor(s)
    const list = (id: string, name: string, game: string, daysAgo: number, fee: number, from: number, count: number, unpaid: number[] = []) => ({
      id,
      name,
      game,
      createdAt: Date.now() - daysAgo * DAY,
      fee,
      entries: Array.from({ length: count }, (_, i) => entry((from + i) % NAMES.length, !unpaid.includes((from + i) % NAMES.length)))
    })
    // One game grows, one holds, one falls.
    const past = Array.from({ length: 24 }, (_, week) => [
      list(`m${week}`, 'Commander', 'Magic: The Gathering', 4 + week * 7, 25, week, Math.max(5, 15 - Math.floor(week / 3))),
      list(`o${week}`, 'Standard', 'One Piece Card Game', 6 + week * 7, 20, week * 2, 9 + (week % 2), week === 0 ? [1, 5] : []),
      list(`k${week}`, 'Liga', 'Pokémon TCG', 2 + week * 7, 20, week * 3, Math.min(14, 5 + Math.floor(week / 2)))
    ]).flat()
    const preset = (name: string) => s.presets.find((p) => p.name === name)?.id ?? null
    const event = (id: string, name: string, game: string, inDays: number, startTime: string, partial: Partial<ScheduledEvent> = {}): ScheduledEvent => ({
      id, name, presetId: preset(game), date: localDate(Date.now() + inDays * DAY), startTime, checkinMinutes: 60, note: '', priceCents: 2500, weekly: true, until: null, ...partial
    })
    return {
      ...s,
      settings: { ...s.settings, lastSeenVersion: '1.12.0', voiceAnnouncements: false },
      championships: [
        {
          ...magic!,
          players: 6,
          firstTable: null,
          startedAt: null,
          registrationClosedAt: null,
          prize: { ...magic!.prize, entry: 25 },
          timer: createTimer(magic!.durationMs, magic!)
        }
      ],
      tvs: [makeTv({ id: 'tv', name: 'TV Entrada', slots: [magic!.id], display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })],
      players,
      rosters: [list(magic!.id, 'Commander', 'Magic: The Gathering', 0, 25, 0, 6, [1, 3]), ...past],
      schedule: [
        event('e1', 'Commander', 'MAGIC', 1, '19:00'),
        event('e2', 'Standard', 'ONE PIECE', 2, '19:30'),
        event('e3', 'Liga', 'POKEMON', 5, '14:00'),
        event('e4', 'Pré-lançamento', 'MAGIC', 6, '15:00', { weekly: false, featured: true, priceCents: 18000 })
      ]
    }
  },
  View: Panel
}

export default scene
