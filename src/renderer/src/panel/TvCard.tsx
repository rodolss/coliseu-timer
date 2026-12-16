import { useEffect, useState, type CSSProperties, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { DisplayInfo } from '@shared/displays'
import { formatTime, needsAttention, roundLabel, timerPhase, visualState } from '@shared/format'
import { layoutGrid } from '@shared/layout'
import type { Championship, Tv, TvLayout } from '@shared/model'
import { remainingAt } from '@shared/timer'
import { dispatch } from '../api'
import { colorVars } from '../colors'
import { ChevronIcon, CloseIcon, EyeOffIcon, GearIcon, LiveIcon, MessageIcon, ShareIcon } from '../components/icons'
import { Menu } from '../components/Menu'
import { TimerFace } from '../components/TimerFace'
import { GrowingSlots } from '../components/GrowingSlots'
import { toast } from '../components/toast'
import { imageSrc, mediaSrc } from '../media'
import { gameName, situation } from './labels'
import { ShareDialog } from './ShareDialog'
import { TimerControls } from './TimerControls'

export const DRAG_TYPE = 'application/x-coliseu-championship'
const MAX_PER_TV = 4

/** Ready-made TV messages, one click away (any other can still be typed). */
export const QUICK_MESSAGES = ['Pausa de 10 minutos', 'Pareamentos no mural', 'Última rodada', 'Reportem os resultados']

/** Drag-and-drop of a championship card onto a target; `onDrop` gets the championship id. */
function dropTarget(setOver: (over: boolean) => void, onDrop: (id: string) => void) {
  return {
    onDragOver: (e: DragEvent) => {
      if (!Array.from(e.dataTransfer.types).includes(DRAG_TYPE)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      setOver(true)
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      setOver(false)
      const id = e.dataTransfer.getData(DRAG_TYPE)
      if (!id) return
      e.preventDefault()
      onDrop(id)
    }
  }
}

interface Props {
  tv: Tv
  championships: Championship[]
  now: number
  /** undefined while displays are loading, null when the TV's screen is not connected */
  display: DisplayInfo | null | undefined
  testMode?: boolean
  /** Opens the settings of this TV (the gear). */
  onSettings?: () => void
  /** Hides this card from the panel (only the computer's own screen offers it). */
  onHide?: () => void
  /** A press on the title, where dragging the card to another place starts. */
  onTitlePointerDown?: (e: ReactPointerEvent) => void
  /** Until when a championship may not start (its calendar check-in is open), if locked. */
  startLockedUntil?: (championshipId: string) => number | null
  /** The card can close to one line (the TV list with several TVs). */
  collapsible?: boolean
  /** The number Identificar shows on this TV's screen (null when its screen is not connected). */
  screenNumber?: number | null
  /** The screens are showing their numbers right now: this one lights up too. */
  numberLit?: boolean
  /** Whether a collapsible card is open. */
  open?: boolean
  onToggle?: () => void
  /** The screens content can be shared on at once (this one alone when not given). */
  shareTargets?: { id: string; name: string }[]
}

function displayStatus(display: DisplayInfo | null | undefined, testMode: boolean): { text: string; warn: boolean } {
  if (testMode) return { text: 'Modo de teste: TV em janela', warn: false }
  if (display === undefined) return { text: 'Procurando tela…', warn: false }
  if (display === null) return { text: 'Tela desconectada', warn: true }
  if (display.primary) return { text: 'Tela do gerenciador · o timer não abre aqui', warn: false }
  const name = `${display.label || 'Tela'} · ${display.bounds.width}×${display.bounds.height}`
  return display.taskbar ? { text: `${name} · barra do Windows visível`, warn: true } : { text: name, warn: false }
}

/**
 * One TV, compact: its name and screen, a live preview of what it shows (each championship can be
 * started or taken off right there), what to add, and its message, with ready-made ones a click away.
 */
export function TvCard({
  tv,
  championships,
  now,
  display,
  testMode = false,
  onSettings,
  onHide,
  onTitlePointerDown,
  startLockedUntil,
  collapsible = false,
  open = true,
  onToggle,
  screenNumber = null,
  numberLit = false,
  shareTargets
}: Props) {
  const [sharing, setSharing] = useState(false)
  const [message, setMessage] = useState(tv.message)
  useEffect(() => setMessage(tv.message), [tv.message])
  const byId = new Map(championships.map((c) => [c.id, c]))
  // What the TV shows: its championships in order, each with the slot it sits in.
  const shown = tv.slots.flatMap((id, slot) => {
    const c = id ? byId.get(id) : undefined
    return c ? [{ slot, championship: c }] : []
  })
  const onThisTv = new Set(shown.map(({ championship }) => championship.id))
  const available = championships.filter((c) => !onThisTv.has(c.id))
  const full = shown.length >= MAX_PER_TV
  const [overAdd, setOverAdd] = useState(false)
  const add = (championshipId: string) => {
    // A championship already on this TV is not placed a second time.
    if (!onThisTv.has(championshipId) && !full) dispatch({ type: 'tv/addChampionship', tvId: tv.id, championshipId })
  }
  // The preview follows what viewers see: the screen's shape, turned by 'Girar imagem'.
  const screenPortrait = !testMode && !!display && display.bounds.height > display.bounds.width
  const portrait = screenPortrait !== (tv.rotation === 90 || tv.rotation === 270)
  // The preview is arranged like the TV: by how many championships it shows.
  const { cols, rows } = layoutGrid(Math.max(1, shown.length) as TvLayout)
  const status = displayStatus(display, testMode)
  const shared = tv.liveWindow !== null || tv.snapshot !== null
  // A timer in front of the shared content: say so, or it looks like sharing failed.
  const waiting = shared && shown.some(({ championship }) => needsAttention(championship, now))
  const unshare = () =>
    dispatch(tv.liveWindow !== null ? { type: 'tv/setLive', ids: [tv.id], source: null } : { type: 'tv/setSnapshot', ids: [tv.id], file: null })
  // The window covers its screen only when it is fullscreen on a TV screen of its own.
  const fullscreen = !testMode && !!display && !display.primary
  const setReleased = (released: boolean) => dispatch({ type: 'tv/update', id: tv.id, patch: { released } })

  const sendMessage = (text: string) => {
    setMessage(text)
    if (text === tv.message) return
    dispatch({ type: 'tv/update', id: tv.id, patch: { message: text } })
    toast(text ? `Mensagem na ${tv.name}: “${text}”` : `Mensagem tirada da ${tv.name}`)
  }

  return (
    <section className="tv-card">
      {/* Press anywhere on the title (not on the buttons) and drag to change the order of the TVs. */}
      <header className="tv-card__head" onPointerDown={onTitlePointerDown} title="Arraste para mudar a ordem das telas">
        <span className={`tv-card__led${status.warn ? ' tv-card__led--warn' : ''}`} aria-hidden="true" />
        {screenNumber !== null && (
          <span
            className="tv-card__number"
            data-testid="tv-card-number"
            data-lit={numberLit || undefined}
            aria-label={`Tela ${screenNumber}`}
            title={`Tela ${screenNumber}: o número que aparece nela ao clicar em Identificar`}
          >
            {screenNumber}
          </span>
        )}
        <div className="tv-card__title">
          <h3>{tv.name}</h3>
          <span className={`tv-card__status${status.warn ? ' tv-card__status--warn' : ''}`}>{status.text}</span>
        </div>
        {onHide && (
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            aria-label={`Ocultar ${tv.name}`}
            title="Ocultar esta tela do painel (ela continua funcionando)"
            onClick={onHide}
          >
            <EyeOffIcon />
          </button>
        )}
        <button
          type="button"
          className="btn btn--ghost btn--icon tv-card__gear"
          aria-label={`Configurações da ${tv.name}`}
          title="Configurações desta TV"
          onClick={onSettings}
        >
          <GearIcon />
        </button>
        {collapsible && (
          <button
            type="button"
            className={`btn btn--ghost btn--icon tv-card__toggle${open ? ' is-open' : ''}`}
            aria-expanded={open}
            aria-label={open ? `Recolher ${tv.name}` : `Abrir ${tv.name}`}
            title={open ? 'Recolher' : 'Abrir: prévia, campeonatos e mensagem'}
            onClick={onToggle}
          >
            <ChevronIcon />
          </button>
        )}
      </header>

      {collapsible && !open ? (
        // Closed: one line that still says everything at a glance (what is on, how much time is left).
        <button type="button" className="tv-card__summary" onClick={onToggle} aria-label={`Abrir ${tv.name}: ${summaryText(shown.map((s) => s.championship), tv.message)}`}>
          {shown.length === 0 ? (
            !shared && <span className="tv-chip tv-chip--rest">Tela de descanso</span>
          ) : (
            shown.map(({ championship: c }) => (
              <span key={c.id} className="tv-chip" data-state={c.ended ? 'ended' : visualState(c.timer, now)} data-phase={c.ended ? undefined : timerPhase(c.timer, now)} data-paused={(!c.ended && c.timer.status === 'paused') || undefined} style={{ '--c': c.color } as CSSProperties}>
                <span className="color-dot" />
                <span className="tv-chip__name">{c.name}</span>
                <time className="tv-chip__time">{c.ended ? 'Fim' : formatTime(remainingAt(c.timer, now))}</time>
              </span>
            ))
          )}
          {shared && (
            <span className="tv-chip">
              <ShareIcon />
              <span className="tv-chip__name">Conteúdo compartilhado</span>
            </span>
          )}
          {tv.message && (
            <span className="tv-chip tv-chip--message">
              <MessageIcon />
              <span className="tv-chip__name">{tv.message}</span>
            </span>
          )}
        </button>
      ) : (
        <>
      <div
        className={`mini-screen${portrait ? ' mini-screen--portrait' : ''}`}
        style={{ '--cols': portrait ? rows : cols, '--rows': portrait ? cols : rows } as CSSProperties}
      >
        {/* The preview grows and shrinks its slots like the TV does. */}
        <GrowingSlots
          className="mini-grid"
          items={shown.map(({ slot, championship }) => ({ key: championship.id, value: { slot, championship } }))}
          render={({ slot, championship }) => (
            <MiniSlot
              tvId={tv.id}
              index={slot}
              championship={championship}
              onThisTv={onThisTv}
              now={now}
              lockedUntil={startLockedUntil?.(championship.id) ?? null}
            />
          )}
        />
        {shown.length === 0 && <div className="mini-screen__rest">{shared ? 'Conteúdo compartilhado' : 'Tela de descanso'}</div>}
      </div>

      <div className={`tv-add${overAdd ? ' tv-add--over' : ''}`} data-testid="tv-add" {...dropTarget(setOverAdd, add)}>
        {full ? (
          <span className="tv-add__full">TV cheia: até 4 campeonatos por TV</span>
        ) : (
          <>
            <AddMenu
              available={available}
              emptyLabel={championships.length ? 'Todos os campeonatos já estão nesta TV' : 'Nenhum campeonato criado ainda'}
              onPick={add}
            />
            <span className="tv-add__hint">ou arraste um campeonato para cá</span>
          </>
        )}
      </div>

      <div className="tv-card__share">
        {shared ? (
          <span className={`share${tv.liveWindow !== null ? ' share--live' : ''}`}>
            {tv.liveWindow !== null ? <LiveIcon /> : <img className="share__thumb" src={mediaSrc(tv.snapshot!)} alt="Print na tela" />}
            <span className="share__label">{waiting ? 'Esperando: o timer está na frente' : tv.liveWindow !== null ? 'Janela ao vivo na tela' : 'Print na tela'}</span>
            <button type="button" className="link-btn" onClick={() => setSharing(true)}>
              Trocar Conteúdo
            </button>
            <button type="button" className="link-btn link-btn--danger" title="Tirar o conteúdo da tela" onClick={unshare}>
              Remover
            </button>
          </span>
        ) : (
          <button type="button" className="chip-btn" title="Mostrar uma janela ou um print nesta tela, com ou sem torneio" onClick={() => setSharing(true)}>
            <ShareIcon />
            Compartilhar Conteúdo
          </button>
        )}
      </div>

      <div className="tv-card__message">
        <div className="tv-card__message-field">
          <MessageIcon />
          <input
            className="input"
            aria-label="Mensagem na TV"
            value={message}
            placeholder="Mensagem na TV (Enter envia)"
            onChange={(e) => setMessage(e.target.value)}
            onBlur={() => sendMessage(message)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') sendMessage(message)
            }}
          />
          {tv.message && (
            <button type="button" className="link-btn" aria-label={`Tirar a mensagem da ${tv.name}`} onClick={() => sendMessage('')}>
              Limpar
            </button>
          )}
        </div>
        <div className="quick-messages" role="group" aria-label={`Mensagens prontas para a ${tv.name}`}>
          {QUICK_MESSAGES.map((text) => (
            <button
              key={text}
              type="button"
              className={`quick-chip${tv.message === text ? ' is-active' : ''}`}
              aria-pressed={tv.message === text}
              onClick={() => sendMessage(tv.message === text ? '' : text)}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      {fullscreen && (
        <div className={`release-bar${tv.released ? ' release-bar--released' : ''}`}>
          <span>{tv.released ? 'Tela liberada: outras janelas podem ficar na frente do timer' : 'Timer sempre por cima nesta tela'}</span>
          <button
            type="button"
            className={tv.released ? 'btn btn--sm btn--primary' : 'btn btn--sm btn--ghost'}
            title={tv.released ? 'Voltar a deixar o timer por cima de tudo nesta tela' : 'Deixar outras janelas ficarem na frente do timer'}
            onClick={() => setReleased(!tv.released)}
          >
            {tv.released ? 'Manter por cima' : 'Liberar tela'}
          </button>
        </div>
      )}
        </>
      )}
      {sharing && <ShareDialog tv={tv} targets={shareTargets ?? [tv]} onClose={() => setSharing(false)} />}
    </section>
  )
}

/** What a closed TV says to screen readers: its championships and message. */
function summaryText(shown: Championship[], message: string): string {
  const parts = shown.length ? shown.map((c) => c.name) : ['tela de descanso']
  return [...parts, ...(message ? [`mensagem “${message}”`] : [])].join(', ')
}

interface SlotProps {
  tvId: string
  index: number
  championship: Championship
  /** Championships already on this TV. */
  onThisTv: Set<string>
  now: number
  lockedUntil: number | null
}

/** One championship in the TV preview: drop another one on it to replace it, × to take it off. */
function MiniSlot({ tvId, index, championship: c, onThisTv, now, lockedUntil }: SlotProps) {
  const [over, setOver] = useState(false)
  const assign = (championshipId: string | null) => dispatch({ type: 'tv/assignSlot', tvId, slot: index, championshipId })
  return (
    <div
      className={`mini-slot${over ? ' mini-slot--over' : ''}`}
      data-testid="mini-slot"
      style={colorVars(c.color)}
      {...dropTarget(setOver, (id) => {
        if (!onThisTv.has(id)) assign(id)
      })}
    >
      <div className="mini-slot__head">
        <span className="mini-slot__name">{c.name}</span>
        <span className="mini-slot__round">R{c.round}</span>
        <button type="button" className="mini-slot__clear" aria-label={`Tirar ${c.name} desta TV`} title="Tirar desta TV" onClick={() => assign(null)}>
          <CloseIcon />
        </button>
      </div>
      <div className="mini-slot__face">
        <TimerFace championship={c} now={now} size="mini" />
      </div>
      <TimerControls championship={c} compact now={now} lockedUntil={lockedUntil} />
    </div>
  )
}

interface AddMenuProps {
  available: Championship[]
  emptyLabel: string
  onPick: (championshipId: string) => void
}

/**
 * "+ Adicionar campeonato nesta TV": a menu where each championship shows its game's logo, its
 * name, the game's name, the round and how it is going, so championships with the same format
 * name (two "Standard") are told apart at a glance.
 */
function AddMenu({ available, emptyLabel, onPick }: AddMenuProps) {
  if (available.length === 0) {
    return (
      <button type="button" className="btn btn--sm add-menu__button" disabled>
        {emptyLabel}
      </button>
    )
  }
  // The shared menu floats over the window and opens upwards when there is no room below.
  return (
    <Menu label="+ Adicionar campeonato nesta TV" className="btn btn--sm add-menu__button" align="start" menuLabel="Campeonatos para esta TV" menuClassName="menu--add">
      {(close) =>
        available.map((c, i) => (
          <button
            key={c.id}
            type="button"
            role="menuitem"
            className="add-menu__item"
            style={{ '--c': c.color } as CSSProperties}
            autoFocus={i === 0}
            onClick={() => {
              close()
              onPick(c.id)
            }}
          >
            <span className="add-menu__logo">{c.image ? <img src={imageSrc(c.image)} alt="" /> : <span className="color-dot" />}</span>
            <span className="add-menu__text">
              <strong>{c.name}</strong>
              <small>{gameName(c)}</small>
            </span>
            <span className="add-menu__state">
              <span>{roundLabel(c.round, c.totalRounds)}</span>
              <small data-state={situation(c)}>{situation(c)}</small>
            </span>
          </button>
        ))
      }
    </Menu>
  )
}
