import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { nameKey, pendencies, refunds } from '@shared/roster'
import { dispatch } from '../api'
import { Page } from '../components/Page'
import { ago, fullDate, PlayerDialog } from './PlayerDialog'

const money = (n: number): string => prizeAmount(n, 'money')
const ORDERS = [
  ['total', 'Maior valor'],
  ['oldest', 'Mais antiga'],
  ['name', 'Nome']
] as const

/** Who still owes, and for which tournaments, even long after they ended; a click opens their whole history. */
export function PendingPage({ state, now }: { state: AppState; now: number }) {
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState<(typeof ORDERS)[number][0]>('total')
  const [open, setOpen] = useState<string | null>(null)
  const all = pendencies(state, now).map((p) => ({ ...p, oldest: Math.min(...p.items.map((d) => d.date)) }))
  const back = refunds(state)
  const total = all.reduce((sum, p) => sum + p.total, 0)
  const debts = all.reduce((sum, p) => sum + p.items.length, 0)
  const shown = all
    .filter((p) => nameKey(p.name).includes(nameKey(search)))
    .sort((a, b) => (order === 'oldest' ? a.oldest - b.oldest : order === 'name' ? a.name.localeCompare(b.name, 'pt-BR') : 0))
  return (
    <Page title="Pendências" subtitle={`${all.length} ${all.length === 1 ? 'pessoa' : 'pessoas'} · ${money(total)} a receber`} className="page--roster">
      {all.length === 0 ? (
        <p className="empty-hint__text">Ninguém devendo. Quem não pagar um torneio encerrado aparece aqui.</p>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat stat--due">
              <span className="stat__label">A receber</span>
              <span className="stat__value">{money(total)}</span>
            </div>
            <div className="stat">
              <span className="stat__label">Inscrições em aberto</span>
              <span className="stat__value">{debts}</span>
            </div>
            <div className="stat">
              <span className="stat__label">Mais antiga</span>
              <span className="stat__value stat__value--text">{ago(Math.min(...all.map((p) => p.oldest)), now)}</span>
            </div>
          </div>
          <div className="pending__tools">
            <input className="input" aria-label="Buscar nome" placeholder="Buscar nome..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="segmented" role="radiogroup" aria-label="Ordem">
              {ORDERS.map(([key, label]) => (
                <button key={key} type="button" role="radio" aria-checked={order === key} onClick={() => setOrder(key)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <ul className="pending">
        {shown.map((p) => (
          <li key={p.playerId} className="scard" aria-label={p.name}>
            <div className="scard__head">
              <div>
                <h4>
                  <button type="button" className="pending__name" onClick={() => setOpen(p.playerId)}>
                    {p.name}
                  </button>
                </h4>
                <p>
                  {p.items.length} {p.items.length === 1 ? 'inscrição' : 'inscrições'} em aberto · a mais antiga {ago(p.oldest, now)}
                </p>
              </div>
              <strong className="pending__total">{money(p.total)}</strong>
            </div>
            {p.items.map((d) => (
              <div key={d.rosterId} className="srow">
                <span className="srow__text">
                  <strong>
                    {d.game} · {d.tournament}
                  </strong>
                  <small>
                    {fullDate(d.date)} ({ago(d.date, now)})
                  </small>
                </span>
                <span className="pending__fee">{d.fee === null ? 'sem valor informado' : money(d.fee)}</span>
                <button type="button" className="btn btn--sm" onClick={() => dispatch({ type: 'roster/pay', id: d.rosterId, playerId: p.playerId, paid: true })}>
                  Pago
                </button>
              </div>
            ))}
            <button type="button" className="link-btn pending__more" aria-label={`Ver histórico de ${p.name}`} onClick={() => setOpen(p.playerId)}>
              Ver histórico completo
            </button>
          </li>
        ))}
      </ul>
      {back.length > 0 && (
        <section className="scard pending__refunds" aria-label="A devolver">
          <div className="scard__head">
            <div>
              <h4>A devolver</h4>
              <p>Quem pagou um torneio que foi cancelado.</p>
            </div>
          </div>
          {back.map((r) => (
            <div key={`${r.rosterId}-${r.playerId}`} className="srow">
              <span className="srow__text">
                <strong>{r.name}</strong>
                <small>
                  {r.game} · {r.tournament} · {fullDate(r.date)}
                </small>
              </span>
              <span className="pending__fee">{r.fee === null ? 'sem valor informado' : money(r.fee)}</span>
              <button type="button" className="btn btn--sm" onClick={() => dispatch({ type: 'roster/pay', id: r.rosterId, playerId: r.playerId, paid: false })}>
                Devolvido
              </button>
            </div>
          ))}
        </section>
      )}
      {open && <PlayerDialog id={open} state={state} now={now} onClose={() => setOpen(null)} />}
    </Page>
  )
}
