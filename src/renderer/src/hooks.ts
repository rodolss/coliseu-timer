import { useEffect, useMemo, useState } from 'react'
import type { DisplayInfo } from '@shared/displays'
import type { AppState } from '@shared/model'
import type { UpdateInfo } from '@shared/update'
import { api } from './api'
import { makeDeviceKey } from './audio/devices'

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

/** The TVs whose window is open and working, as the main process says (null until it does). */
export function useLiveTvs(): ReadonlySet<string> | null {
  const [live, setLive] = useState<ReadonlySet<string> | null>(null)
  useEffect(() => {
    let alive = true
    const unsubscribe = api().onLiveTvs((ids) => setLive(new Set(ids)))
    void api()
      .getLiveTvs()
      .then((ids) => {
        if (alive) setLive((current) => current ?? new Set(ids))
      })
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])
  return live
}

/** Modo leve: marks the page (html.lite) while it is on, for styles/lite.css. */
export function useLiteClass(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    root.classList.add('lite')
    return () => root.classList.remove('lite')
  }, [enabled])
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

/** Every audio output Windows reports, including its "default"/"communications" pseudo-entries. */
function useRawAudioOutputs(): MediaDeviceInfo[] {
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const md = navigator.mediaDevices
    if (!md?.enumerateDevices) return
    let alive = true
    const load = () =>
      void md.enumerateDevices().then((devices) => {
        if (alive) setOutputs(devices.filter((d) => d.kind === 'audiooutput'))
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

/** Audio outputs (speakers, HDMI TVs…) without Windows' "default" pseudo-entries. */
export function useAudioOutputs(): MediaDeviceInfo[] {
  const outputs = useRawAudioOutputs()
  return useMemo(() => outputs.filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications'), [outputs])
}

/** Maps an output id to the real device behind it (see makeDeviceKey). */
export function useDeviceKey(): (id: string) => string {
  const outputs = useRawAudioOutputs()
  return useMemo(() => makeDeviceKey(outputs), [outputs])
}

/** The running version and where the automatic update stands (null until known). */
export function useUpdate(): UpdateInfo | null {
  const [info, setInfo] = useState<UpdateInfo | null>(null)
  useEffect(() => {
    let alive = true
    const unsubscribe = api().onUpdate((next) => setInfo(next))
    void api()
      .getUpdate()
      .then((initial) => {
        if (alive) setInfo((current) => current ?? initial)
      })
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])
  return info
}
