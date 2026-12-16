import { makeTv } from '@renderer/fixtures'
import { useAppState, useLiteClass, useNow } from '@renderer/hooks'
import '@renderer/styles/tv.css'
import '@renderer/styles/tv-premium.css'
import { FeaturedSlide } from '@renderer/views/FeaturedSlide'
import '@renderer/styles/lite.css'
import type { AppState } from '@shared/model'
import { localDate, todayBoard } from '@shared/schedule'
import type { Scene } from '../scene'
import { store } from '../1.10.0/store'

/** The store's big Pokémon tournament, three days ahead, announced on the TV's Holofote screen. */
function state(liteMode: boolean): AppState {
  const s = store()
  const pokemon = s.presets.find((p) => p.name === 'POKEMON')!
  const copa = {
    id: 'copa',
    presetId: pokemon.id,
    name: 'Copa Coliseu',
    date: localDate(Date.now() + 3 * 86_400_000),
    startTime: '14:00',
    checkinMinutes: 30,
    note: 'Booster Box para o campeão',
    priceCents: 6000,
    weekly: false,
    until: null,
    featured: true
  }
  return { ...s, settings: { ...s.settings, liteMode }, schedule: [copa], tvs: [makeTv({ id: 'tv', name: 'TV Torneios', slots: [null] })] }
}

/** Just the Holofote screen (the TV's calendar would move on to its other screens while recording). */
function View() {
  const s = useAppState()
  const now = useNow()
  useLiteClass(s?.settings.liteMode ?? false)
  const entry = s ? todayBoard(s, now).find((e) => e.event.featured) : undefined
  if (!s || !entry) return null
  // The TV's own boxes: they give the screen its size (everything on a TV is sized by it).
  return (
    <div className="tv-rotor" data-rotation="0">
      <div className="xfade tv-mode">
        <div className="xfade__layer">
          <FeaturedSlide entry={entry} state={s} now={now} />
        </div>
      </div>
    </div>
  )
}

/** The TV's Holofote, with its sparks and lights, or in Modo leve. */
export function holofote(liteMode: boolean): Scene {
  return { state: () => state(liteMode), View }
}
