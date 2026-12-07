import { useAppState } from '@renderer/hooks'
import { PrizeDialog } from '@renderer/panel/PrizeDialog'
import type { Scene } from '../scene'
import { Panel } from './Panel'
import { floor, running, store, tournament } from './store'

// The scene copies to nowhere: the program's "Copiar" puts the text on the clipboard.
Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true })

/** A Riftbound of 24 players: its prizes, from the model's entry, pass-on and store share. */
function View() {
  const state = useAppState()
  const rift = state?.championships.find((c) => c.id === 'rift')
  return (
    <>
      <Panel />
      {rift && <PrizeDialog championship={rift} onClose={() => undefined} />}
    </>
  )
}

const scene: Scene = {
  state: () => {
    const s = store()
    return { ...s, championships: [...floor(s), running(tournament(s, 'RIFTBOUND', { id: 'rift', name: 'Riftbound', players: 24, firstTable: 14 }), 3)] }
  },
  View
}

export default scene
