import { makeTv } from '@renderer/fixtures'
import { useAppState } from '@renderer/hooks'
import { SettingsDialog } from '@renderer/panel/SettingsDialog'
import '@renderer/styles/panel.css'
import '@renderer/styles/organizer.css'
import type { Scene } from '../scene'
import { store } from '../1.10.0/store'

/** Configurações in its new look, with one TV connected. */
function View() {
  const state = useAppState()
  return state ? <SettingsDialog state={state} onClose={() => undefined} page /> : null
}

const scene: Scene = {
  state: () => ({ ...store(), tvs: [makeTv({ id: 'tv', name: 'TV Entrada', display: { id: 2, label: 'SAMSUNG', width: 1920, height: 1080 } })] }),
  View
}

export default scene
