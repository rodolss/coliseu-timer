import { applyCommand, type Command } from './commands'
import type { AppState, NewId } from './model'

/** For tests about what comes after the start: closes the registrations before a tournament's first start. */
export function applyClosing(state: AppState, cmd: Command, now: number, newId: NewId): AppState {
  const ready = cmd.type === 'timer/toggle' ? applyCommand(state, { type: 'roster/close', id: cmd.id }, now, newId) : state
  return applyCommand(ready, cmd, now, newId)
}
