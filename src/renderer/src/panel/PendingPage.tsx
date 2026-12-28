import { useState } from 'react'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { balances, nameKey } from '@shared/roster'
import { HistoryIcon } from '../components/icons'
import { Page } from '../components/Page'
import { PlayerDialog } from './PlayerDialog'

const money = (n: number): string => prizeAmount(n, 'money')
/** An amount, or that some registration has no price told. */
const amount = (b: { total: number; count: number }): string => (b.count === 0 ? '—' : b.total === 0 ? 'sem valor informado' : money(b.total))

/** Who owes the store and who gets money back, one line each; the icon opens the whole history, where it is settled. */
export function PendingPage({ state, now }: { state: AppState; now: number }) {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const all = balances(state, now)
  const owed = all.reduce((sum, p) => sum + p.owes.total, 0)
  const back = all.reduce((sum, p) => sum + p.gets.total, 0)
  const shown = all.filter((p) => nameKey(p.name).includes(nameKey(search)))
  return (
    <Page title="Pendências" subtitle={`${all.length} ${all.length === 1 ? 'pessoa' : 'pessoas'} · ${money(owed)} devidos à loja${back > 0 ? ` · ${money(back)} a devolver` : ''}`} className="page--roster">
      {all.length === 0 ? (
        <p className="empty-hint__text">Ninguém devendo. Quem não pagar um torneio encerrado aparece aqui.</p>
      ) : (
        <div className="scard">
          <input className="input" aria-label="Buscar nome" placeholder="Buscar nome..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <table className="reports__table pending">
            <thead>
              <tr>
                <th>Jogador</th>
                <th>Deve</th>
                <th title="Pagou um torneio que foi cancelado">A receber</th>
                <th aria-label="Histórico" />
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.playerId}>
                  <td>{p.name}</td>
                  <td className={p.owes.count ? 'pending__owes' : undefined}>{amount(p.owes)}</td>
                  <td className={p.gets.count ? 'pending__gets' : undefined}>{amount(p.gets)}</td>
                  <td>
                    <button type="button" className="btn btn--ghost btn--icon" aria-label={`Ver histórico de ${p.name}`} title="Ver histórico" onClick={() => setOpen(p.playerId)}>
                      <HistoryIcon />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <PlayerDialog id={open} state={state} now={now} onClose={() => setOpen(null)} />}
    </Page>
  )
}
