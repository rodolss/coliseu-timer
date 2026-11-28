import { applyCommand, type Command } from '@shared/commands'
import type { AppState, NewId } from '@shared/model'
import { tickState } from '@shared/tick'

export interface Store {
  getState(): AppState
  dispatch(cmd: Command): void
  tick(): void
  flush(): void
  /** Saves the current state now, pending change or not. */
  saveNow(): void
}

export interface StoreOptions {
  initial: AppState
  now: () => number
  newId: NewId
  save: (state: AppState) => void
  broadcast: (state: AppState) => void
  saveDelayMs?: number
}

/** Single source of truth: every change goes through here, is broadcast at once and saved shortly after. */
export function createStore(opts: StoreOptions): Store {
  const saveDelayMs = opts.saveDelayMs ?? 300
  let state = opts.initial
  let pendingSave: ReturnType<typeof setTimeout> | null = null

  const flush = (): void => {
    if (pendingSave === null) return
    clearTimeout(pendingSave)
    pendingSave = null
    opts.save(state)
  }

  const commit = (next: AppState): void => {
    if (next === state) return
    state = next
    opts.broadcast(state)
    if (pendingSave !== null) clearTimeout(pendingSave)
    pendingSave = setTimeout(flush, saveDelayMs)
  }

  return {
    getState: () => state,
    dispatch: (cmd) => commit(applyCommand(state, cmd, opts.now(), opts.newId)),
    tick: () => commit(tickState(state, opts.now())),
    flush,
    saveNow: () => {
      if (pendingSave !== null) clearTimeout(pendingSave)
      pendingSave = null
      opts.save(state)
    }
  }
}
