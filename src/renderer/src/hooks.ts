import { useEffect, useState } from 'react'
import type { AppState } from '@shared/model'
import { api } from './api'

export function useAppState(): AppState | null {
  const [state, setState] = useState<AppState | null>(null)
  useEffect(() => {
    let alive = true
    const unsubscribe = api().onState((next) => setState(next))
    void api()
      .getState()
      .then((initial) => {
        if (alive) setState((current) => current ?? initial)
      })
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])
  return state
}

export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
