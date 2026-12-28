import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { newDraw, type Draw, type DrawSound } from '@shared/draw'
import type { AudioLike } from './AlarmPlayer'
import { DrawSoundPlayer, drawSoundUrl, MUSIC_MS, musicLevel, musicUrl } from './DrawSounds'
import { readFileSync } from 'node:fs'

const NOW = 1_000_000
const draw = newDraw(['a', 'b', 'c'], 'b', 30_000, NOW)

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setup() {
  const made: (AudioLike & { play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn> })[] = []
  const player = new DrawSoundPlayer(() => {
    const el = { src: '', loop: false, volume: 1, currentTime: 0, onerror: null, onended: null, play: vi.fn(() => Promise.resolve()), pause: vi.fn(), setSinkId: vi.fn(() => Promise.resolve()) }
    made.push(el)
    return el
  })
  const run = async (draws: Draw[], from: number, to: number) => {
    for (let t = from; t < to; t += 250) {
      player.tick(draws, t)
      await vi.advanceTimersByTimeAsync(250)
    }
  }
  const count = (sound: DrawSound) => made.filter((el) => el.play.mock.calls.length > 0 && el.src === drawSoundUrl(sound, 0)).length
  return { made, player, run, count }
}

test('each sound plays once, on the chosen output, from the entrance to the winner', async () => {
  const { made, player, run, count } = setup()
  player.setDevice('hdmi-1')
  await run([draw], NOW + 200, NOW + 35_000)
  for (const once of ['march', 'horns', 'drums', 'winner'] as const) expect(count(once)).toBe(1)
  expect(count('out')).toBe(2)
  expect(made[0]!.setSinkId).toHaveBeenCalledWith('hdmi-1')
})

test('joined in the middle, nothing already past is played', async () => {
  const { run, count } = setup()
  await run([draw], NOW + 25_000, NOW + 35_000)
  expect([count('march'), count('horns'), count('winner')]).toEqual([0, 0, 1])
})

test('silent at volume zero, and what is playing follows the volume', async () => {
  const { made, player, run } = setup()
  player.setVolume(0.5)
  await run([draw], NOW, NOW + 500)
  expect(made[0]!.volume).toBeCloseTo(0.3)
  player.setVolume(0)
  expect(made[0]!.volume).toBe(0)
  await run([draw], NOW + 500, NOW + 7000)
  expect(made).toHaveLength(1)
})

test('the music comes with the fight, in a loop, and is over before the winner', async () => {
  const { made, player, run } = setup()
  const music = () => made.filter((el) => el.src === musicUrl())
  await run([draw], NOW, NOW + 7_900)
  expect(music()).toHaveLength(0)
  await run([draw], NOW + 8_000, NOW + 20_000)
  expect(music()).toHaveLength(1)
  expect(music()[0]).toMatchObject({ loop: true, currentTime: 0 })
  const loud = music()[0]!.volume
  await run([draw], NOW + 20_000, NOW + 29_500)
  expect(music()[0]!.volume).toBeLessThan(loud / 2)
  await run([draw], NOW + 29_500, NOW + 30_500)
  expect(music()[0]!.pause).toHaveBeenCalled()
  player.stop()
})

test('opened in the middle, the music goes on from where it would be; in a long draw it is softer', async () => {
  const { made, run } = setup()
  const long = newDraw(['a', 'b', 'c'], 'b', 600_000, NOW)
  const at = NOW + 8_000 + MUSIC_MS * 2 + 5_000
  await run([long], at, at + 300)
  expect(made.find((el) => el.src === musicUrl())!.currentTime).toBeCloseTo(5, 1)
  expect(musicLevel(long, at)).toBeLessThan(musicLevel(draw, NOW + 15_000))
})

test('the length told of the music is that of its file', () => {
  const file = readFileSync('src/renderer/src/assets/arena/sounds/music.wav')
  expect(((file.length - 44) / 2 / file.readUInt32LE(24)) * 1000).toBeCloseTo(MUSIC_MS, -1)
})

test('cancelled, it stops at once', async () => {
  const { made, player, run } = setup()
  await run([draw], NOW, NOW + 500)
  player.tick([], NOW + 500)
  expect(made[0]!.pause).toHaveBeenCalled()
})

test('every sound has its file', () => {
  const urls = (['march', 'horns', 'out', 'drums', 'winner'] as const).map((s) => drawSoundUrl(s, 0)).concat([0, 1, 2, 3, 4].map((n) => drawSoundUrl('clash', n)))
  for (const url of urls) expect(url).toMatch(/\.wav/)
  expect(new Set(urls).size).toBe(10)
  expect(drawSoundUrl('clash', 7)).toBe(drawSoundUrl('clash', 2))
  // The ships and the chariots have their own; the horns are the same.
  const own = (['naval', 'race'] as const).flatMap((k) => [drawSoundUrl('out', 0, k), ...[0, 1, 2].map((n) => drawSoundUrl('clash', n, k))])
  expect(new Set([...urls, ...own]).size).toBe(urls.length + 8)
  expect(own.every(Boolean)).toBe(true)
  expect(drawSoundUrl('horns', 0, 'race')).toBe(drawSoundUrl('horns', 0))
})
