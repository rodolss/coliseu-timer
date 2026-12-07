import { useEffect, useState } from 'react'
import { useAppState, useNow } from '@renderer/hooks'
import { ChampionshipList } from '@renderer/panel/ChampionshipList'
import '@renderer/styles/panel.css'
import '@renderer/styles/organizer.css'
import { emit, type Scene } from '../scene'
import { running, store, tournament } from './store'

/** Light tournament colours: the buttons as they were (white on white) and as they are now. */
function View() {
  const state = useAppState()
  const now = useNow(500)
  const [before, setBefore] = useState(false)
  useEffect(() => {
    const on = (e: Event) => setBefore((e as CustomEvent<boolean>).detail)
    window.addEventListener('scene:before', on)
    return () => window.removeEventListener('scene:before', on)
  }, [])
  if (!state) return null
  return (
    <main className="live__main scene-pad" data-before={before || undefined}>
      <style>{`.scene-pad { padding: 76px 28px 28px; } [data-before] .btn--primary { color: #fff !important; }`}</style>
      <p className="scene-caption" key={String(before)} data-tone={before ? 'bad' : 'good'}>
        {before ? 'Antes' : 'Agora'}
      </p>
      <ChampionshipList state={state} now={now} onCreate={() => undefined} onEdit={() => undefined} />
    </main>
  )
}

const scene: Scene = {
  state: () => {
    const s = store()
    const magic = running(tournament(s, 'MAGIC', { players: 25, firstTable: 1 }), 18)
    const pokemon = running(tournament(s, 'POKEMON', { players: 14, firstTable: 14 }), 9)
    return { ...s, championships: [magic, pokemon] }
  },
  View,
  acts: {
    before: () => emit('before', true),
    after: () => emit('before', false)
  }
}

export default scene
