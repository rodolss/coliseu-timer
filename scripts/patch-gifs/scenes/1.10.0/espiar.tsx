import { useEffect, useState } from 'react'
import { emit, type Scene } from '../scene'
import { Room } from './Room'
import { store } from './store'

/**
 * Windows "Peek": the mouse on a window's thumbnail in the taskbar makes every other window
 * see-through. Before, the TVs too (their timers vanished); now they stay.
 */
function View() {
  const [fixed, setFixed] = useState(false)
  const [thumb, setThumb] = useState(false)
  const [peek, setPeek] = useState(false)
  useEffect(() => {
    const on = (e: Event) => setFixed((e as CustomEvent<boolean>).detail)
    window.addEventListener('scene:fixed', on)
    return () => window.removeEventListener('scene:fixed', on)
  }, [])
  return (
    <>
      <p className="scene-caption" key={String(fixed)} data-tone={fixed ? 'good' : 'bad'}>
        {fixed ? 'Agora: a TV fica à mostra' : 'Antes: o timer sumia da TV'}
      </p>
      <Room
        tv={peek && !fixed ? 'glass' : 'on'}
        peek={peek}
        tvBadge={peek && fixed ? <span className="peek-badge">Sempre à mostra</span> : null}
      >
        <style>{PEEK_CSS}</style>
        <div
          className="peek-bar"
          onMouseLeave={() => {
            setThumb(false)
            setPeek(false)
          }}
        >
          {thumb && (
            <span className="peek-thumb" data-peek-thumb onMouseEnter={() => setPeek(true)}>
              <b>ColiseuTCG Timer</b>
              <i />
            </span>
          )}
          <span className="peek-apps">
            <i style={{ background: '#3b82f6' }} />
            <i className="peek-app" data-peek-app onMouseEnter={() => setThumb(true)} />
            <i style={{ background: '#f59e0b' }} />
          </span>
        </div>
      </Room>
    </>
  )
}

const PEEK_CSS = `
.peek-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 64px; display: flex; flex-direction: column;
  justify-content: flex-end; align-items: center; }
.peek-apps { display: flex; gap: 6px; width: 100%; height: 16px; justify-content: center; align-items: center;
  background: rgba(22, 24, 34, 0.9); }
.peek-apps i { width: 10px; height: 10px; border-radius: 3px; }
.peek-app { background: #e10613; box-shadow: 0 0 0 2px rgba(255,255,255,.35); }
.peek-thumb { display: grid; gap: 3px; margin-bottom: 4px; padding: 4px; border-radius: 5px; background: rgba(32, 34, 44, 0.96);
  box-shadow: 0 6px 18px rgba(0,0,0,.5); color: #fff; font: 600 7px 'Segoe UI', sans-serif; }
.peek-thumb i { display: block; width: 64px; height: 30px; border-radius: 3px; background: linear-gradient(135deg, #222, #111);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.12); }
.peek-badge { position: absolute; right: 12px; top: 12px; padding: 5px 10px; border-radius: 999px; background: rgba(22, 163, 74, 0.92);
  color: #fff; font: 700 13px 'Segoe UI', sans-serif; box-shadow: 0 4px 14px rgba(0,0,0,.4); }
`

const scene: Scene = {
  state: () => store(),
  View,
  acts: {
    fixed: () => emit('fixed', true)
  }
}

export default scene
