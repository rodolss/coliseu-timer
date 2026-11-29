import { useEffect, useRef } from 'react'
import { announcementFacts, speechSsml, type AnnouncementFact } from '@shared/announcements'
import type { AppState } from '@shared/model'
import type { AlarmProgress } from './AlarmPlayer'

/** How long a "report the results" waits for its alarm to start, and at most to finish. */
const ALARM_START_GRACE_MS = 1500
const ALARM_MAX_WAIT_MS = 30_000

interface Options {
  /** Spoken announcements are on (Configurações). */
  enabled: boolean
  /** Whether this window says an announcement (where that championship's alarm plays). */
  audible: (fact: AnnouncementFact) => boolean
  /** The alarms sounding in this window, to say "report the results" once its alarm is over. */
  progress: ReadonlyMap<string, AlarmProgress>
  /** Says an SSML sentence (queued after any sentence being said). */
  say: (ssml: string, volume: number) => void
}

/**
 * Says what happens while the window is open: a round starting, check-in opening and closing,
 * and "report the results" after the alarm when time is over. Each is said once. What was already
 * going on when the window opened is not said, like the alarms.
 */
export function useAnnouncements(state: AppState | null, now: number, { enabled, audible, progress, say }: Options): void {
  const seen = useRef<Set<string> | null>(null)
  const waiting = useRef<{ fact: AnnouncementFact; since: number }[]>([])

  useEffect(() => {
    if (!state) return
    const facts = announcementFacts(state, now)
    if (seen.current === null) {
      seen.current = new Set(facts.map((f) => f.key))
      return
    }
    for (const fact of facts) {
      if (seen.current.has(fact.key)) continue
      seen.current.add(fact.key)
      if (!enabled || !audible(fact)) continue
      if (fact.afterAlarm) waiting.current.push({ fact, since: now })
      else say(speechSsml(fact.speech), fact.volume)
    }
    // "Report the results" waits for its alarm: until it has played, or has not started at all.
    waiting.current = waiting.current.filter(({ fact, since }) => {
      const alarm = progress.get(fact.afterAlarm!)
      const ready = alarm ? alarm.done : now - since >= ALARM_START_GRACE_MS
      if (ready || now - since >= ALARM_MAX_WAIT_MS) {
        say(speechSsml(fact.speech), fact.volume)
        return false
      }
      return true
    })
    // Each tick: `now` moves, facts come and go.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, now, enabled, progress])
}
