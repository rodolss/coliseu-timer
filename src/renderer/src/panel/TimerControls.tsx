import { useState } from 'react'
import { formatClock, formatTime } from '@shared/format'
import type { Championship } from '@shared/model'
import { registrationStage } from '@shared/roster'
import { isWaitingResults } from '@shared/timer'
import { dispatch } from '../api'
import { ConfirmDialog, Dialog } from '../components/Dialog'
import { NextIcon, PauseIcon, PlayIcon } from '../components/icons'
import { useAppState } from '../hooks'
import { RosterDialog } from './RosterDialog'
import { StartTournamentDialog } from './StartTournamentDialog'

interface Props {
  championship: Championship
  compact?: boolean
  now?: number
  /** A calendar tournament in check-in: it may not start before this time. */
  lockedUntil?: number | null
}

const ADD_STEPS: [string, number][] = [
  ['+30s', 30000],
  ['+1min', 60000],
  ['+5min', 300000]
]

export function TimerControls({ championship: c, compact = false, now = Date.now(), lockedUntil = null }: Props) {
  const [confirm, setConfirm] = useState<'next' | 'last' | null>(null)
  const running = c.timer.status === 'running'
  const alarming = c.timer.status === 'finished' && !c.timer.acknowledged
  // The round is over (time up, or waiting for results with no overtime): starting makes no
  // sense any more; the next step is Próxima rodada.
  const roundOver = c.timer.status === 'finished' || isWaitingResults(c.timer, now)
  // The very first start ends the check-in: ask how many players there are (the rounds follow).
  const [asking, setAsking] = useState(false)
  const firstStart = c.startedAt === null && c.timer.status === 'ready'
  const toggle = () => (firstStart ? setAsking(true) : dispatch({ type: 'timer/toggle', id: c.id }))
  // Before that, the registrations must be closed, on the tournament's list.
  const state = useAppState()
  const [listing, setListing] = useState(false)
  const registering = registrationStage(c) === 'open'
  const dialogs = (
    <>
      {asking && <StartTournamentDialog championship={c} onClose={() => setAsking(false)} />}
      {listing && state && <RosterDialog id={c.id} state={state} now={now} onClose={() => setListing(false)} />}
    </>
  )

  if (alarming) {
    return (
      <button type="button" className={`confirm-finish${compact ? ' confirm-finish--compact' : ''}`} onClick={() => dispatch({ type: 'timer/acknowledge', id: c.id })}>
        <span>Tempo encerrado</span>
        <strong>Confirmar término</strong>
      </button>
    )
  }

  if (compact) {
    return (
      <div className="timer-controls timer-controls--compact">
        {registering ? (
          <button type="button" className="btn btn--sm btn--signup" aria-label={`Finalizar inscrições de ${c.name}`} title="Finalize as inscrições para poder iniciar" onClick={() => setListing(true)}>
            Inscrições
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--sm btn--primary"
            aria-label={
              lockedUntil !== null
                ? `Check-in aberto: ${c.name} libera às ${formatClock(lockedUntil)}`
                : roundOver
                  ? `Rodada encerrada: ${c.name}`
                  : `${running ? 'Pausar' : 'Iniciar'} ${c.name}`
            }
            title={lockedUntil !== null ? `Check-in aberto: libera às ${formatClock(lockedUntil)}` : roundOver ? 'Rodada encerrada' : running ? 'Pausar' : 'Iniciar'}
            disabled={lockedUntil !== null || roundOver}
            onClick={toggle}
          >
            {running ? <PauseIcon /> : <PlayIcon />}
          </button>
        )}
        <button type="button" className="btn btn--sm" aria-label={`Adicionar 1 minuto a ${c.name}`} onClick={() => dispatch({ type: 'timer/add', id: c.id, ms: 60000 })}>
          +1min
        </button>
        {dialogs}
      </div>
    )
  }

  // Waiting for results (no overtime, past zero) is exactly when the organizer starts the next round: no question.
  const next = () => {
    // The planned rounds are done: end the tournament, or release one more round on purpose.
    if (c.round >= c.totalRounds) setConfirm('last')
    else if (running && !isWaitingResults(c.timer, Date.now())) setConfirm('next')
    else dispatch({ type: 'championship/nextRound', id: c.id })
  }

  return (
    <div className="timer-controls">
      {lockedUntil !== null ? (
        // Check-in is open: the tournament starts only at its start time.
        <button type="button" className="btn timer-controls__main timer-controls__locked" disabled aria-label={`Check-in aberto: libera às ${formatClock(lockedUntil)}`}>
          <span>Check-in até {formatClock(lockedUntil)}</span>
          <small>libera em {formatTime(lockedUntil - now)}</small>
        </button>
      ) : roundOver ? (
        <button type="button" className="btn timer-controls__main timer-controls__over" disabled>
          Rodada encerrada
        </button>
      ) : registering ? (
        <button type="button" className="btn btn--signup timer-controls__main" title="Finalize as inscrições para poder iniciar" onClick={() => setListing(true)}>
          Finalizar inscrições
        </button>
      ) : (
        <button type="button" className="btn btn--primary timer-controls__main" onClick={toggle}>
          {running ? <PauseIcon /> : <PlayIcon />}
          {running ? 'Pausar' : 'Iniciar'}
        </button>
      )}
      <div className="timer-controls__add" role="group" aria-label="Adicionar tempo">
        {ADD_STEPS.map(([label, ms]) => (
          <button key={label} type="button" className="btn" onClick={() => dispatch({ type: 'timer/add', id: c.id, ms })}>
            {label}
          </button>
        ))}
      </div>
      {/* No next round before this one has started (it would skip a round by mistake). */}
      <button
        type="button"
        className={`btn timer-controls__next${roundOver ? ' btn--primary timer-controls__next--now' : ''}`}
        disabled={c.timer.status === 'ready'}
        title={c.timer.status === 'ready' ? 'Inicie a rodada primeiro' : undefined}
        onClick={next}
      >
        <NextIcon />
        Próxima rodada
      </button>

      {confirm === 'next' && (
        <ConfirmDialog
          title={`Avançar ${c.name} para a rodada ${c.round + 1}?`}
          confirmLabel="Avançar rodada"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch({ type: 'championship/nextRound', id: c.id })
            setConfirm(null)
          }}
        >
          O timer desta rodada ainda está correndo. Ele será zerado e ficará pronto para a próxima rodada.
        </ConfirmDialog>
      )}
      {dialogs}
      {confirm === 'last' && (
        <Dialog
          title="Esta era a última rodada prevista"
          onClose={() => setConfirm(null)}
          actions={
            <>
              <button type="button" className="btn" onClick={() => setConfirm(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  dispatch({ type: 'championship/nextRound', id: c.id })
                  setConfirm(null)
                }}
              >
                Soltar mais uma rodada
              </button>
              <button
                type="button"
                className="btn btn--primary"
                autoFocus
                onClick={() => {
                  dispatch({ type: 'championship/end', id: c.id })
                  setConfirm(null)
                }}
              >
                Encerrar torneio
              </button>
            </>
          }
        >
          {c.name} estava previsto para {c.totalRounds} {c.totalRounds === 1 ? 'rodada' : 'rodadas'}. Encerre o torneio para a TV mostrar que acabou,
          ou solte a rodada {c.round + 1} se ainda houver jogo.
        </Dialog>
      )}
    </div>
  )
}
