import { useEffect, useRef, useState } from 'react'
import { speechesAhead } from '@shared/announcements'
import type { AppState } from '@shared/model'
import { api } from '../api'

/** How often the list is looked at again (today's check-ins come and go). */
const RECHECK_MS = 60_000

/**
 * Makes the announcements before they are needed (each championship's rounds 1 to 10, its
 * "report the results", today's check-ins), so they are said the moment it happens. The main
 * process keeps each sentence as a sound; this only asks once per sentence.
 */
export function useSpeechesAhead(
  state: AppState | null,
  enabled: boolean,
  make: (ssml: string) => Promise<string | null> = (ssml) => api().speak(ssml)
): void {
  const asked = useRef(new Set<string>())
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), RECHECK_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!state || !enabled) return
    for (const ssml of speechesAhead(state, Date.now())) {
      if (asked.current.has(ssml)) continue
      asked.current.add(ssml)
      void make(ssml).catch(() => asked.current.delete(ssml))
    }
    // `state` changes when championships change; `tick` brings today's check-ins in over time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, enabled, tick])
}
