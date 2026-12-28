import { type ReactNode, useState } from 'react'
import type { AppState } from '@shared/model'
import { localDate } from '@shared/local-time'
import { prizeAmount } from '@shared/prize'
import { balances, nameKey, playerStats } from '@shared/roster'
import { ChevronIcon, HistoryIcon } from '../components/icons'
import { MonthColumns } from '../components/MonthColumns'
import { Page } from '../components/Page'
import { DEFAULT_DAYS, PeriodPicker } from '../components/PeriodPicker'
import { ago, PlayerDialog } from './PlayerDialog'

const money = (n: number): string => prizeAmount(n, 'money')
interface Amount {
  total: number
  count: number
}
const NONE: Amount = { total: 0, count: 0 }
/** An amount, or that some registration has no price told. */
const amount = (b: Amount): string => (b.count === 0 ? '—' : b.total === 0 ? 'sem valor informado' : money(b.total))

type Filter = 'all' | 'gets' | 'away'
const COLUMNS = [
  ['name', 'Jogador', undefined],
  ['visits', 'Torneios', 'Em quantos torneios se inscreveu'],
  ['spent', 'Gastou', 'Inscrições que já pagou'],
  ['last', 'Última vez', undefined],
  ['owes', 'Deve', 'Inscrições de torneios encerrados que não pagou'],
  ['gets', 'A receber', 'Pagou um torneio que foi cancelado']
] as const
type Column = (typeof COLUMNS)[number][0]

type Row = ReturnType<typeof playerStats>[number] & { owes: Amount; gets: Amount }
const OWING: readonly Column[] = ['name', 'owes', 'visits', 'last']
const TOP = 10

/** Who owes, first; everyone who ever registered behind "Ver mais"; and beside them, who comes and spends the most. */
export function PlayersPage({ state, now }: { state: AppState; now: number }) {
  const [days, setDays] = useState(DEFAULT_DAYS)
  const [more, setMore] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const pending = new Map(balances(state, now).map((b) => [b.playerId, b]))
  const rowsOf = (period: number): Row[] => playerStats(state, now, period).map((p) => ({ ...p, owes: pending.get(p.id)?.owes ?? NONE, gets: pending.get(p.id)?.gets ?? NONE }))
  // Debts, and who stopped coming, do not depend on the period.
  const ever = rowsOf(Infinity)
  const all = rowsOf(days)
  const owing = ever.filter((p) => p.owes.count > 0)
  const sum = (key: 'owes' | 'gets') => all.reduce((total, p) => total + p[key].total, 0)
  return (
    <Page title="Jogadores" subtitle="Quem está devendo, quem mais participa e quanto cada um gastou em torneios" className="page--roster page--players">
      {all.length === 0 ? (
        <p className="empty-hint__text">Ninguém ainda. Quem se inscrever em um torneio aparece aqui.</p>
      ) : (
        <>
          <PeriodPicker days={days} onChange={setDays} always />
          <div className="stat-grid">
            <Stat label="Jogadores que vieram" value={all.filter((p) => p.visits > 0).length} />
            <Stat label="Gastaram em torneios" value={money(all.reduce((total, p) => total + p.spent, 0))} />
            <Stat label="Devem à loja" value={money(sum('owes'))} due={sum('owes') > 0} />
            <Stat label="A loja devolve" value={money(sum('gets'))} />
          </div>
          <div className="players-layout">
            <div>
              <section className="panel-box" aria-label="Devendo">
                <h2 className="panel-box__title">Devendo ({owing.length})</h2>
                {owing.length === 0 ? <p className="empty-hint__text">Ninguém devendo.</p> : <PlayersTable rows={owing} columns={OWING} first="owes" now={now} onOpen={setOpen} />}
              </section>
              <button type="button" className="btn players__more" aria-expanded={more} onClick={() => setMore(!more)}>
                <ChevronIcon turn={more ? 'up' : 'down'} />
                {more ? 'Ver menos' : `Ver mais: todos os jogadores (${all.length})`}
              </button>
              {more && <Everyone all={all} now={now} onOpen={setOpen} />}
            </div>
            <aside aria-label="Destaques">
              <Rank title="Quem mais gastou" rows={all} value={(p) => p.spent} label={money} />
              <Rank title="Quem mais participa" rows={all} value={(p) => p.visits} label={(n) => `${n} ${n === 1 ? 'torneio' : 'torneios'}`} />
              <Attendance all={ever} now={now} />
            </aside>
          </div>
        </>
      )}
      {open && <PlayerDialog id={open} state={state} now={now} onClose={() => setOpen(null)} />}
    </Page>
  )
}

function Stat({ label, value, due = false }: { label: string; value: ReactNode; due?: boolean }) {
  return (
    <div className={`stat${due ? ' stat--due' : ''}`}>
      <span className="stat__label">{label}</span>
      <span className="stat__value">{value}</span>
    </div>
  )
}

/** Every player, to search and filter. */
function Everyone({ all, now, onOpen }: { all: Row[]; now: number; onOpen: (id: string) => void }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const has: Record<Filter, (p: Row) => boolean> = { all: () => true, gets: (p) => p.gets.count > 0, away: (p) => p.away }
  const filters: [Filter, string][] = [
    ['all', 'Todos'],
    ['gets', 'A receber'],
    ['away', 'Sumidos']
  ]
  const shown = all.filter((p) => has[filter](p) && [p.name, ...p.aliases].some((n) => nameKey(n).includes(nameKey(search))))
  return (
    <section className="panel-box" aria-label="Todos os jogadores">
      <h2 className="panel-box__title">Todos os jogadores</h2>
      <div className="players__tools">
        <input className="input" aria-label="Buscar nome" placeholder="Buscar nome..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="segmented" role="radiogroup" aria-label="Mostrar">
          {filters.map(([key, label]) => (
            <button key={key} type="button" role="radio" aria-checked={filter === key} title={key === 'away' ? 'Não vêm há mais de 30 dias' : undefined} onClick={() => setFilter(key)}>
              {label}
              {key !== 'all' && ` (${all.filter(has[key]).length})`}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? <p className="empty-hint__text">Ninguém aqui.</p> : <PlayersTable rows={shown} columns={COLUMNS.map(([key]) => key)} first="visits" now={now} onOpen={onOpen} />}
    </section>
  )
}

function PlayersTable({ rows, columns, first, now, onOpen }: { rows: Row[]; columns: readonly Column[]; first: Column; now: number; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<{ by: Column; up: boolean }>({ by: first, up: false })
  const value = (p: Row): number => (sort.by === 'owes' || sort.by === 'gets' ? p[sort.by].total : sort.by === 'name' ? 0 : (p[sort.by] ?? 0))
  const sorted = [...rows].sort((a, b) => (sort.up ? 1 : -1) * (sort.by === 'name' ? a.name.localeCompare(b.name, 'pt-BR') : value(a) - value(b)) || a.name.localeCompare(b.name, 'pt-BR'))
  const sortBy = (by: Column) => setSort((s) => (s.by === by ? { by, up: !s.up } : { by, up: by === 'name' }))
  const cell: Record<Column, (p: Row) => ReactNode> = {
    name: (p) => p.name,
    visits: (p) => p.visits,
    spent: (p) => money(p.spent),
    last: (p) => (p.last === null ? '—' : ago(p.last, now)),
    owes: (p) => <span className={p.owes.count ? 'players__owes' : undefined}>{amount(p.owes)}</span>,
    gets: (p) => <span className={p.gets.count ? 'players__gets' : undefined}>{amount(p.gets)}</span>
  }
  return (
    <table className="reports__table players">
      <thead>
        <tr>
          {columns.map((key) => {
            const [, label, title] = COLUMNS.find(([k]) => k === key)!
            return (
              <th key={key} aria-sort={sort.by === key ? (sort.up ? 'ascending' : 'descending') : undefined}>
                <button type="button" className="sort-btn" title={title} onClick={() => sortBy(key)}>
                  {label}
                </button>
              </th>
            )
          })}
          <th aria-label="Histórico" />
        </tr>
      </thead>
      <tbody>
        {sorted.map((p) => (
          <tr key={p.id}>
            {columns.map((key) => (
              <td key={key}>{cell[key](p)}</td>
            ))}
            <td>
              <button type="button" className="btn btn--ghost btn--icon" aria-label={`Ver histórico de ${p.name}`} title="Ver histórico" onClick={() => onOpen(p.id)}>
                <HistoryIcon />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The ten with the most of something. */
function Rank({ title, rows, value, label }: { title: string; rows: Row[]; value: (p: Row) => number; label: (n: number) => string }) {
  const best = rows
    .filter((p) => value(p) > 0)
    .sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, TOP)
  return (
    <section className="panel-box" aria-label={title}>
      <h2 className="panel-box__title">{title}</h2>
      {best.length === 0 ? (
        <p className="empty-hint__text">Ninguém neste período.</p>
      ) : (
        <ol className="bars">
          {best.map((p, i) => (
            <li key={p.id} className="bars__row">
              <span className="bars__label">
                <span className="rank__place">{i + 1}º</span>
                {p.name}
              </span>
              <span className="bars__value">{label(value(p))}</span>
              <span className="bars__track">
                <span className="bars__fill" style={{ width: `${(value(p) / value(best[0]!)) * 100}%` }} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Who still comes, who stopped, and how many came for the first time in each of the last six months. */
function Attendance({ all, now }: { all: Row[]; now: number }) {
  const came = all.filter((p) => p.last !== null)
  const away = came.filter((p) => p.away).length
  const today = new Date(now)
  const months = [5, 4, 3, 2, 1, 0].map((back) => {
    const month = localDate(new Date(today.getFullYear(), today.getMonth() - back, 1, 12).getTime()).slice(0, 7)
    return { month, value: came.filter((p) => localDate(p.first!).startsWith(month)).length }
  })
  return (
    <>
      <section className="panel-box" aria-label="Quem continua vindo">
        <h2 className="panel-box__title">Quem continua vindo</h2>
        <div className="split-bar" aria-hidden="true">
          {came.length > away && <i style={{ flex: came.length - away }} />}
          {away > 0 && <i style={{ flex: away, background: 'var(--phase-warn)' }} />}
        </div>
        <div className="split-key">
          <span>
            <b>{came.length - away}</b> vieram nos últimos 30 dias
          </span>
          <span>
            <b>{away}</b> {away === 1 ? 'sumido' : 'sumidos'}
          </span>
        </div>
      </section>
      <section className="panel-box" aria-label="Jogadores novos por mês">
        <h2 className="panel-box__title">Jogadores novos por mês</h2>
        <MonthColumns months={months} one="jogador novo" many="jogadores novos" wide />
      </section>
    </>
  )
}
