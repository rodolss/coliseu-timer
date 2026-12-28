import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { monthReport, nameKey, playerStats } from '@shared/roster'
import { localDate } from '@shared/schedule'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { Page } from '../components/Page'
import { ChevronIcon, PencilIcon } from '../components/icons'
import { PlayerDialog } from './PlayerDialog'
import { shortDate } from './RosterParts'

const money = (n: number): string => prizeAmount(n, 'money')

/** YYYY-MM moved by whole months. */
function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  return localDate(new Date(y!, m! - 1 + by, 1, 12).getTime()).slice(0, 7)
}
const monthName = (month: string): string => {
  const [y, m] = month.split('-').map(Number)
  return new Date(y!, m! - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

/** How each game is doing month by month, and who comes. */
export function ReportsPage({ state, now }: { state: AppState; now: number }) {
  const [tab, setTab] = useState<'games' | 'players'>('games')
  return (
    <Page title="Relatórios" subtitle="Inscritos e entrada de inscrições pagas" className="page--roster">
      <div className="segmented roster__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'games'} aria-checked={tab === 'games'} onClick={() => setTab('games')}>
          Jogos
        </button>
        <button type="button" role="tab" aria-selected={tab === 'players'} aria-checked={tab === 'players'} onClick={() => setTab('players')}>
          Jogadores
        </button>
      </div>
      {tab === 'games' ? <Games state={state} now={now} /> : <Players state={state} now={now} />}
    </Page>
  )
}

function Games({ state, now }: { state: AppState; now: number }) {
  const [month, setMonth] = useState(localDate(now).slice(0, 7))
  const { games, total } = monthReport(state, month)
  const before = monthReport(state, shiftMonth(month, -1)).total
  const change = before.income > 0 ? Math.round(((total.income - before.income) / before.income) * 100) : null
  const top = Math.max(1, ...games.map((g) => g.income))
  return (
    <div className="scard">
      <div className="reports__month">
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Mês anterior" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
          <ChevronIcon turn="left" />
        </button>
        <strong>{monthName(month)}</strong>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Próximo mês" disabled={month >= localDate(now).slice(0, 7)} onClick={() => setMonth((m) => shiftMonth(m, 1))}>
          <ChevronIcon turn="right" />
        </button>
      </div>
      {games.length === 0 ? (
        <p className="empty-hint__text">Nenhuma inscrição neste mês.</p>
      ) : (
        <table className="reports__table">
          <thead>
            <tr>
              <th>Jogo</th>
              <th>Inscritos</th>
              <th>Média por torneio</th>
              <th>Entrada</th>
            </tr>
          </thead>
          <tbody>
            {[...games, total].map((g) => (
              <tr key={g.game} className={g === total ? 'reports__total' : undefined}>
                <td>
                  {g.game}
                  {g !== total && <span className="reports__bar" style={{ width: `${(g.income / top) * 100}%` }} />}
                </td>
                <td>{g.players}</td>
                <td>{g.average}</td>
                <td>{money(g.income)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {change !== null && (
        <p className="field-hint">
          Entrada em relação ao mês anterior: {change > 0 ? '+' : ''}
          {change}%
        </p>
      )}
    </div>
  )
}

function Players({ state, now }: { state: AppState; now: number }) {
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState<'visits' | 'spent' | 'away'>('visits')
  const [editing, setEditing] = useState<{ id: string; name: string; phone: string; aliases: string } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const stats = playerStats(state, now)
  const shown = stats
    .filter((p) => nameKey(p.name).includes(nameKey(search)) && (order !== 'away' || p.away))
    .sort((a, b) => (order === 'spent' ? b.spent - a.spent : 0))
  const orders = [
    ['visits', 'Quem mais vem'],
    ['spent', 'Quem mais gasta'],
    ['away', `Sumidos (+30 dias): ${stats.filter((p) => p.away).length}`]
  ] as const
  return (
    <div className="scard">
      <div className="reports__filters">
        <input className="input form-row__grow" aria-label="Buscar jogador" placeholder="Buscar jogador..." value={search} onChange={(e) => setSearch(e.target.value)} />
        {orders.map(([id, label]) => (
          <button key={id} type="button" className={`quick-chip${order === id ? ' is-active' : ''}`} aria-pressed={order === id} onClick={() => setOrder(id)}>
            {label}
          </button>
        ))}
      </div>
      <table className="reports__table">
        <thead>
          <tr>
            <th>Jogador</th>
            <th>Torneios</th>
            <th>Gastou</th>
            <th>Última vez</th>
            <th aria-label="Editar" />
          </tr>
        </thead>
        <tbody>
          {shown.map((p) => (
            <tr key={p.id}>
              <td>
                <button type="button" className="pending__name" aria-label={`Ver histórico de ${p.name}`} onClick={() => setOpen(p.id)}>
                  {p.name}
                </button>
                {p.phone && <small> · {p.phone}</small>}
              </td>
              <td>{p.visits}</td>
              <td>{money(p.spent)}</td>
              <td>{p.last === null ? '—' : shortDate(p.last)}</td>
              <td>
                <button type="button" className="btn btn--ghost btn--icon" aria-label={`Editar ${p.name}`} onClick={() => setEditing({ id: p.id, name: p.name, phone: p.phone, aliases: p.aliases.join(', ') })}>
                  <PencilIcon />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {open && <PlayerDialog id={open} state={state} now={now} onClose={() => setOpen(null)} />}
      {editing && (
        <Dialog
          title={editing.name || 'Jogador'}
          kicker="Cadastro"
          onClose={() => setEditing(null)}
          actions={
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                dispatch({ type: 'player/update', ...editing })
                setEditing(null)
              }}
            >
              Salvar
            </button>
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
      )}
    </div>
  )
}
