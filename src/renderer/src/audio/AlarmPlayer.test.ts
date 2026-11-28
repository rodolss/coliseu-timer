import { describe, expect, test, vi } from 'vitest'
import type { SoundRef } from '@shared/model'
import { AlarmPlayer, type AudioLike } from './AlarmPlayer'

function fakeAudioFactory(playResult: () => Promise<void> = () => Promise.resolve()) {
  const created: (AudioLike & { play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; setSinkId: ReturnType<typeof vi.fn> })[] = []
  const factory = () => {
    const el = {
      src: '',
      loop: false,
      volume: 1,
      currentTime: 0,
      play: vi.fn(playResult),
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
  test('plays one looping element per active alarm and stops the ones that end', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync([
      { id: 'a', sound: classic, volume: 0.5 },
      { id: 'b', sound: classic, volume: 1 }
    ])
    expect(created).toHaveLength(2)
    expect(created.every((el) => el.play.mock.calls.length === 1 && el.loop)).toBe(true)
    expect(created[0]!.volume).toBe(0.5)
    player.sync([{ id: 'b', sound: classic, volume: 1 }])
    expect(created[0]!.pause).toHaveBeenCalledTimes(1)
    expect(created[1]!.pause).not.toHaveBeenCalled()
  })

  test('keeps playing without restarting when the same alarms sync again', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    const active = [{ id: 'a', sound: classic, volume: 1 }]
    player.sync(active)
    player.sync(active)
    expect(created).toHaveLength(1)
    expect(created[0]!.play).toHaveBeenCalledTimes(1)
  })

  test('routes sound to the chosen output device', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.setDevice('hdmi-tv-1')
    player.sync([{ id: 'a', sound: classic, volume: 1 }])
    expect(created[0]!.setSinkId).toHaveBeenCalledWith('hdmi-tv-1')
  })

  test('reports when the browser blocks playback', async () => {
    const { factory } = fakeAudioFactory(() => Promise.reject(new Error('NotAllowedError')))
    const onBlocked = vi.fn()
    const player = new AlarmPlayer(factory, onBlocked)
    player.sync([{ id: 'a', sound: classic, volume: 1 }])
    await vi.waitFor(() => expect(onBlocked).toHaveBeenCalledWith(true))
  })

  test('dispose stops everything', () => {
    const { factory, created } = fakeAudioFactory()
    const player = new AlarmPlayer(factory)
    player.sync([{ id: 'a', sound: classic, volume: 1 }])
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
