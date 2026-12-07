import { useEffect, useState } from 'react'
import { emit, type Scene } from '../scene'
import { Room, type TvLook } from './Room'
import { store } from './store'

type Moment = 'on' | 'loose' | 'back'

/** The TV's HDMI cable comes loose and goes back: the timer comes back on its own, on the TV. */
function View() {
  const [moment, setMoment] = useState<Moment>('on')
  const [look, setLook] = useState<TvLook>('on')
  useEffect(() => {
    const on = (e: Event) => {
      const next = (e as CustomEvent<Moment>).detail
      setMoment(next)
      if (next === 'loose') setLook('nosignal')
      if (next === 'back') window.setTimeout(() => setLook('on'), 700)
    }
    window.addEventListener('scene:moment', on)
    return () => window.removeEventListener('scene:moment', on)
  }, [])
  return (
    <>
      {moment === 'loose' && (
        <p className="scene-caption" data-tone="bad">
          O cabo HDMI da TV soltou
        </p>
      )}
      {moment === 'back' && (
        <p className="scene-caption" data-tone="good">
          Cabo de volta: o timer volta sozinho na TV
        </p>
      )}
      <Room tv={look} cable={moment === 'loose' ? 'out' : 'in'} />
    </>
  )
}

const scene: Scene = {
  state: () => store(),
  View,
  acts: {
    loose: () => emit('moment', 'loose'),
    back: () => emit('moment', 'back')
  }
}

export default scene
