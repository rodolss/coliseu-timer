import { useState, type FormEvent } from 'react'
import { playersLabel } from '@shared/format'
import type { AppState } from '@shared/model'
import { prizeAmount, prizeSplit } from '@shared/prize'
import { debtsOf, parseNames, parseTom, registrationStage, type Person } from '@shared/roster'
import { swissRounds } from '@shared/swiss'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { CloseIcon } from '../components/icons'
import { toast } from '../components/toast'

const money = (n: number): string => prizeAmount(n, 'money')
export const shortDate = (ms: number): string => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

/** A tournament's registrations and who paid: what used to be a sheet of paper on the counter. */
export function RosterDialog({ id, state, now, onClose }: { id: string; state: AppState; now: number; onClose: () => void }) {
  const [name, setName] = useState('')
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const c = state.championships.find((x) => x.id === id)
  const roster = state.rosters.find((r) => r.id === id)
  const entries = roster?.entries ?? []
  const fee = roster?.fee ?? null
  const paid = entries.filter((e) => e.paidAt !== null).length
  const byId = new Map(state.players.map((p) => [p.id, p]))
  const title = c?.name ?? roster?.name ?? 'Torneio'

  // Closed before the start, names are locked; once it has started, late players get in as before.
  const stage = c ? registrationStage(c) : null
  const locked = stage === 'closed'
  const unpaid = fee === 0 ? 0 : entries.length - paid
  const finish = () => {
    dispatch({ type: 'roster/close', id })
    toast('Inscrições finalizadas')
    onClose()
  }

  const add = (people: Person[]) => dispatch({ type: 'roster/add', id, people })
  const addTyped = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) add([{ name: name.trim() }])
    setName('')
  }
  const found = parseNames(pasted)
  const readTom = async (file: File | undefined) => {
    if (!file) return
    const people = parseTom(await file.text())
    if (people.length === 0) return toast('Nenhum jogador nesse arquivo do TOM')
    add(people)
    toast(`${playersLabel(people.length)} do TOM na lista`)
  }

  const split = c ? prizeSplit(c.players, c.prize) : null
  const rounds = c && !c.ended && entries.length > 1 ? Math.max(c.round, swissRounds(entries.length)) : null

  return (
    <Dialog
      title={`Inscritos · ${title}`}
      kicker="Lista do torneio"
      onClose={onClose}
      wide
      actions={
        <>
          {locked && (
            <button type="button" className="btn dialog__actions-left" onClick={() => dispatch({ type: 'roster/reopen', id })}>
              Reabrir inscrições
            </button>
          )}
          <button type="button" className={`btn${stage === 'open' ? '' : ' btn--primary'}`} onClick={onClose}>
            Fechar
          </button>
          {stage === 'open' && (
            <button type="button" className={`btn${entries.length ? ' btn--primary' : ''}`} onClick={finish}>
              {entries.length ? 'Finalizar inscrições' : 'Finalizar sem lista'}
            </button>
          )}
        </>
      }
    >
      {stage === 'open' && (
        <p className="roster__stage">
          <strong>Inscrições abertas.</strong> O torneio só começa depois de finalizá-las.
          {entries.length === 0
            ? ' Sem lista, o número de jogadores é digitado ao iniciar.'
            : unpaid > 0 && ` ${unpaid} ${unpaid === 1 ? 'inscrito ainda não pagou' : 'inscritos ainda não pagaram'}: dá para marcar depois.`}
        </p>
      )}
      {locked && (
        <p className="roster__stage roster__stage--closed">
          <strong>Inscrições finalizadas.</strong> O torneio já pode começar. Para mudar os nomes, reabra as inscrições.
        </p>
      )}
      <p className="roster__summary" data-testid="roster-summary">
        {entries.length} {entries.length === 1 ? 'inscrito' : 'inscritos'} · {paid} {paid === 1 ? 'pago' : 'pagos'} · Entrada {money((fee ?? 0) * paid)}
      </p>
      {split && c && (
        <p className="field-hint">
          Premiação {prizeAmount(split.pot, c.prize.unit)}: {split.prizes.map((p, i) => `${i + 1}º ${prizeAmount(p, c.prize.unit)}`).join(' · ')}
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

      {!locked && (
        <form className="roster__add" onSubmit={addTyped}>
          <input className="input form-row__grow" aria-label="Nome do jogador" list="roster-players" placeholder="Nome do jogador" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <datalist id="roster-players">
            {state.players.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
          <button type="submit" className="btn btn--primary">
            Adicionar
          </button>
          <button type="button" className="btn" aria-expanded={pasting} onClick={() => setPasting((v) => !v)}>
            Colar lista
          </button>
          <label className="btn roster__tom">
            Ler TOM
            <input type="file" accept=".tdf,.xml" aria-label="Arquivo do TOM" onChange={(e) => void readTom(e.target.files?.[0]).then(() => (e.target.value = ''))} />
          </label>
        </form>
      )}
      {!locked && pasting && (
        <div className="roster__paste">
          <textarea className="input" aria-label="Lista copiada do site" rows={6} placeholder="Selecione a lista no site do jogo, copie e cole aqui (um nome por linha)" value={pasted} onChange={(e) => setPasted(e.target.value)} />
          {found.length > 0 && <p className="field-hint">Vão entrar: {found.join(', ')}</p>}
          <button
            type="button"
            className="btn btn--primary"
            disabled={found.length === 0}
            onClick={() => {
              add(found.map((n) => ({ name: n })))
              setPasted('')
              setPasting(false)
            }}
          >
            Adicionar {found.length} {found.length === 1 ? 'nome' : 'nomes'}
          </button>
        </div>
      )}

      <label className="field roster__fee">
        Valor da inscrição (R$)
        <input
          className="input"
          type="number"
          min={0}
          key={fee ?? 'none'}
          defaultValue={fee ?? ''}
          disabled={!roster}
          onBlur={(e) => {
            const next = e.target.value === '' ? null : Number(e.target.value)
            if (next !== fee) dispatch({ type: 'roster/fee', id, fee: next })
          }}
        />
      </label>

      <ul className="roster__list">
        {entries.map((entry) => {
          const player = byId.get(entry.playerId)
          const label = player?.name ?? 'Jogador'
          const debts = debtsOf(state, entry.playerId, now, id)
          return (
            <li key={entry.playerId} className="roster__row" aria-label={label}>
              <span className="roster__name">
                {label}
                {debts.map((d) => (
                  <button key={d.rosterId} type="button" className="roster__debt" title={`${d.tournament}: clique quando pagar`} onClick={() => dispatch({ type: 'roster/pay', id: d.rosterId, playerId: entry.playerId, paid: true })}>
                    ⚠ deve {d.fee === null ? '' : `${money(d.fee)} `}de {shortDate(d.date)}
                  </button>
                ))}
              </span>
              <button
                type="button"
                className={`btn btn--sm roster__pay${entry.paidAt !== null ? ' roster__pay--paid' : ''}`}
                aria-pressed={entry.paidAt !== null}
                onClick={() => dispatch({ type: 'roster/pay', id, playerId: entry.playerId, paid: entry.paidAt === null })}
              >
                {entry.paidAt !== null ? 'Pago' : 'Pagar'}
              </button>
              {!locked && (
                <button type="button" className="btn btn--ghost btn--icon" aria-label={`Remover ${label}`} title="Tirar da lista" onClick={() => dispatch({ type: 'roster/remove', id, playerId: entry.playerId })}>
                  <CloseIcon />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {entries.length === 0 && <p className="empty-hint__text">Ninguém inscrito ainda.</p>}
    </Dialog>
  )
}
