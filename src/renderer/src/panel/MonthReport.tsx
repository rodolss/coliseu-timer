import { useState } from 'react'
import { firstYear, type Report, type ReportRow, yearReport } from '@shared/analytics'
import { logoFile } from '@shared/game-logos'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { localDate } from '@shared/schedule'
import { ChevronIcon } from '../components/icons'

const money = (n: number): string => prizeAmount(n, 'money')
const decimal = (n: number): string => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
const monthName = (month: string): string => {
  const [y, m] = month.split('-').map(Number)
  const name = new Date(y!, m! - 1, 1).toLocaleDateString('pt-BR', { month: 'long' })
  return name[0]!.toUpperCase() + name.slice(1)
}
/** Games a month's square lists before saying how many more there are. */
const IN_SQUARE = 4

/** The year in twelve squares, with the games of each month, and its summary below. A month picked is summed up instead. */
export function MonthReport({ state, now }: { state: AppState; now: number }) {
  const today = localDate(now).slice(0, 7)
  const thisYear = new Date(now).getFullYear()
  const [year, setYear] = useState(thisYear)
  const [picked, setPicked] = useState<string | null>(null)
  const report = yearReport(state, year, now)
  const month = report.months.find((m) => m.month === picked)
  const best = report.months.reduce((a, b) => ((b.total.players ?? 0) > (a.total.players ?? 0) ? b : a))
  const go = (to: number) => {
    setYear(to)
    setPicked(null)
  }
  return (
    <>
      <div className="reports__month">
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Ano anterior" disabled={year <= firstYear(state, now)} onClick={() => go(year - 1)}>
          <ChevronIcon turn="left" />
        </button>
        <strong>{year}</strong>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Próximo ano" disabled={year >= thisYear} onClick={() => go(year + 1)}>
          <ChevronIcon turn="right" />
        </button>
      </div>
      <div className="year" role="group" aria-label={`Meses de ${year}`}>
        {report.months.map((m) => (
          <button
            key={m.month}
            type="button"
            className={`year__month${m.month === today ? ' year__month--now' : ''}`}
            aria-label={monthName(m.month)}
            aria-pressed={picked === m.month}
            disabled={m.total.tournaments === 0}
            title={m.total.tournaments ? 'Ver o resumo deste mês' : undefined}
            onClick={() => setPicked(picked === m.month ? null : m.month)}
          >
            <span className="year__head">
              <strong>{monthName(m.month)}</strong>
              {m.total.tournaments > 0 && <small>{count(m.total.tournaments, 'torneio', 'torneios')}</small>}
            </span>
            {m.games.slice(0, IN_SQUARE).map((g) => (
              <span key={g.game} className="year__game">
                {g.logo ? <img src={logoFile(g.logo)} alt="" /> : <i />}
                <span>{g.game}</span>
                <b title="Inscrições">{g.players ?? '—'}</b>
              </span>
            ))}
            {m.games.length > IN_SQUARE && <small>+{count(m.games.length - IN_SQUARE, 'jogo', 'jogos')}</small>}
            {m.total.tournaments === 0 && <small>{m.month > today ? 'Ainda não chegou' : 'Sem torneios'}</small>}
          </button>
        ))}
      </div>
      {month ? (
        <Summary title={`Resumo de ${monthName(month.month).toLowerCase()} de ${year}`} report={month} onYear={() => setPicked(null)} />
      ) : (
        <Summary title={`Resumo de ${year}`} report={report.year} best={best.total.players ? monthName(best.month) : '—'} />
      )}
    </>
  )
}

function Summary({ title, report: { games, total }, best, onYear }: { title: string; report: Report; best?: string; onYear?: () => void }) {
  const top = Math.max(1, ...games.map((g) => g.players ?? 0))
  const row = (g: ReportRow, last = false) => (
    <tr key={g.game} className={last ? 'reports__total' : undefined}>
      <td>
        <span className="analytics__game">
          {g.logo && <img src={logoFile(g.logo)} alt="" />}
          {g.game}
        </span>
      </td>
      <td>{g.tournaments}</td>
      <td>
        {g.players ?? '—'}
        {!last && <span className="analytics__bar" style={{ width: `${((g.players ?? 0) / top) * 100}%` }} />}
      </td>
      <td>{g.average === null ? '—' : decimal(g.average)}</td>
      {best !== undefined && <td>{g.months} de 12</td>}
      <td>{money(g.income)}</td>
    </tr>
  )
  return (
    <section className="panel-box" aria-label={title}>
      <div className="panel-box__head">
        <h2 className="panel-box__title">{title}</h2>
        {onYear && (
          <button type="button" className="btn btn--sm" onClick={onYear}>
            Ver o ano todo
          </button>
        )}
      </div>
      {games.length === 0 ? (
        <p className="empty-hint__text">Nenhum torneio neste ano.</p>
      ) : (
        <>
          <div className="stat-grid year__stats">
            <div className="stat">
              <span className="stat__label">Torneios</span>
              <span className="stat__value">{total.tournaments}</span>
            </div>
            <div className="stat">
              <span className="stat__label">Inscrições</span>
              <span className="stat__value">{total.players ?? '—'}</span>
            </div>
            <div className="stat">
              <span className="stat__label">Entrada</span>
              <span className="stat__value">{money(total.income)}</span>
            </div>
            {best !== undefined && (
              <div className="stat">
                <span className="stat__label">Mês com mais público</span>
                <span className="stat__value stat__value--text">{best}</span>
              </div>
            )}
          </div>
          <table className="reports__table">
            <thead>
              <tr>
                <th>Jogo</th>
                <th>Torneios</th>
                <th>Inscrições</th>
                <th>Média por torneio</th>
                {best !== undefined && <th>Meses com torneio</th>}
                <th>Entrada</th>
              </tr>
            </thead>
            <tbody>
              {games.map((g) => row(g))}
              {row(total, true)}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}
