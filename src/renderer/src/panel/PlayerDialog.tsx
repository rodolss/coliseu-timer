import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { playerHistory, type Registration } from '@shared/roster'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { toast } from '../components/toast'

const money = (n: number): string => prizeAmount(n, 'money')
export const fullDate = (ms: number): string => new Date(ms).toLocaleDateString('pt-BR')
const DAY = 86_400_000
/** hoje, ontem, há 12 dias, há 3 meses */
export function ago(ms: number, now: number): string {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  const days = Math.max(0, Math.round((start(now) - start(ms)) / DAY))
  if (days === 0) return 'hoje'
  if (days === 1) return 'ontem'
  if (days < 60) return `há ${days} dias`
  return `há ${Math.floor(days / 30)} meses`
}

const VIEWS = [
  ['all', 'Tudo'],
  ['due', 'A pagar'],
  ['paid', 'Pagos']
] as const

function Situation({ item }: { item: Registration }) {
  if (item.status === 'cancelled') return <span className="status-pill status-pill--muted">{item.paidAt !== null && item.fee !== 0 ? 'Cancelado, a devolver' : 'Cancelado'}</span>
  if (item.status === 'free') return <span className="status-pill status-pill--muted">Gratuito</span>
  if (item.status === 'paid') {
    return (
      <>
        <span className="status-pill status-pill--live">Pago</span>
        <small className="person__when">{fullDate(item.paidAt!)}</small>
      </>
    )
  }
  if (item.status === 'due') return <span className="status-pill status-pill--paused">A pagar</span>
  return <span className="status-pill status-pill--info">Torneio de hoje</span>
}

/** Everything the store knows of a player: what they owe and paid, and each registration. */
export function PlayerDialog({ id, state, now, onClose }: { id: string; state: AppState; now: number; onClose: () => void }) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('all')
  const h = playerHistory(state, id, now)
  if (!h) return null
  const shown = h.items.filter((i) => view === 'all' || i.status === view)
  const debts = h.items.filter((i) => i.status === 'due')
  const back = h.items.filter((i) => i.status === 'cancelled' && i.paidAt !== null).reduce((sum, i) => sum + (i.fee ?? 0), 0)
  const pay = (item: Registration, paid: boolean) => dispatch({ type: 'roster/pay', id: item.rosterId, playerId: id, paid })
  const facts: [string, string][] = [
    ...(back > 0 ? [['A receber da loja', money(back)] as [string, string]] : []),
    ['Primeira vez', h.first === null ? '—' : fullDate(h.first)],
    ['Última vez', h.last === null ? '—' : `${fullDate(h.last)} (${ago(h.last, now)})`],
    ['Joga mais', h.favourite ? `${h.favourite.game} (${h.favourite.count}×)` : '—'],
    ['Paga no dia', h.payments ? `${h.onTime} de ${h.payments} vezes` : '—'],
    ['Telefone', h.player.phone || '—']
  ]
  return (
    <Dialog
      title={h.player.name}
      kicker="Histórico do jogador"
      onClose={onClose}
      xl
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
          {debts.length > 1 && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                debts.forEach((d) => pay(d, true))
                toast(`${debts.length} inscrições de ${h.player.name} marcadas como pagas`)
              }}
            >
              Pagou tudo ({money(h.due)})
            </button>
          )}
        </>
      }
    >
      <div className="person">
        <div className="stat-grid person__stats">
          <div className={`stat${h.due > 0 || debts.length ? ' stat--due' : ''}`}>
            <span className="stat__label">Deve</span>
            <span className="stat__value">{money(h.due)}</span>
          </div>
          <div className="stat">
            <span className="stat__label">Já pagou</span>
            <span className="stat__value">{money(h.paid)}</span>
          </div>
          <div className="stat">
            <span className="stat__label">Inscrições</span>
            <span className="stat__value">{h.visits}</span>
          </div>
          <div className="stat">
            <span className="stat__label">Pagamentos</span>
            <span className="stat__value">{h.payments}</span>
          </div>
        </div>
        <dl className="person__facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="segmented person__views" role="radiogroup" aria-label="Mostrar">
          {VIEWS.map(([key, label]) => (
            <button key={key} type="button" role="radio" aria-checked={view === key} onClick={() => setView(key)}>
              {label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="empty-hint__text">Nada por aqui.</p>
        ) : (
          <table className="reports__table person__table">
            <thead>
              <tr>
                <th>Torneio</th>
                <th>Data</th>
                <th>Inscritos</th>
                <th>Valor</th>
                <th>Situação</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.rosterId}>
                  <td>
                    <strong>{i.game}</strong>
                    <small>{i.tournament}</small>
                  </td>
                  <td>{fullDate(i.date)}</td>
                  <td>{i.players}</td>
                  <td>{i.fee === null ? 'não informado' : i.fee === 0 ? '—' : money(i.fee)}</td>
                  <td>
                    <Situation item={i} />
                  </td>
                  <td>
                    {(i.status === 'due' || i.status === 'open') && (
                      <button type="button" className="btn btn--sm" onClick={() => pay(i, true)}>
                        Pago
                      </button>
                    )}
                    {i.status === 'paid' && i.fee !== 0 && (
                      <button type="button" className="btn btn--sm btn--ghost" aria-label={`Desfazer pagamento de ${fullDate(i.date)}`} onClick={() => pay(i, false)}>
                        Desfazer
                      </button>
                    )}
                    {i.status === 'cancelled' && i.paidAt !== null && i.fee !== 0 && (
                      <button type="button" className="btn btn--sm" onClick={() => pay(i, false)}>
                        Devolvido
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Dialog>
  )
}
