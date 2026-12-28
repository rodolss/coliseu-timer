import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { monthReport } from '@shared/roster'
import { localDate } from '@shared/schedule'
import { Page } from '../components/Page'
import { ChevronIcon } from '../components/icons'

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

/** How each game is doing month by month. */
export function ReportsPage({ state, now }: { state: AppState; now: number }) {
  return (
    <Page title="Relatórios" subtitle="Inscritos e entrada de inscrições pagas" className="page--roster">
      <Games state={state} now={now} />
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
