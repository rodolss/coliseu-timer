import type { AppState, Roster } from '@shared/model'
import { useEffect, useState, type DragEvent } from 'react'
import { isFighting } from '@shared/draw'
import { formatClock, formatTime, isLastRoundOver, playersLabel, roundLabel, statusLabel, visualState } from '@shared/format'
import { formatDuration, type Forecast } from '@shared/history'
import type { Championship } from '@shared/model'
import { prizeAmount, prizeSplit } from '@shared/prize'
import { registrationStage } from '@shared/roster'
import type { ShareMode } from '@shared/share'
import { tableRange, tablesLabel, TABLES_ON_TV_MS } from '@shared/tables'
import { isWaitingResults } from '@shared/timer'
import { dispatch } from '../api'
import { ConfirmDialog } from '../components/Dialog'
import { FlagIcon, LinkIcon, MoreIcon, PencilIcon, ResetIcon, TrashIcon, TrophyIcon, TvIcon } from '../components/icons'
import { Menu, MenuDivider, MenuItem, MenuLabel } from '../components/Menu'
import { TimerFace } from '../components/TimerFace'
import { toast } from '../components/toast'
import type { AlarmProgress } from '../audio/AlarmPlayer'
import { colorVars } from '../colors'
import { imageSrc } from '../media'
import { gameName } from './labels'
import { DrawDialog } from './DrawDialog'
import { PrizeDialog } from './PrizeDialog'
import { RosterDialog } from './RosterDialog'
import { ChampionshipShareDialog } from './ShareDialog'
import { ShareList } from './ShareList'
import { TournamentSetupDialog } from './TournamentSetupDialog'
import { TimerControls } from './TimerControls'
import { DRAG_TYPE } from './TvCard'

/** A TV as the "Na TV" menu shows it: whether this championship is on it, and whether it has room. */
export interface TvChoice {
  id: string
  name: string
  on: boolean
  full: boolean
}

interface Props {
  championship: Championship
  now: number
  tvNames: string[]
  /** Every TV, to put the championship on one or take it off right from the card. */
  tvs?: TvChoice[]
  onEdit: () => void
  /** The alarm sounding for this championship now, if any (which play of how many). */
  alarm?: AlarmProgress | null
  /** When the tournament should end, if it is still on. */
  forecast?: Forecast | null
  /** A calendar tournament in check-in: it may not start before this time. */
  startLockedUntil?: number | null
  /** When it came from the calendar: which day (e.g. "domingo, 29/11 às 16:55"). */
  calendarDay?: string | null
  /** The link used when this championship has none of its own (the event's, else the store's). */
  checkinFallback?: string | null
  /** The whole state, for the registration list (no list button without it). */
  state?: AppState
}

type Tone = 'neutral' | 'live' | 'paused' | 'warn' | 'danger' | 'info' | 'muted'

/** The status in the card's corner: what the timer is doing, in words and colour. */
function status(c: Championship, now: number, lockedUntil: number | null): { text: string; tone: Tone } {
  if (c.ended) return { text: 'Encerrado', tone: 'muted' }
  if (lockedUntil !== null) return { text: 'Check-in aberto', tone: 'info' }
  const text = statusLabel(c.timer, now)
  const state = visualState(c.timer, now)
  if (state === 'finished' || isWaitingResults(c.timer, now)) return { text, tone: 'danger' }
  if (state === 'overtime') return { text, tone: 'warn' }
  if (state === 'running') return { text, tone: 'live' }
  if (state === 'paused') return { text, tone: 'paused' }
  return { text, tone: 'neutral' }
}

type Confirm = 'remove' | 'cancel' | 'reset' | 'end' | 'prize' | null

/** "Inscritos (8 · 5 pagos)". */
function rosterLabel(roster: Roster | undefined): string {
  if (!roster?.entries.length) return 'Inscritos'
  const paid = roster.entries.filter((e) => e.paidAt !== null).length
  return `Inscritos (${roster.entries.length} · ${paid} ${paid === 1 ? 'pago' : 'pagos'})`
}

/**
 * One championship, as the organizer runs it: who it is and how it is going on top, the clock and
 * the round's buttons in the middle, and where it shows (TVs, shared content) at the bottom. What
 * is rarely needed (edit, reset, end early, remove) waits in the "⋯" menu.
 * While the registrations are open there is nothing to run yet: only the game and the format show,
 * and a click opens the steps to the start, which hold everything else.
 */
export function ChampionshipCard({
  state,
  championship: c,
  now,
  tvNames,
  tvs,
  onEdit,
  alarm = null,
  forecast = null,
  startLockedUntil = null,
  calendarDay = null,
  checkinFallback = null
}: Props) {
  const [checkinUrl, setCheckinUrl] = useState(c.checkinUrl ?? '')
  useEffect(() => setCheckinUrl(c.checkinUrl ?? ''), [c.checkinUrl])
  const saveCheckinUrl = () => {
    if (checkinUrl.trim() !== (c.checkinUrl ?? '')) {
      dispatch({ type: 'championship/setCheckinUrl', id: c.id, url: checkinUrl })
      toast('Link do check-in salvo')
    }
  }
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(c.name)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [listing, setListing] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [picking, setPicking] = useState<ShareMode | null>(null)
  const running = c.timer.status === 'running'
  const pill = status(c, now, startLockedUntil)
  const tables = tableRange(c.players, c.firstTable)
  const registering = registrationStage(c) === 'open'
  /** Not started yet: it can be called off. */
  const waiting = registrationStage(c) !== null
  const roster = state?.rosters.find((r) => r.id === c.id)
  const payers = roster && roster.fee !== 0 ? roster.entries.filter((e) => e.paidAt !== null).map((e) => state!.players.find((p) => p.id === e.playerId)?.name ?? '').sort((a, b) => a.localeCompare(b, 'pt-BR')) : []

  const save = () => {
    const name = draft.trim()
    if (name && name !== c.name) dispatch({ type: 'championship/update', id: c.id, patch: { name } })
    setEditing(false)
  }
  // A running round is reset only on purpose; a paused or ready one right away.
  const reset = () => (running ? setConfirm('reset') : dispatch({ type: 'timer/reset', id: c.id }))
  const toggleTv = (tv: TvChoice) => {
    if (tv.on) dispatch({ type: 'tv/removeChampionship', tvId: tv.id, championshipId: c.id })
    else dispatch({ type: 'tv/addChampionship', tvId: tv.id, championshipId: c.id })
    toast(tv.on ? `${c.name} saiu da ${tv.name}` : `${c.name} agora aparece na ${tv.name}`)
  }

  const menu = (
    <Menu label={<MoreIcon />} ariaLabel={`Mais ações de ${c.name}`} title="Mais ações" className="btn btn--ghost btn--icon champ__more">
      {(close) => (
        <>
          <MenuItem
            icon={<PencilIcon />}
            hint="Formato, tempos e rodadas"
            onSelect={() => {
              close()
              setListing(false)
              onEdit()
            }}
          >
            Editar {c.name}
          </MenuItem>
          {!registering && (
          <MenuItem
            icon={<TrophyIcon />}
            hint={c.players === null ? 'Pote e prêmios por colocação' : `Pote e prêmios de ${playersLabel(c.players)}`}
            onSelect={() => {
              close()
              setConfirm('prize')
            }}
          >
            Premiação
          </MenuItem>
          )}
          {tables && !c.ended && !registering && (
            <MenuItem
              icon={<TvIcon />}
              hint={`${tablesLabel(tables)} por ${TABLES_ON_TV_MS / 60_000} minutos`}
              onSelect={() => {
                close()
                dispatch({ type: 'championship/showTables', id: c.id })
                toast('Mesas na TV')
              }}
            >
              Mostrar mesas na TV
            </MenuItem>
          )}
          {!c.ended && !registering && (
            <MenuItem
              icon={<ResetIcon />}
              hint="Volta o timer para o tempo da rodada"
              onSelect={() => {
                close()
                reset()
              }}
            >
              Reiniciar
            </MenuItem>
          )}
          {!c.ended && !registering && (
            <MenuItem
              icon={<FlagIcon />}
              hint="A TV mostra que o torneio acabou"
              onSelect={() => {
                close()
                setConfirm('end')
              }}
            >
              Encerrar torneio agora
            </MenuItem>
          )}
          <MenuDivider />
          <MenuItem
            danger
            icon={<TrashIcon />}
            onSelect={() => {
              close()
              setConfirm(waiting ? 'cancel' : 'remove')
            }}
          >
            {waiting ? 'Cancelar torneio' : `Remover ${c.name}`}
          </MenuItem>
        </>
      )}
    </Menu>
  )
  /** Which TVs it is on, and what it shows there besides the timer. */
  const screens = (
    <>
      {tvs ? (
        <Menu
          label={
            <>
              <TvIcon />
              <span>{tvNames.length ? tvNames.join(' · ') : 'Fora das TVs'}</span>
            </>
          }
          ariaLabel={`TVs de ${c.name}`}
          title="Escolher em quais TVs ele aparece"
          align="start"
          className={`chip-btn ${tvNames.length ? 'chip-btn--on' : 'chip-btn--off'}`}
        >
          {() => (
            <>
              <div className="menu__label">Mostrar {c.name} na TV</div>
              {tvs.length === 0 && <MenuLabel>Nenhuma TV conectada</MenuLabel>}
              {tvs.map((tv) => (
                <MenuItem
                  key={tv.id}
                  checked={tv.on}
                  disabled={!tv.on && tv.full}
                  hint={!tv.on && tv.full ? 'TV cheia (4 campeonatos)' : undefined}
                  onSelect={() => toggleTv(tv)}
                >
                  {tv.name}
                </MenuItem>
              ))}
            </>
          )}
        </Menu>
      ) : (
        <span className={`chip-btn chip-btn--static ${tvNames.length ? 'chip-btn--on' : 'chip-btn--off'}`}>
          <TvIcon />
          {tvNames.length ? tvNames.join(' · ') : 'Fora das TVs'}
        </span>
      )}

      <ShareList
        shares={c.shares}
        now={now}
        where="TV"
        hint="Mostrar o pareamento ou a classificação na TV"
        onShare={() => setPicking('replace')}
        onAdd={() => setPicking('add')}
        onSwap={(key) => setPicking({ swap: key })}
        onRemove={(key) => dispatch({ type: 'share/remove', target: { championship: c.id }, key })}
      />
    </>
  )
  // A calendar tournament's own check-in link (a QR code on the TVs), until it starts:
  // each week of a weekly tournament gets its own.
  const checkinInput = (
    <input
      className="input"
      aria-label="Link do check-in"
      inputMode="url"
      value={checkinUrl}
      placeholder={checkinFallback ? `vazio = ${checkinFallback}` : 'Cole o link deste torneio (vira QR code nas TVs)'}
      onChange={(e) => setCheckinUrl(e.target.value)}
      onBlur={saveCheckinUrl}
      onKeyDown={(e) => {
        if (e.key === 'Enter') saveCheckinUrl()
      }}
    />
  )
  const checkinLink = (
    <details className="champ__checkin">
      <summary>
        <LinkIcon />
        {c.checkinUrl ? 'Check-in com link próprio' : checkinFallback ? 'Check-in com o link padrão' : 'Adicionar link do check-in'}
      </summary>
      {checkinInput}
    </details>
  )
  // On the names step it is the first thing, always open.
  const checkinBar = (
    <div className={`setup__link${c.checkinUrl || checkinFallback ? ' setup__link--set' : ''}`}>
      <strong>
        <LinkIcon />
        Link do check-in
      </strong>
      {checkinInput}
      {checkinUrl.trim() !== (c.checkinUrl ?? '') ? (
        <button type="button" className="btn btn--primary" onClick={saveCheckinUrl}>
          Salvar link
        </button>
      ) : (
        <span>{c.checkinUrl ? 'QR code pronto' : checkinFallback ? 'Usando o link padrão' : 'Sem QR code'}</span>
      )}
    </div>
  )
  const dialogs = (
    <>
      {picking && <ChampionshipShareDialog championship={c} enrolled={roster?.entries.length} mode={picking} onClose={() => setPicking(null)} />}

      {confirm === 'prize' && <PrizeDialog championship={c} onClose={() => setConfirm(null)} />}
      {confirm === 'remove' && (
        <ConfirmDialog
          title={`Remover ${c.name}?`}
          confirmLabel="Remover campeonato"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch({ type: 'championship/remove', id: c.id })
            setConfirm(null)
            toast(`${c.name} foi removido`)
          }}
        >
          O campeonato e o tempo dele serão apagados e ele sairá de todas as TVs.
          {calendarDay && (
            <>
              {' '}
              Este campeonato vem do Calendário ({calendarDay}). Removê-lo cancela o torneio desse dia: ele sai do telão e não é
              criado de novo. Os outros dias do calendário continuam iguais.
            </>
          )}
        </ConfirmDialog>
      )}
      {confirm === 'cancel' && (
        <ConfirmDialog
          title={`Cancelar ${c.name}?`}
          confirmLabel="Cancelar torneio"
          cancelLabel="Voltar"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch({ type: 'championship/cancel', id: c.id })
            setConfirm(null)
            toast(`${c.name} foi cancelado`)
          }}
        >
          O torneio não vai acontecer: o card sai do painel e das TVs.
          {!!roster?.entries.length && ' Ninguém da lista fica devendo.'}
          {payers.length > 0 && (
            <>
              {' '}
              <strong>
                Devolva a inscrição{roster?.fee ? ` (${prizeAmount(roster.fee, 'money')})` : ''} de {payers.join(', ')}.
              </strong>{' '}
              Fica anotado em Pendências até você marcar como devolvido.
            </>
          )}
          {calendarDay && ` Ele vem do Calendário (${calendarDay}): só esse dia é cancelado, os outros continuam iguais.`}
        </ConfirmDialog>
      )}
      {confirm === 'reset' && (
        <ConfirmDialog
          title={`Reiniciar ${c.name}?`}
          confirmLabel="Reiniciar timer"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch({ type: 'timer/reset', id: c.id })
            setConfirm(null)
          }}
        >
          O timer voltará para a duração configurada e ficará pronto para iniciar.
        </ConfirmDialog>
      )}
      {confirm === 'end' && (
        <ConfirmDialog
          title={`Encerrar ${c.name} agora?`}
          confirmLabel="Encerrar torneio"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch({ type: 'championship/end', id: c.id })
            setConfirm(null)
            toast(`${c.name} encerrado`)
          }}
        >
          A TV passa a mostrar que o torneio acabou e ele entra no histórico. Você ainda pode compartilhar o resultado depois.
        </ConfirmDialog>
      )}
    </>
  )
  const drag = {
    draggable: !editing,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(DRAG_TYPE, c.id)
      e.dataTransfer.effectAllowed = 'copy'
    }
  }

  if (registering) {
    return (
      <article className="champ champ--idle" data-state="ready" style={colorVars(c.color)} {...drag}>
        <button type="button" className="champ__open" aria-label={`Abrir inscrições de ${c.name}`} onClick={() => setListing(true)}>
          {c.image && <img src={imageSrc(c.image)} alt="" />}
          <strong>{c.name}</strong>
        </button>
        <button type="button" className="btn btn--ghost btn--sm champ__cancel" aria-label={`Cancelar torneio ${c.name}`} title="O torneio não vai acontecer" onClick={() => setConfirm('cancel')}>
          Cancelar
        </button>
        {listing && (
          <TournamentSetupDialog
            championship={c}
            now={now}
            onClose={() => setListing(false)}
            when={calendarDay ?? (startLockedUntil !== null ? `começa às ${formatClock(startLockedUntil)}` : null)}
            checkin={checkinBar}
            tools={
              <>
                {screens}
                {menu}
              </>
            }
          />
        )}
        {dialogs}
      </article>
    )
  }

  return (
    <article
      className="champ"
      data-state={c.ended ? 'ended' : visualState(c.timer, now)}
      style={colorVars(c.color)}
      {...drag}
    >
      <header className="champ__head">
        <span className="champ__logo" aria-hidden="true">
          {c.image ? <img src={imageSrc(c.image)} alt="" /> : <span className="color-dot" />}
        </span>
        <div className="champ__title">
          {editing ? (
            <input
              className="input champ__name-input"
              aria-label="Nome do campeonato"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onBlur={save}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save()
                if (e.key === 'Escape') setEditing(false)
              }}
            />
          ) : (
            <button
              type="button"
              className="champ__name"
              aria-label={`Renomear ${c.name}`}
              title="Clique para renomear"
              onClick={() => {
                setDraft(c.name)
                setEditing(true)
              }}
            >
              {c.name}
            </button>
          )}
          <span className="champ__sub">
            <span className="round-pill">{roundLabel(c.round, c.totalRounds)}</span>
            {c.players !== null && <span className="champ__players">{playersLabel(c.players)}</span>}
            {tables && <span className="champ__tables">{tablesLabel(tables)}</span>}
            {/* The logo already says the game: the room goes to the tables. */}
            {(!tables || !c.image) && <span className="champ__game">{gameName(c)}</span>}
          </span>
        </div>
        <span className={`status-pill status-pill--${pill.tone}`}>{pill.text}</span>
        {menu}
      </header>

      {alarm && (
        <p className={`alarm-count${alarm.done ? ' alarm-count--done' : ''}`} role="status">
          {alarm.done ? `Alarme tocou ${alarm.played} de ${alarm.plays}` : `Alarme tocando: ${alarm.played} de ${alarm.plays}`}
        </p>
      )}

      {c.ended ? (
        <div className="champ__ended">
          <strong>Torneio encerrado</strong>
          {c.startedAt !== null && c.endedAt !== null && <span className="champ__duration">Duração: {formatDuration(c.endedAt - c.startedAt)}</span>}
          <span>A TV mostra que acabou. Compartilhe o resultado ou a premiação.</span>
          {!c.shares.some((s) => s.kind === 'prize') && (
            <button
              type="button"
              className="btn btn--sm btn--primary"
              disabled={!prizeSplit(c.players, c.prize)}
              title={prizeSplit(c.players, c.prize) ? 'Mostrar na TV quanto cada colocação recebe' : 'Informe os jogadores e a inscrição (menu do torneio) para calcular a premiação'}
              onClick={() => dispatch({ type: 'share/put', target: { championship: c.id }, content: { kind: 'prize' }, mode: 'add' })}
            >
              Mostrar premiação
            </button>
          )}
        </div>
      ) : (
        <div className="champ__body">
          <TimerFace championship={c} now={now} size="card" />
          <TimerControls championship={c} now={now} lockedUntil={startLockedUntil} />
        </div>
      )}

      {isLastRoundOver(c, now) && (
        <div className="last-round" role="group" aria-label="Última rodada concluída">
          <span className="last-round__title">Última rodada concluída</span>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => dispatch({ type: 'championship/end', id: c.id })}>
            Encerrar torneio
          </button>
          <button type="button" className="btn btn--sm" onClick={() => dispatch({ type: 'championship/nextRound', id: c.id })}>
            Mais uma rodada
          </button>
        </div>
      )}

      {state && (
        <div className="champ__roster">
          <button type="button" className="btn btn--sm" onClick={() => setListing(true)}>
            {rosterLabel(roster)}
          </button>
          {c.startedAt !== null && roster && roster.entries.length > 0 && (
            <button type="button" className="chip-btn chip-btn--add" title="Sorteia um dos inscritos e mostra na TV" onClick={() => setDrawing(true)}>
              <TrophyIcon />
              {c.draw && isFighting(c.draw, now) ? `Sorteio · ${formatTime(c.draw.at + c.draw.lengthMs - now)}` : 'Sortear'}
            </button>
          )}
          {waiting && (
            <button type="button" className="btn btn--ghost btn--sm champ__cancel" aria-label={`Cancelar torneio ${c.name}`} title="O torneio não vai acontecer" onClick={() => setConfirm('cancel')}>
              Cancelar torneio
            </button>
          )}
        </div>
      )}
      {drawing && state && <DrawDialog championship={c} state={state} now={now} onTv={tvNames.length > 0} onClose={() => setDrawing(false)} />}
      {listing && state && <RosterDialog id={c.id} state={state} now={now} onClose={() => setListing(false)} />}

      <footer className="champ__foot">
        {screens}
      </footer>

      {forecast && (
        <p className="champ__forecast" data-testid="forecast">
          Término previsto ~{formatClock(forecast.at)} · {basisLabel(forecast)}
        </p>
      )}

      {c.startedAt === null && !c.ended && checkinLink}

      {dialogs}
    </article>
  )
}

function basisLabel({ basis }: Forecast): string {
  if (basis.kind === 'preset') return 'pelo tempo configurado'
  const n = `${basis.count} ${basis.count === 1 ? 'torneio' : 'torneios'}`
  return basis.kind === 'format' ? `média de ${n}` : `média de ${n} do jogo`
}
