import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { playerHistory, type Registration } from '@shared/roster'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { PencilIcon } from '../components/icons'
import { toast } from '../components/toast'
import { PaySwitch } from './PaySwitch'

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

/** Everything the store knows of a player: what they owe and paid, and each registration. */
export function PlayerDialog({ id, state, now, onClose }: { id: string; state: AppState; now: number; onClose: () => void }) {
  const [editing, setEditing] = useState<{ name: string; phone: string; aliases: string } | null>(null)
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('all')
  const h = playerHistory(state, id, now)
  if (!h) return null
  const shown = h.items.filter((i) => view === 'all' || i.status === view)
  const debts = h.items.filter((i) => i.status === 'due')
  const back = h.items.filter((i) => i.status === 'cancelled' && i.paidAt !== null).reduce((sum, i) => sum + (i.fee ?? 0), 0)
  const pay = (item: Registration, paid: boolean) => dispatch({ type: 'roster/pay', id: item.rosterId, playerId: id, paid })
  const facts: [string, string][] = [
    ['Primeira vez', h.first === null ? '—' : fullDate(h.first)],
    ['Última vez', h.last === null ? '—' : `${fullDate(h.last)} (${ago(h.last, now)})`],
    ['Paga no dia', h.payments ? `${h.onTime} de ${h.payments} vezes` : '—'],
    ['Telefone', h.player.phone || '—']
  ]
  if (editing) {
    return (
      <Dialog
        title={h.player.name}
        kicker="Cadastro do jogador"
        onClose={() => setEditing(null)}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setEditing(null)}>
              Voltar
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                dispatch({ type: 'player/update', id, ...editing })
                toast('Cadastro salvo')
                setEditing(null)
              }}
            >
              Salvar
            </button>
          </>
        }
      >
        {(
          [
            ['name', 'Nome'],
            ['phone', 'Telefone'],
            ['aliases', 'Outros nomes ou IDs nos jogos (separados por vírgula)']
          ] as const
        ).map(([field, label]) => (
          <label key={field} className="field">
            {label}
            <input className="input" value={editing[field]} onChange={(e) => setEditing({ ...editing, [field]: e.target.value })} />
          </label>
        ))}
      </Dialog>
    )
  }
  return (
    <Dialog
      title={h.player.name}
      kicker="Histórico do jogador"
      onClose={onClose}
      xl
      actions={
        <>
          <button type="button" className="btn btn--ghost person__edit" onClick={() => setEditing({ name: h.player.name, phone: h.player.phone, aliases: h.player.aliases.join(', ') })}>
            <PencilIcon />
            Editar cadastro
          </button>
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
          <div className="stat">
            <span className="stat__label">Torneios</span>
            <span className="stat__value">{h.visits}</span>
          </div>
          <div className="stat">
            <span className="stat__label">Gastou em torneios</span>
            <span className="stat__value">{money(h.paid)}</span>
          </div>
          <div className={`stat${debts.length ? ' stat--due' : ''}`}>
            <span className="stat__label">Deve</span>
            <span className="stat__value">{money(h.due)}</span>
          </div>
          <div className="stat">
            <span className="stat__label">A receber</span>
            <span className="stat__value">{money(back)}</span>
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
        {h.games.length > 0 && (
          <ul className="person__games" aria-label="Por jogo">
            {h.games.map((g) => (
              <li key={g.game}>
                <strong>{g.game}</strong> {g.count} {g.count === 1 ? 'torneio' : 'torneios'} · {money(g.spent)}
              </li>
            ))}
          </ul>
        )}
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
                <th>Pago em</th>
                <th>Pagamento</th>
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
                  <td>{i.status === 'paid' ? fullDate(i.paidAt!) : '—'}</td>
                  <td>
                    {i.status === 'free' ? (
                      <span className="status-pill status-pill--muted">Gratuito</span>
                    ) : i.status !== 'cancelled' ? (
                      <PaySwitch paid={i.status === 'paid'} label={`Pago: ${i.game}, ${fullDate(i.date)}`} onChange={(paid) => pay(i, paid)} />
                    ) : i.paidAt !== null && i.fee !== 0 ? (
                      // Called off after paying: it is settled once, by giving the money back.
                      <button type="button" className="btn btn--sm" onClick={() => pay(i, false)}>
                        Devolvi o dinheiro
                      </button>
                    ) : (
                      <span className="status-pill status-pill--muted">Cancelado</span>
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
