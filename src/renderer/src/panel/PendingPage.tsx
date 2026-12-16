import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { nameKey, pendencies } from '@shared/roster'
import { dispatch } from '../api'
import { Page } from '../components/Page'
import { shortDate } from './RosterDialog'

const money = (n: number): string => prizeAmount(n, 'money')

/** Who still owes, and for which tournaments, even long after they ended. */
export function PendingPage({ state, now }: { state: AppState; now: number }) {
  const [search, setSearch] = useState('')
  const all = pendencies(state, now)
  const total = all.reduce((sum, p) => sum + p.total, 0)
  const shown = all.filter((p) => nameKey(p.name).includes(nameKey(search)))
  return (
    <Page title="Pendências" subtitle={`${all.length} ${all.length === 1 ? 'pessoa' : 'pessoas'} · ${money(total)} a receber`} className="page--roster">
      <input className="input roster__search" aria-label="Buscar nome" placeholder="Buscar nome..." value={search} onChange={(e) => setSearch(e.target.value)} />
      {all.length === 0 && <p className="empty-hint__text">Ninguém devendo. Quem não pagar um torneio encerrado aparece aqui.</p>}
      <ul className="pending">
        {shown.map((p) => (
          <li key={p.playerId} className="scard" aria-label={p.name}>
            <div className="scard__head">
              <h4>{p.name}</h4>
              <strong>{money(p.total)}</strong>
            </div>
            {p.items.map((d) => (
              <div key={d.rosterId} className="srow">
                <span className="srow__text">
                  <strong>{d.tournament}</strong>
                  <small>
                    {shortDate(d.date)} · {d.fee === null ? 'sem valor informado' : money(d.fee)}
                  </small>
                </span>
                <button type="button" className="btn btn--sm" onClick={() => dispatch({ type: 'roster/pay', id: d.rosterId, playerId: p.playerId, paid: true })}>
                  Pago
                </button>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </Page>
  )
}
