import { playersLabel } from '@shared/format'
import type { AppState } from '@shared/model'
import { prizeLabels, prizeSplit } from '@shared/prize'
import { registrationStage } from '@shared/roster'
import { swissRounds } from '@shared/swiss'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { money, RosterAdd, RosterFee, RosterList } from './RosterParts'

/** A tournament's registrations and who paid, once they were closed (before that, see TournamentSetupDialog). */
export function RosterDialog({ id, state, now, onClose }: { id: string; state: AppState; now: number; onClose: () => void }) {
  const c = state.championships.find((x) => x.id === id)
  const roster = state.rosters.find((r) => r.id === id)
  const entries = roster?.entries ?? []
  const paid = entries.filter((e) => e.paidAt !== null).length
  const signedUp = entries.filter((e) => e.signedUpAt).length
  // Closed before the start, names are locked; once it has started, late players get in.
  const locked = c ? registrationStage(c) === 'closed' : false
  const split = c ? prizeSplit(c.players, c.prize) : null
  const labels = split && c ? prizeLabels(split, c.prize) : null
  const rounds = c && !c.ended && entries.length > 1 ? Math.max(c.round, swissRounds(entries.length)) : null

  return (
    <Dialog
      title={`Inscritos · ${c?.name ?? roster?.name ?? 'Torneio'}`}
      kicker="Lista do torneio"
      onClose={onClose}
      wide
      actions={
        <>
          {locked && (
            <button
              type="button"
              className="btn dialog__actions-left"
              onClick={() => {
                dispatch({ type: 'roster/reopen', id })
                onClose()
              }}
            >
              Reabrir inscrições
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
        </>
      }
    >
      <div className="roster">
        {locked && (
          <p className="roster__stage">
            <strong>Inscrições finalizadas.</strong> O torneio já pode começar. Para mudar os nomes, reabra as inscrições.
          </p>
        )}
        <p className="roster__summary" data-testid="roster-summary">
          {entries.length} {entries.length === 1 ? 'inscrito' : 'inscritos'} · {paid} {paid === 1 ? 'pago' : 'pagos'} · {signedUp} no app · Entrada {money((roster?.fee ?? 0) * paid)}
        </p>
        {labels && (
          <p className="field-hint">
            Premiação {labels.pot}: {labels.places.map((p, i) => `${i + 1}º ${p}`).join(' | ')}
          </p>
        )}
        {rounds !== null && c && rounds !== c.totalRounds && (
          <p className="field-hint">
            Com {playersLabel(entries.length)}, o suíço pede {rounds} {rounds === 1 ? 'rodada' : 'rodadas'} (hoje são {c.totalRounds}).{' '}
            <button type="button" className="link-btn" onClick={() => dispatch({ type: 'championship/update', id, patch: { totalRounds: rounds } })}>
              Usar {rounds} {rounds === 1 ? 'rodada' : 'rodadas'}
            </button>
          </p>
        )}
        {!locked && <RosterAdd id={id} state={state} />}
        <RosterFee id={id} state={state} />
        <RosterList id={id} state={state} now={now} remove={!locked} />
      </div>
    </Dialog>
  )
}
