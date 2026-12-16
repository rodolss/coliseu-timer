import { useAppState } from '@renderer/hooks'
import { SettingsDialog } from '@renderer/panel/SettingsDialog'
import '@renderer/styles/panel.css'
import '@renderer/styles/organizer.css'
import type { Scene } from '../scene'
import { store } from '../1.10.0/store'

/** Configurações, where the alarm's repeats are chosen. */
function View() {
  const state = useAppState()
  return state ? <SettingsDialog state={state} onClose={() => undefined} page /> : null
}

const scene: Scene = { state: () => store(), View }

export default scene
