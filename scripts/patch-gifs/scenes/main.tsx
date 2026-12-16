import '@renderer/styles/theme.css'
import './scene.css'
import { createRoot } from 'react-dom/client'
import { PATCH_NOTES } from '@shared/patch-notes'
import { Cursor } from './Cursor'
import type { Scene, SceneApi } from './scene'
import { installSceneApi } from './scene-api'

declare global {
  interface Window {
    /** How the recorder talks to the scene. */
    scene: { ready: boolean; act(name: string, ...args: unknown[]): void }
  }
}

const scenes = import.meta.glob<{ default: Scene }>('./*/*.tsx')
const params = new URLSearchParams(window.location.search)
const name = params.get('scene') ?? ''
// Scenes of a version run as that version; the common ones as the newest one with notes.
const folder = name.split('/')[0] ?? ''
const version = /^d/.test(folder) ? folder : (PATCH_NOTES[0]?.version ?? '0.0.0')
// A preview someone uses with their own mouse: no drawn one.
const preview = params.get('preview') === '1'
window.scene = { ready: false, act: () => undefined }

async function start(): Promise<void> {
  const load = scenes[`./${name}.tsx`]
  if (!load) throw new Error(`Cena desconhecida: ${name}`)
  const scene = (await load()).default
  const api: SceneApi = installSceneApi(scene.state(), version, scene.displayOrder)
  window.scene.act = (act, ...args) => {
    const fn = scene.acts?.[act]
    if (!fn) throw new Error(`${name}: ação desconhecida ${act}`)
    ;(fn as (api: SceneApi, ...rest: unknown[]) => void)(api, ...args)
  }
  // Inside another scene (a TV inside a picture of a room), the outer page draws the mouse.
  const framed = window.parent !== window || preview
  createRoot(document.getElementById('root')!).render(
    <>
      <scene.View />
      {!framed && <Cursor />}
    </>
  )
  // The page settles (fonts, pictures, the first state) before the recorder starts.
  await document.fonts.ready
  window.setTimeout(() => (window.scene.ready = true), 300)
}

void start()
