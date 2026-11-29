import { useEffect, useState, type CSSProperties, type DragEvent } from 'react'
import type { DisplayInfo } from '@shared/displays'
import { roundLabel } from '@shared/format'
import { layoutGrid } from '@shared/layout'
import type { Championship, Tv, TvLayout } from '@shared/model'
import { dispatch } from '../api'
import { CloseIcon, GearIcon } from '../components/icons'
import { TimerFace } from '../components/TimerFace'
import { TimerControls } from './TimerControls'

export const DRAG_TYPE = 'application/x-coliseu-championship'
/** Drag type of a TV card being moved to another place on the panel. */
export const TV_DRAG_TYPE = 'application/x-coliseu-tv'
const MAX_PER_TV = 4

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
  /** Another TV card was dropped on this one: move it to this place. */
  onTvDropped?: (tvId: string) => void
}

function displayStatus(display: DisplayInfo | null | undefined, testMode: boolean): { text: string; warn: boolean } {
  if (testMode) return { text: 'Modo de teste: TV em janela', warn: false }
  if (display === undefined) return { text: 'Procurando tela…', warn: false }
  if (display === null) return { text: 'Tela desconectada', warn: true }
  if (display.primary) return { text: 'Tela do gerenciador · o timer não abre aqui', warn: false }
  const name = `${display.label || 'Tela'} · ${display.bounds.width}×${display.bounds.height}`
  return display.taskbar ? { text: `${name} · barra do Windows visível`, warn: true } : { text: name, warn: false }
}

export function TvCard({ tv, championships, now, display, testMode = false, onSettings, onTvDropped }: Props) {
  const [tvOver, setTvOver] = useState(false)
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
  // The window covers its screen only when it is fullscreen on a TV screen of its own.
  const fullscreen = !testMode && !!display && !display.primary
  const setReleased = (released: boolean) => dispatch({ type: 'tv/update', id: tv.id, patch: { released } })

  const saveMessage = () => {
    if (message !== tv.message) dispatch({ type: 'tv/update', id: tv.id, patch: { message } })
  }

  return (
    <section
      className={`tv-card${tvOver ? ' tv-card--drop' : ''}`}
      onDragOver={(e) => {
        if (!Array.from(e.dataTransfer.types).includes(TV_DRAG_TYPE)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        setTvOver(true)
      }}
      onDragLeave={() => setTvOver(false)}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(TV_DRAG_TYPE)
        setTvOver(false)
        if (!id) return
        e.preventDefault()
        if (id !== tv.id) onTvDropped?.(id)
      }}
    >
      <header className="tv-card__head">
        <button
          type="button"
          className="tv-card__grip"
          draggable
          aria-label={`Arrastar ${tv.name} para mudar a ordem`}
          title="Arraste para mudar a ordem das telas"
          onDragStart={(e) => {
            e.dataTransfer.setData(TV_DRAG_TYPE, tv.id)
            e.dataTransfer.effectAllowed = 'move'
          }}
        >
          ⠿
        </button>
        <div className="tv-card__title">
          <h3>{tv.name}</h3>
          <span className={`tv-card__status${status.warn ? ' tv-card__status--warn' : ''}`}>{status.text}</span>
        </div>
        <button
          type="button"
          className="btn btn--ghost btn--icon tv-card__gear"
          aria-label={`Configurações da ${tv.name}`}
          title="Configurações desta TV"
          onClick={onSettings}
        >
          <GearIcon />
        </button>
      </header>

      {fullscreen && (
        <div className={`release-bar${tv.released ? ' release-bar--released' : ''}`}>
          <span>
            {tv.released
              ? 'Tela liberada: outras janelas podem ficar na frente do timer'
              : 'Timer sempre por cima nesta tela'}
          </span>
          <button
            type="button"
            className={tv.released ? 'btn btn--sm btn--primary' : 'btn btn--sm'}
            title={tv.released ? 'Voltar a deixar o timer por cima de tudo nesta tela' : 'Deixar outras janelas ficarem na frente do timer'}
            onClick={() => setReleased(!tv.released)}
          >
            {tv.released ? 'Manter por cima' : 'Liberar tela'}
          </button>
        </div>
      )}

      <div
        className={`mini-screen${portrait ? ' mini-screen--portrait' : ''}`}
        style={{ '--cols': portrait ? rows : cols, '--rows': portrait ? cols : rows } as CSSProperties}
      >
        {shown.length === 0 && <div className="mini-screen__rest">Tela de descanso</div>}
        {shown.map(({ slot, championship }) => (
          <MiniSlot key={slot} tvId={tv.id} index={slot} championship={championship} onThisTv={onThisTv} now={now} />
        ))}
      </div>

      <div
        className={`tv-add${overAdd ? ' tv-add--over' : ''}`}
        data-testid="tv-add"
        {...dropTarget(setOverAdd, add)}
      >
        {full ? (
          <span className="tv-add__full">TV cheia: até 4 campeonatos por TV</span>
        ) : (
          <>
            <select
              className="select tv-add__picker"
              aria-label="Adicionar campeonato nesta TV"
              value=""
              onChange={(e) => e.target.value && add(e.target.value)}
            >
              <option value="">
                {available.length
                  ? '+ Adicionar campeonato nesta TV…'
                  : championships.length
                    ? 'Todos os campeonatos já estão nesta TV'
                    : 'Nenhum campeonato criado ainda'}
              </option>
              {available.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name} — {roundLabel(ch.round, ch.totalRounds).toLowerCase()}
                </option>
              ))}
            </select>
            <span className="tv-add__hint">ou arraste um campeonato para cá</span>
          </>
        )}
      </div>

      <label className="field tv-card__message">
        Mensagem na TV
        <input
          className="input"
          value={message}
          placeholder="Ex.: Pareamentos no mural"
          onChange={(e) => setMessage(e.target.value)}
          onBlur={saveMessage}
          onKeyDown={(e) => {
            if (e.key === 'Enter') saveMessage()
          }}
        />
      </label>
    </section>
  )
}

interface SlotProps {
  tvId: string
  index: number
  championship: Championship
  /** Championships already on this TV. */
  onThisTv: Set<string>
  now: number
}

/** One championship in the TV preview: drop another one on it to replace it, × to take it off. */
function MiniSlot({ tvId, index, championship: c, onThisTv, now }: SlotProps) {
  const [over, setOver] = useState(false)
  const assign = (championshipId: string | null) => dispatch({ type: 'tv/assignSlot', tvId, slot: index, championshipId })
  return (
    <div
      className={`mini-slot${over ? ' mini-slot--over' : ''}`}
      data-testid="mini-slot"
      style={{ '--c': c.color } as CSSProperties}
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
      <TimerControls championship={c} compact />
    </div>
  )
}
