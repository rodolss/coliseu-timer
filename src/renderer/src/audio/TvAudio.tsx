import { tvAlarmIds } from '@shared/alarms'
import type { AppState, Championship, Tv } from '@shared/model'
import { useDeviceKey } from '../hooks'
import { useSpeaker } from './Speaker'
import { useAlarms, type CreatePlayer } from './useAlarms'
import { useDrawSounds } from './DrawSounds'
import { useAnnouncements } from './useAnnouncements'

const NONE: Championship[] = []

interface Props {
  state: AppState
  tv: Tv
  now: number
  createPlayer?: CreatePlayer
}

/**
 * What a TV sounds on its own output: the alarms no other output already plays (the panel, or an
 * earlier TV on this output), and the announcements of those championships. The TV's window
 * renders it; the panel renders it for a TV that has no live window (no screen, opening, or
 * reopening after a crash), so that output never misses an alarm.
 */
export function TvAudio({ state, tv, now, createPlayer }: Props): null {
  const deviceKey = useDeviceKey()
  const audible = tvAlarmIds(state, tv.id, deviceKey)
  const toSound = audible.size ? state.championships.filter((c) => audible.has(c.id)) : NONE
  // Moments already going on when this starts stay silent: they were sounded elsewhere.
  const { progress } = useAlarms(toSound, now, tv.audioDeviceId, true, { ready: true, seedFrom: state.championships, createPlayer })
  // A TV says the announcements of the championships whose alarm it sounds (never twice on one output).
  const speaker = useSpeaker(tv.audioDeviceId)
  useAnnouncements(state, now, {
    enabled: state.settings.voiceAnnouncements,
    audible: (fact) => fact.championshipId !== null && audible.has(fact.championshipId),
    progress,
    say: (ssml, volume) => speaker.say(ssml, volume)
  })
  // A draw sounds where the alarms of its tournament do.
  useDrawSounds(toSound, now, tv.audioDeviceId, state.settings.drawVolume)
  return null
}
