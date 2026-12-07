import { isWaitingResults, remainingAt, type TimerState } from './timer'

const pad = (n: number): string => String(n).padStart(2, '0')

export function formatTime(ms: number): string {
  const totalSeconds = Math.ceil(Math.abs(ms) / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const body = hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
  return ms < 0 && totalSeconds > 0 ? `-${body}` : body
}

export function formatClock(epochMs: number): string {
  const d = new Date(epochMs)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function roundLabel(round: number, total: number): string {
  return round <= total ? `RODADA ${round} DE ${total}` : `RODADA ${round}`
}

/** "12 jogadores", "1 jogador". */
export function playersLabel(players: number): string {
  return `${players} ${players === 1 ? 'jogador' : 'jogadores'}`
}

export function statusLabel(t: TimerState, now: number): string {
  if (t.status === 'finished') return 'Tempo encerrado'
  if (isWaitingResults(t, now)) return t.status === 'paused' ? 'Aguardando resultados (pausado)' : 'Aguardando resultados'
  if (remainingAt(t, now) < 0) return t.status === 'paused' ? 'Tempo extra (pausado)' : 'Tempo extra'
  if (t.status === 'running') return 'Em andamento'
  if (t.status === 'paused') return 'Pausado'
  return 'Pronto'
}

export function progressPercent(t: TimerState, now: number): number {
  if (t.configuredDurationMs === 0) return 0
  const remaining = remainingAt(t, now)
  if (remaining < 0) {
    return t.overtimeDurationMs > 0 ? Math.min(100, (Math.abs(remaining) / t.overtimeDurationMs) * 100) : 100
  }
  return Math.max(0, Math.min(100, (remaining / t.configuredDurationMs) * 100))
}

export type VisualState = 'ready' | 'running' | 'paused' | 'overtime' | 'finished'

export function visualState(t: TimerState, now: number): VisualState {
  if (t.status === 'finished') return 'finished'
  if (remainingAt(t, now) < 0) return 'overtime'
  return t.status
}

/** The banner a TV slot shows: the game message once time is up, "Reportem os resultados" after overtime. */
export function slotMessage(c: { timer: TimerState; endMessage: string; finalMessage: string; ended?: boolean }, now: number): string | null {
  if (c.ended) return null
  const state = visualState(c.timer, now)
  const overtimeOver = (state === 'finished' && c.timer.overtimeEnabled && c.timer.overtimeDurationMs > 0) || isWaitingResults(c.timer, now)
  const message = overtimeOver ? c.finalMessage : state === 'overtime' || state === 'finished' ? c.endMessage : ''
  return message.trim() ? message : null
}

/**
 * The planned rounds are over: the last (or an extra) round's time is up. The organizer then ends
 * the tournament or starts one more round.
 */
export function isLastRoundOver(
  c: { ended: boolean; round: number; totalRounds: number; timer: TimerState },
  now: number
): boolean {
  if (c.ended || c.round < c.totalRounds) return false
  return c.timer.status === 'finished' || isWaitingResults(c.timer, now)
}
