import { useState, type FormEvent } from 'react'
import { playersLabel } from '@shared/format'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { debtsOf, parseNames, parseTom, type Person } from '@shared/roster'
import { dispatch } from '../api'
import { CloseIcon } from '../components/icons'
import { toast } from '../components/toast'

/** The pieces of a registration list, shared by the steps before the start and the list opened later. */

export const money = (n: number): string => prizeAmount(n, 'money')
export const shortDate = (ms: number): string => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

/** Puts names on the list: typed, pasted from the game's site, or read from a TOM file. */
export function RosterAdd({ id, state }: { id: string; state: AppState | null }) {
  const [name, setName] = useState('')
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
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
  return (
    <>
      <form className="roster__add" onSubmit={addTyped}>
        <input className="input form-row__grow" aria-label="Nome do jogador" list="roster-players" placeholder="Nome do jogador" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <datalist id="roster-players">
          {state?.players.map((p) => (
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
      {pasting && (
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
    </>
  )
}

/** What it costs to enter. */
export function RosterFee({ id, state }: { id: string; state: AppState | null }) {
  const roster = state?.rosters.find((r) => r.id === id)
  const fee = roster?.fee ?? null
  return (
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
  )
}

/** Who is on the list, in alphabetical order, who paid (a switch) and what they owe from before; names come off when asked. */
export function RosterList({ id, state, now, remove = false }: { id: string; state: AppState | null; now: number; remove?: boolean }) {
  const entries = state?.rosters.find((r) => r.id === id)?.entries ?? []
  if (!state || entries.length === 0) return <p className="empty-hint__text">Ninguém inscrito ainda.</p>
  const byId = new Map(state.players.map((p) => [p.id, p.name]))
  const people = entries.map((entry) => ({ entry, label: byId.get(entry.playerId) ?? 'Jogador' })).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  return (
    <ul className="roster__list" aria-label="Inscritos">
      {people.map(({ entry, label }) => {
        return (
          <li key={entry.playerId} className="roster__row" aria-label={label}>
            <span className="roster__name">
              {label}
              {debtsOf(state, entry.playerId, now, id).map((d) => (
                <button key={d.rosterId} type="button" className="roster__debt" title={`${d.tournament}: clique quando pagar`} onClick={() => dispatch({ type: 'roster/pay', id: d.rosterId, playerId: entry.playerId, paid: true })}>
                  ⚠ deve {d.fee === null ? '' : `${money(d.fee)} `}de {shortDate(d.date)}
                </button>
              ))}
            </span>
            <label className={`roster__pay${entry.paidAt !== null ? ' roster__pay--paid' : ''}`}>
              <span aria-hidden="true">{entry.paidAt !== null ? 'Pago' : 'Não pago'}</span>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                aria-label="Pago"
                checked={entry.paidAt !== null}
                onChange={(e) => dispatch({ type: 'roster/pay', id, playerId: entry.playerId, paid: e.target.checked })}
              />
            </label>
            {remove && (
              <button type="button" className="btn btn--ghost btn--icon" aria-label={`Remover ${label}`} title="Tirar da lista" onClick={() => dispatch({ type: 'roster/remove', id, playerId: entry.playerId })}>
                <CloseIcon />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
