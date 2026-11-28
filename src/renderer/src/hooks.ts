import { useEffect, useState } from 'react'
import type { DisplayInfo } from '@shared/displays'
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

/** Physical displays as the main process sees them, refreshed every few seconds. */
export function useDisplays(intervalMs = 3000): DisplayInfo[] | null {
  const [displays, setDisplays] = useState<DisplayInfo[] | null>(null)
  useEffect(() => {
    let alive = true
    const load = () =>
      void api()
        .listDisplays()
        .then((list) => {
          if (alive) setDisplays(list)
        })
    load()
    const id = window.setInterval(load, intervalMs)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [intervalMs])
  return displays
}

/** Audio outputs (speakers, HDMI TVs…) without Windows' "default" pseudo-entries. */
export function useAudioOutputs(): MediaDeviceInfo[] {
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const md = navigator.mediaDevices
    if (!md?.enumerateDevices) return
    let alive = true
    const load = () =>
      void md.enumerateDevices().then((devices) => {
        if (!alive) return
        setOutputs(
          devices.filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications')
        )
      })
    load()
    md.addEventListener?.('devicechange', load)
    return () => {
      alive = false
      md.removeEventListener?.('devicechange', load)
    }
  }, [])
  return outputs
}
