import { useState } from 'react'
import { drawOnTv, drawPool, isFighting, MAX_DRAW_MS, pickOne, validDrawMs } from '@shared/draw'
import type { AppState, Championship } from '@shared/model'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { DrawArena } from '../components/DrawArena'

const random = () => crypto.getRandomValues(new Uint32Array(1))[0]!
const MINUTE = 60_000
const LENGTHS = [
  { ms: 30_000, label: '30 s' },
  { ms: MINUTE, label: '1 min' },
  { ms: 5 * MINUTE, label: '5 min' },
  { ms: 10 * MINUTE, label: '10 min' },
  { ms: 15 * MINUTE, label: '15 min' },
  { ms: 30 * MINUTE, label: '30 min' }
]

interface Props {
  championship: Championship
  state: AppState
  now: number
  /** It is on some TV: the draw shows there. */
  onTv: boolean
  onClose: () => void
}

/** Draws one of the tournament's players, over some seconds or a whole break: the same fight here and on its TVs. */
export function DrawDialog({ championship: c, state, now, onTv, onClose }: Props) {
  const [lengthMs, setLengthMs] = useState(state.settings.drawMs)
  const [typed, setTyped] = useState(() => (LENGTHS.some((l) => l.ms === lengthMs) ? '' : String(lengthMs / MINUTE)))
  const volume = Math.round(state.settings.drawVolume * 100)
  const nameOf = new Map(state.players.map((p) => [p.id, p.name]))
  const fighting = c.draw !== undefined && isFighting(c.draw, now)
  const pool = drawPool(
    c,
    state.rosters.find((r) => r.id === c.id)
  )
  // The one in the arena is not told before its time.
  const told = (c.drawn ?? []).filter((id) => !(fighting && id === c.draw?.winner)).flatMap((id) => nameOf.get(id) ?? [])
  const start = () => {
    const winner = pickOne(pool, random)
    if (winner) dispatch({ type: 'draw/start', id: c.id, winner, lengthMs })
  }
  const type = (raw: string) => {
    setTyped(raw)
    const ms = raw.trim() ? validDrawMs(Number(raw.replace(',', '.')) * MINUTE) : null
    if (ms !== null) setLengthMs(ms)
  }
  return (
    <Dialog
      title="Sorteio entre os inscritos"
      kicker={c.name}
      onClose={onClose}
      wide
      actions={
        <>
          {fighting ? (
            <button type="button" className="btn dialog__actions-left" title="Ninguém é sorteado e as TVs voltam ao que mostravam" onClick={() => dispatch({ type: 'draw/stop', id: c.id })}>
              Cancelar sorteio
            </button>
          ) : (
            drawOnTv(c, now) &&
            onTv && (
              <button type="button" className="btn dialog__actions-left" onClick={() => dispatch({ type: 'draw/stop', id: c.id })}>
                Tirar da TV
              </button>
            )
          )}
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
          {fighting ? (
            <button type="button" className="btn btn--primary" title="A batalha termina em poucos segundos" onClick={() => dispatch({ type: 'draw/finish', id: c.id })}>
              Terminar agora
            </button>
          ) : (
            <button type="button" className="btn btn--primary" disabled={pool.length === 0} onClick={start}>
              {c.draw ? 'Sortear outro' : 'Sortear'}
            </button>
          )}
        </>
      }
    >
      <div className="draw-dialog">
        {fighting ? (
          <p className="dialog__hint">Pode fechar esta janela: o sorteio continua {onTv ? 'nas TVs' : 'e o resultado fica aqui'}.</p>
        ) : (
          <>
            <div className="draw-dialog__length">
              <strong>Tempo até sair o sorteado</strong>
              <div className="segmented" role="radiogroup" aria-label="Tempo até sair o sorteado">
                {LENGTHS.map((l) => (
                  <button
                    key={l.ms}
                    type="button"
                    role="radio"
                    aria-checked={lengthMs === l.ms}
                    onClick={() => {
                      setLengthMs(l.ms)
                      setTyped('')
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <label>
                ou
                <input className="input" type="number" min={0.5} max={MAX_DRAW_MS / MINUTE} step="any" aria-label="Outro tempo, em minutos" value={typed} onChange={(e) => type(e.target.value)} />
                min
              </label>
            </div>
            <p className="dialog__hint">
              {pool.length === 0 ? 'Todos já foram sorteados.' : `${pool.length} ${pool.length === 1 ? 'participa' : 'participam'} do sorteio.`}{' '}
              {onTv ? 'Nas TVs, ele fica na frente de tudo, com a contagem do tempo.' : 'Este torneio está fora das TVs: o sorteio aparece só aqui.'}
            </p>
          </>
        )}
        {c.draw && (
          <div className="draw-dialog__arena">
            <DrawArena key={c.draw.at} draw={c.draw} nameOf={nameOf} now={now} />
          </div>
        )}
        <div className="volume-row">
          <label className="field form-row__grow">
            {volume === 0 ? 'Sons da batalha: desligados' : `Sons da batalha: ${volume}%`}
            <input className="range" type="range" min={0} max={100} step={5} value={volume} onChange={(e) => dispatch({ type: 'settings/update', patch: { drawVolume: Number(e.target.value) / 100 } })} />
          </label>
        </div>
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
