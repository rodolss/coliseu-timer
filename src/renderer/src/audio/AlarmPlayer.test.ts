import { describe, expect, test, vi } from 'vitest'
import type { SoundRef } from '@shared/model'
import { AlarmPlayer, type AudioLike } from './AlarmPlayer'

function fakeAudioFactory(playResult: (src: string) => Promise<void> = () => Promise.resolve()) {
  const created: (AudioLike & { play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; setSinkId: ReturnType<typeof vi.fn> })[] = []
  const factory = () => {
    const el = {
      src: '',
      loop: false,
      volume: 1,
      currentTime: 0,
      onerror: null as (() => void) | null,
      onended: null as (() => void) | null,
      play: vi.fn((): Promise<void> => playResult(el.src)),
      pause: vi.fn(),
      setSinkId: vi.fn(() => Promise.resolve())
    }
    created.push(el)
    return el
  }
  return { factory, created }
}

const classic: SoundRef = { kind: 'builtin', id: 'classic' }

describe('AlarmPlayer', () => {
  test('plays one element per active alarm and stops the ones that end', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync([
      { id: 'a', sound: classic, volume: 0.5, plays: 1 },
      { id: 'b', sound: classic, volume: 1, plays: 1 }
    ])
    expect(created).toHaveLength(2)
    expect(created.every((el) => el.play.mock.calls.length === 1)).toBe(true)
    expect(created[0]!.volume).toBe(0.5)
    player.sync([{ id: 'b', sound: classic, volume: 1, plays: 1 }])
    expect(created[0]!.pause).toHaveBeenCalledTimes(1)
    expect(created[1]!.pause).not.toHaveBeenCalled()
  })

  test('keeps playing without restarting when the same alarms sync again', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    const active = [{ id: 'a', sound: classic, volume: 1, plays: 1 }]
    player.sync(active)
    player.sync(active)
    expect(created).toHaveLength(1)
    expect(created[0]!.play).toHaveBeenCalledTimes(1)
  })

  test('routes sound to the chosen output device', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.setDevice('hdmi-tv-1')
    player.sync([{ id: 'a', sound: classic, volume: 1, plays: 1 }])
    expect(created[0]!.setSinkId).toHaveBeenCalledWith('hdmi-tv-1')
  })

  test('reports when the browser blocks playback', async () => {
    const { factory } = fakeAudioFactory(() => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })))
    const onBlocked = vi.fn()
    const player = new AlarmPlayer(factory, onBlocked)
    player.sync([{ id: 'a', sound: classic, volume: 1, plays: 1 }])
    await vi.waitFor(() => expect(onBlocked).toHaveBeenCalledWith(true))
  })

  test('dispose stops everything', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync([{ id: 'a', sound: classic, volume: 1, plays: 1 }])
    player.dispose()
    expect(created[0]!.pause).toHaveBeenCalled()
  })

  test('preview plays once without looping', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.preview(classic, 0.3, '')
    expect(created[0]!.loop).toBe(false)
    expect(created[0]!.volume).toBe(0.3)
    expect(created[0]!.play).toHaveBeenCalledTimes(1)
  })
})

describe('AlarmPlayer — a custom sound that cannot play', () => {
  const broken: SoundRef = { kind: 'file', file: 'sumiu.mp3', label: 'meu som.mp3' }

  test('falls back to the classic alarm when the file fails to load', () => {
    const { factory, created } = fakeAudioFactory()
    const onBlocked = vi.fn()
    const player = new AlarmPlayer(factory, onBlocked)
    player.sync([{ id: 'a', sound: broken, volume: 0.7, plays: 1 }])
    created[0]!.onerror?.()
    const fallback = created[1]!
    expect(fallback.src).toBe('./sounds/alarm.mp3')
    expect(fallback.volume).toBe(0.7)
    expect(fallback.play).toHaveBeenCalled()
    expect(onBlocked).not.toHaveBeenCalledWith(true)
  })

  test('falls back when play() rejects for a reason other than autoplay blocking', async () => {
    const { factory, created } = fakeAudioFactory((src) =>
      src.startsWith('coliseu-media:') ? Promise.reject(Object.assign(new Error('bad'), { name: 'NotSupportedError' })) : Promise.resolve()
    )
    const onBlocked = vi.fn()
    const player = new AlarmPlayer(factory, onBlocked)
    player.sync([{ id: 'a', sound: broken, volume: 1, plays: 1 }])
    await vi.waitFor(() => expect(created[1]?.src).toBe('./sounds/alarm.mp3'))
    expect(onBlocked).not.toHaveBeenCalledWith(true)
  })

  test('the next sync does not retry the broken file', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    const active = [{ id: 'a', sound: broken, volume: 1, plays: 1 }]
    player.sync(active)
    created[0]!.onerror?.()
    player.sync(active)
    expect(created).toHaveLength(2)
  })

  test('the classic alarm failing does not loop forever', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync([{ id: 'a', sound: classic, volume: 1, plays: 1 }])
    created[0]!.onerror?.()
    expect(created).toHaveLength(1)
  })
})

describe('AlarmPlayer — counted plays', () => {
  const once = (key: string, plays: number) => [{ id: key, sound: classic, volume: 1, plays }]

  test('plays the sound the configured number of times, then stops', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync(once('c1:final', 3))
    const el = created[0]!
    expect(el.loop).toBe(false)
    expect(el.play).toHaveBeenCalledTimes(1)
    el.onended?.()
    el.onended?.()
    expect(el.play).toHaveBeenCalledTimes(3)
    el.onended?.()
    expect(el.play).toHaveBeenCalledTimes(3)
  })

  test('staying active after the last play does not start it again', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync(once('c1:timeUp', 1))
    created[0]!.onended?.()
    player.sync(once('c1:timeUp', 1))
    expect(created).toHaveLength(1)
    expect(created[0]!.play).toHaveBeenCalledTimes(1)
  })

  test('the next time-up (a new event) plays again', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync(once('c1:timeUp', 1))
    created[0]!.onended?.()
    player.sync([])
    player.sync(once('c1:timeUp', 1))
    expect(created).toHaveLength(2)
  })
})

describe('AlarmPlayer — progress for the panel', () => {
  test('reports which play is sounding and when it is done', () => {
    const { factory, created } = fakeAudioFactory()
    const progress = vi.fn()
    const player = new AlarmPlayer(factory, undefined, progress)
    player.sync([{ id: 'c1:final', sound: classic, volume: 1, plays: 2 }])
    expect(progress).toHaveBeenLastCalledWith('c1:final', { played: 1, plays: 2, done: false })
    created[0]!.onended?.()
    expect(progress).toHaveBeenLastCalledWith('c1:final', { played: 2, plays: 2, done: false })
    created[0]!.onended?.()
    expect(progress).toHaveBeenLastCalledWith('c1:final', { played: 2, plays: 2, done: true })
    player.sync([])
    expect(progress).toHaveBeenLastCalledWith('c1:final', null)
  })
})
