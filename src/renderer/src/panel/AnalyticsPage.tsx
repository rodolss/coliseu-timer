import { useState } from 'react'
import { analyseGames, FEW_PLAYERS, type GameAnalysis, type GameStatus, type Group, highlights, IDLE_DAYS, TREND_PERCENT } from '@shared/analytics'
import { logoFile } from '@shared/game-logos'
import { formatDuration } from '@shared/history'
import type { AppState } from '@shared/model'
import { prizeAmount } from '@shared/prize'
import { Dialog } from '../components/Dialog'
import { ChartIcon } from '../components/icons'
import { Page } from '../components/Page'
import { MonthReport } from './MonthReport'
import { ago } from './PlayerDialog'
import { TournamentHistory } from './TournamentHistory'

const money = (n: number): string => prizeAmount(n, 'money')
const decimal = (n: number): string => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
const shortDay = (ms: number): string => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const monthName = (month: string): string => {
  const [y, m] = month.split('-').map(Number)
  return new Date(y!, m! - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
}

const TABS = [
  ['games', 'Por jogo'],
  ['months', 'Mês a mês'],
  ['list', 'Torneios encerrados']
] as const
const PERIODS = [
  [30, '30 dias'],
  [90, '3 meses'],
  [180, '6 meses'],
  [365, '1 ano']
] as const

const STATUS: Record<GameStatus, { text: string; tone: string }> = {
  growing: { text: 'Crescendo', tone: 'ok' },
  steady: { text: 'Estável', tone: 'info' },
  unknown: { text: 'Poucos dados', tone: 'muted' },
  few: { text: 'Pouca gente', tone: 'warn' },
  falling: { text: 'Caindo', tone: 'danger' },
  idle: { text: 'Parado', tone: 'danger' },
  never: { text: 'Nunca teve', tone: 'muted' }
}

const signed = (n: number): string => `${n > 0 ? '+' : ''}${n}%`

/** The numbers behind the status, in a sentence. */
function reason(g: GameAnalysis, now: number): string {
  switch (g.status) {
    case 'never':
      return 'Está nos modelos, mas nenhum torneio foi feito'
    case 'idle':
      return `Sem torneio nem inscrição ${ago(g.lastAt!, now)}`
    case 'falling':
    case 'growing':
    case 'steady':
      return `Público médio ${signed(g.change!)} em relação ao período anterior`
    case 'few':
      return `Média de ${decimal(g.average!)} por torneio, abaixo de ${FEW_PLAYERS}`
    case 'unknown':
      return g.players === null ? 'Os torneios não informaram os jogadores' : 'Faltam torneios para comparar com o período anterior'
  }
}

/** Análises: which games to invest in and which need attention, the money month by month, and the list of ended tournaments. */
export function AnalyticsPage({ state, now }: { state: AppState; now: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('games')
  return (
    <Page title="Análises" subtitle="Quais jogos trazem público, quais pedem atenção e onde vale investir" className="page--analytics">
      <div className="segmented analytics__tabs" role="tablist" aria-label="Análises">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'games' && <Games state={state} now={now} />}
      {tab === 'months' && <MonthReport state={state} now={now} />}
      {tab === 'list' && <TournamentHistory state={state} now={now} />}
    </Page>
  )
}

function Highlight({ label, game, detail, empty }: { label: string; game: GameAnalysis | null; detail: string; empty: string }) {
  return (
    <div className="stat" role="group" aria-label={label}>
      <span className="stat__label">{label}</span>
      <strong className="stat__value stat__value--text" title={game?.game}>
        {game?.game ?? '—'}
      </strong>
      <small className="analytics__why">{game ? detail : empty}</small>
    </div>
  )
}

function Games({ state, now }: { state: AppState; now: number }) {
  const [days, setDays] = useState<number>(90)
  const [open, setOpen] = useState<string | null>(null)
  const games = analyseGames(state, now, days)
  const { invest, biggest, smallest, idle } = highlights(games)
  const top = Math.max(1, ...games.map((g) => g.players ?? 0))
  const people = (g: GameAnalysis | null) => (g ? `${count(g.players!, 'inscrição', 'inscrições')} em ${count(g.tournaments, 'torneio', 'torneios')}` : '')
  const opened = games.find((g) => g.game === open)
  if (games.every((g) => g.lastAt === null))
    return (
      <div className="empty-state">
        <h3>Ainda não há torneios para analisar</h3>
        <p>Com inscrições ou torneios encerrados, cada jogo aparece aqui com o público, a tendência e há quanto tempo não acontece.</p>
      </div>
    )
  return (
    <>
      <div className="segmented analytics__period" role="radiogroup" aria-label="Período">
        {PERIODS.map(([value, label]) => (
          <button key={value} type="button" role="radio" aria-checked={days === value} onClick={() => setDays(value)}>
            {label}
          </button>
        ))}
      </div>
      <div className="stat-grid">
        <Highlight label="Onde investir" game={invest} detail={invest ? reason(invest, now) : ''} empty="Nenhum jogo crescendo ou estável ainda" />
        <Highlight label="Maior público" game={biggest} detail={people(biggest)} empty="Sem inscrições no período" />
        <Highlight label="Menor público" game={smallest} detail={people(smallest)} empty="Falta outro jogo para comparar" />
        <Highlight label="Há mais tempo parado" game={idle} detail={idle ? `Último torneio ${ago(idle.lastAt!, now)}` : ''} empty={`Nenhum parado há mais de ${IDLE_DAYS} dias`} />
      </div>
      <div className="scard">
        <table className="reports__table analytics">
          <thead>
            <tr>
              <th>Jogo</th>
              <th>Situação</th>
              <th title="Inscrições no período">Público</th>
              <th title="Jogadores por torneio, em média">Média</th>
              <th title="Inscrições em cada um dos últimos 6 meses">6 meses</th>
              <th title="Inscrições pagas no período">Entrada</th>
              <th>Último torneio</th>
              <th aria-label="Detalhes" />
            </tr>
          </thead>
          <tbody>
            {games.map((g) => (
              <tr key={g.game}>
                <td>
                  <span className="analytics__game">
                    {g.logo && <img src={logoFile(g.logo)} alt="" />}
                    {g.game}
                  </span>
                </td>
                <td>
                  <span className={`status-pill status-pill--${STATUS[g.status].tone}`}>{STATUS[g.status].text}</span>
                  <small>{reason(g, now)}</small>
                </td>
                <td>
                  {g.players ?? '—'}
                  <small>{count(g.tournaments, 'torneio', 'torneios')}</small>
                  <span className="analytics__bar" style={{ width: `${((g.players ?? 0) / top) * 100}%` }} />
                </td>
                <td>{g.average === null ? '—' : decimal(g.average)}</td>
                <td>
                  <Months game={g} />
                </td>
                <td>{money(g.income)}</td>
                <td>
                  {g.lastAt === null ? '—' : ago(g.lastAt, now)}
                  <small>{g.nextAt === null ? 'Nenhum marcado' : `Próximo: ${shortDay(g.nextAt)}`}</small>
                </td>
                <td>
                  <button type="button" className="btn btn--ghost btn--icon" aria-label={`Ver detalhes de ${g.game}`} title="Formatos e dias da semana" onClick={() => setOpen(g.game)}>
                    <ChartIcon />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="field-hint">
          Crescendo ou caindo: a média de jogadores mudou {TREND_PERCENT}% ou mais em relação ao período anterior. Pouca gente: média abaixo de {FEW_PLAYERS}. Parado: mais de {IDLE_DAYS} dias sem torneio nem inscrição.
        </p>
      </div>
      {opened && <GameDialog game={opened} onClose={() => setOpen(null)} />}
    </>
  )
}

/** Six columns, a month each, against the game's own best month. */
function Months({ game }: { game: GameAnalysis }) {
  const top = Math.max(1, ...game.months.map((m) => m.players))
  return (
    <span className="analytics__months" role="img" aria-label={game.months.map((m) => `${monthName(m.month)}: ${m.players}`).join(', ')}>
      {game.months.map((m) => (
        <span key={m.month} title={`${monthName(m.month)}: ${count(m.players, 'inscrição', 'inscrições')}`}>
          <i style={{ height: `${(m.players / top) * 100}%` }} />
        </span>
      ))}
    </span>
  )
}

function Bars({ title, groups }: { title: string; groups: Group[] }) {
  const top = Math.max(1, ...groups.map((g) => g.average ?? 0))
  return (
    <section className="panel-box" aria-label={title}>
      <h2 className="panel-box__title">{title}</h2>
      <ul className="bars">
        {groups.map((g) => (
          <li key={g.name} className="bars__row">
            <span className="bars__label">{g.name}</span>
            <span className="bars__track">
              <span className="bars__fill" style={{ width: `${((g.average ?? 0) / top) * 100}%` }} />
            </span>
            <span className="bars__value">
              {g.average === null ? 'público não informado' : `média ${decimal(g.average)}`} · {count(g.tournaments, 'torneio', 'torneios')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** What works for a game: the formats and the days of the week that bring more people. */
function GameDialog({ game, onClose }: { game: GameAnalysis; onClose: () => void }) {
  return (
    <Dialog title={game.game} kicker="Análise do jogo" onClose={onClose} wide actions={<button type="button" className="btn" onClick={onClose}>Fechar</button>}>
      <div className="stat-grid">
        <div className="stat">
          <span className="stat__label">Pessoas diferentes</span>
          <span className="stat__value">{game.people}</span>
        </div>
        <div className="stat">
          <span className="stat__label">Média por torneio</span>
          <span className="stat__value">{game.average === null ? '—' : decimal(game.average)}</span>
        </div>
        <div className="stat">
          <span className="stat__label">Duração média</span>
          <span className="stat__value">{game.averageMs === null ? '—' : formatDuration(game.averageMs)}</span>
        </div>
      </div>
      {game.tournaments === 0 ? (
        <p className="empty-hint__text">Nenhum torneio neste período. Escolha um período maior para ver os formatos e os dias.</p>
      ) : (
        <div className="analytics__split">
          <Bars title="Formatos que trazem mais gente" groups={game.formats} />
          <Bars title="Melhores dias da semana" groups={game.weekdays} />
        </div>
      )}
    </Dialog>
  )
}
