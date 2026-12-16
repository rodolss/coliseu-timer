import { useAppState } from '@renderer/hooks'
import { SettingsDialog } from '@renderer/panel/SettingsDialog'
import '@renderer/styles/panel.css'
import '@renderer/styles/organizer.css'
import type { Scene } from '../scene'
import { store } from '../1.10.0/store'

/**
 * Configurações on the left, a TV with the Holofote on the right. Turning Modo leve on in the panel
 * turns it on in the TV too (the TV is two pictures of the real screen, normal and leve, crossfaded).
 */
function View() {
  const state = useAppState()
  if (!state) return null
  const lite = state.settings.liteMode
  return (
    <div className="ml">
      <style>{CSS}</style>
      <div className="ml__panel">
        <SettingsDialog state={state} onClose={() => undefined} page />
      </div>
      <div className="ml__tv">
        <div className="ml__screen">
          <iframe title="TV" src="index.html?scene=1.11.0/tv-holofote" width={1280} height={720} data-shown={!lite || undefined} />
          <iframe title="TV no Modo leve" src="index.html?scene=1.11.0/tv-holofote-leve" width={1280} height={720} data-shown={lite || undefined} />
        </div>
        <span className="ml__stand" />
      </div>
    </div>
  )
}

const CSS = `
.ml { position: fixed; inset: 0; display: grid; grid-template-columns: 700px 1fr; background: #0b0b0d; }
.ml__panel { display: flex; flex-direction: column; min-height: 0; overflow: hidden; padding: 28px 0 0 28px; }
.ml__tv { display: grid; align-content: center; justify-items: center; padding-right: 8px; }
.ml__screen { position: relative; width: 358px; height: 202px; overflow: hidden; border: 10px solid #050505; border-radius: 10px;
  background: #000; box-shadow: 0 24px 60px rgba(0,0,0,.6), 0 0 0 1px #262626; }
.ml__screen iframe { position: absolute; left: 0; top: 0; border: 0; pointer-events: none; transform: scale(0.28); transform-origin: 0 0;
  opacity: 0; transition: opacity 600ms ease; }
.ml__screen iframe[data-shown] { opacity: 1; }
.ml__stand { width: 120px; height: 60px; background: linear-gradient(180deg, #1a1a1a, #0d0d0d);
  clip-path: polygon(44% 0, 56% 0, 60% 78%, 100% 88%, 100% 100%, 0 100%, 0 88%, 40% 78%); }
`

const scene: Scene = {
  state: () => store({ settings: { ...store().settings, liteMode: false } }),
  View
}

export default scene
