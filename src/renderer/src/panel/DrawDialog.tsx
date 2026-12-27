import { drawOnTv, drawPool, isFighting, pickOne } from '@shared/draw'
import type { AppState, Championship } from '@shared/model'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { DrawArena } from '../components/DrawArena'

const random = () => crypto.getRandomValues(new Uint32Array(1))[0]!

interface Props {
  championship: Championship
  state: AppState
  now: number
  /** It is on some TV: the draw shows there. */
  onTv: boolean
  onClose: () => void
}

/** Draws one of the tournament's players: the same arena here and on its TVs. */
export function DrawDialog({ championship: c, state, now, onTv, onClose }: Props) {
  const roster = state.rosters.find((r) => r.id === c.id)
  const nameOf = new Map(state.players.map((p) => [p.id, p.name]))
  const names = (ids: string[]) => ids.flatMap((id) => nameOf.get(id) ?? [])
  const fighting = c.draw !== undefined && isFighting(c.draw, now)
  const drawn = c.drawn ?? []
  // The one in the arena is not told before its time.
  const told = names(fighting ? drawn.filter((id) => id !== c.draw?.winner) : drawn)
  const pool = drawPool(c, roster)
  const inArena = names(fighting && c.draw ? [...pool, c.draw.winner] : pool)
  const start = () => {
    const winner = pickOne(pool, random)
    if (winner) dispatch({ type: 'draw/start', id: c.id, winner })
  }
  return (
    <Dialog
      title="Sorteio entre os inscritos"
      kicker={c.name}
      onClose={onClose}
      wide
      actions={
        <>
          {drawOnTv(c, now) && onTv && (
            <button type="button" className="btn dialog__actions-left" onClick={() => dispatch({ type: 'draw/stop', id: c.id })}>
              Tirar da TV
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="btn btn--primary" disabled={fighting || pool.length === 0} onClick={start}>
            {fighting ? 'Sorteando…' : c.draw ? 'Sortear outro' : 'Sortear'}
          </button>
        </>
      }
    >
      <div className="draw-dialog">
        <p className="dialog__hint">
          {pool.length === 0 && !fighting ? 'Todos já foram sorteados.' : `${inArena.length} ${inArena.length === 1 ? 'participa' : 'participam'} do sorteio.`}{' '}
          {onTv ? 'Na TV, ele fica na frente de tudo por uns 35 segundos.' : 'Este torneio está fora das TVs: o sorteio aparece só aqui.'}
        </p>
        {c.draw && (
          <div className="draw-dialog__arena">
            <DrawArena key={c.draw.at} names={fighting ? inArena : [...inArena, nameOf.get(c.draw.winner) ?? '']} winner={nameOf.get(c.draw.winner) ?? ''} at={c.draw.at} now={now} />
          </div>
        )}
        {told.length > 0 && (
          <p className="draw-dialog__told">
            <span>
              Já sorteados, fora dos próximos: <strong>{told.join(', ')}</strong>
            </span>
            {!fighting && (
              <button type="button" className="link-btn" onClick={() => dispatch({ type: 'draw/reset', id: c.id })}>
                Colocar todos de novo
              </button>
            )}
          </p>
        )}
      </div>
    </Dialog>
  )
}
