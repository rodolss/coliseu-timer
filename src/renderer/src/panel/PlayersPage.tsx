import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { balances, nameKey, playerStats } from '@shared/roster'
import { HistoryIcon } from '../components/icons'
import { Page } from '../components/Page'
import { ago, PlayerDialog } from './PlayerDialog'

const money = (n: number): string => prizeAmount(n, 'money')
interface Amount {
  total: number
  count: number
}
const NONE: Amount = { total: 0, count: 0 }
/** An amount, or that some registration has no price told. */
const amount = (b: Amount): string => (b.count === 0 ? '—' : b.total === 0 ? 'sem valor informado' : money(b.total))

type Filter = 'all' | 'owes' | 'gets' | 'away'
const COLUMNS = [
  ['name', 'Jogador', undefined],
  ['visits', 'Torneios', 'Em quantos torneios se inscreveu'],
  ['spent', 'Gastou', 'Inscrições que já pagou'],
  ['last', 'Última vez', undefined],
  ['owes', 'Deve', 'Inscrições de torneios encerrados que não pagou'],
  ['gets', 'A receber', 'Pagou um torneio que foi cancelado']
] as const
type Column = (typeof COLUMNS)[number][0]

/** Everyone who ever registered: how much they come and spend, and what is left to settle. The icon opens the whole history. */
export function PlayersPage({ state, now }: { state: AppState; now: number }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<{ by: Column; up: boolean }>({ by: 'visits', up: false })
  const [open, setOpen] = useState<string | null>(null)
  const pending = new Map(balances(state, now).map((b) => [b.playerId, b]))
  const all = playerStats(state, now).map((p) => ({ ...p, owes: pending.get(p.id)?.owes ?? NONE, gets: pending.get(p.id)?.gets ?? NONE }))
  const has: Record<Filter, (p: (typeof all)[number]) => boolean> = { all: () => true, owes: (p) => p.owes.count > 0, gets: (p) => p.gets.count > 0, away: (p) => p.away }
  const filters: [Filter, string][] = [
    ['all', 'Todos'],
    ['owes', 'Devendo'],
    ['gets', 'A receber'],
    ['away', 'Sumidos']
  ]
  const value = (p: (typeof all)[number]): number => (sort.by === 'owes' || sort.by === 'gets' ? p[sort.by].total : sort.by === 'name' ? 0 : (p[sort.by] ?? 0))
  const shown = all
    .filter((p) => has[filter](p) && [p.name, ...p.aliases].some((n) => nameKey(n).includes(nameKey(search))))
    .sort((a, b) => (sort.up ? 1 : -1) * (sort.by === 'name' ? a.name.localeCompare(b.name, 'pt-BR') : value(a) - value(b)) || a.name.localeCompare(b.name, 'pt-BR'))
  const sum = (key: 'owes' | 'gets') => all.reduce((total, p) => total + p[key].total, 0)
  const sortBy = (by: Column) => setSort((s) => (s.by === by ? { by, up: !s.up } : { by, up: by === 'name' }))
  return (
    <Page title="Jogadores" subtitle="Quem já se inscreveu na loja, quanto gastou em torneios e o que falta acertar" className="page--roster page--players">
      {all.length === 0 ? (
        <p className="empty-hint__text">Ninguém ainda. Quem se inscrever em um torneio aparece aqui.</p>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat">
              <span className="stat__label">Jogadores</span>
              <span className="stat__value">{all.length}</span>
            </div>
            <div className="stat">
              <span className="stat__label">Já gastaram em torneios</span>
              <span className="stat__value">{money(all.reduce((total, p) => total + p.spent, 0))}</span>
            </div>
            <div className={`stat${sum('owes') > 0 ? ' stat--due' : ''}`}>
              <span className="stat__label">Devem à loja</span>
              <span className="stat__value">{money(sum('owes'))}</span>
            </div>
            <div className="stat">
              <span className="stat__label">A loja devolve</span>
              <span className="stat__value">{money(sum('gets'))}</span>
            </div>
          </div>
          <div className="scard">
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
            <table className="reports__table players">
              <thead>
                <tr>
                  {COLUMNS.map(([key, label, title]) => (
                    <th key={key} aria-sort={sort.by === key ? (sort.up ? 'ascending' : 'descending') : undefined}>
                      <button type="button" className="sort-btn" title={title} onClick={() => sortBy(key)}>
                        {label}
                      </button>
                    </th>
                  ))}
                  <th aria-label="Histórico" />
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{p.visits}</td>
                    <td>{money(p.spent)}</td>
                    <td>{p.last === null ? '—' : ago(p.last, now)}</td>
                    <td className={p.owes.count ? 'players__owes' : undefined}>{amount(p.owes)}</td>
                    <td className={p.gets.count ? 'players__gets' : undefined}>{amount(p.gets)}</td>
                    <td>
                      <button type="button" className="btn btn--ghost btn--icon" aria-label={`Ver histórico de ${p.name}`} title="Ver histórico" onClick={() => setOpen(p.id)}>
                        <HistoryIcon />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <p className="empty-hint__text">Ninguém aqui.</p>}
          </div>
        </>
      )}
      {open && <PlayerDialog id={open} state={state} now={now} onClose={() => setOpen(null)} />}
    </Page>
  )
}
