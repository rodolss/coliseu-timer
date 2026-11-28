import { useEffect, useState, type CSSProperties, type DragEvent } from 'react'
import type { DisplayInfo } from '@shared/displays'
import { roundLabel } from '@shared/format'
import { LAYOUTS, layoutGrid } from '@shared/layout'
import type { Championship, Tv } from '@shared/model'
import { dispatch } from '../api'
import { CloseIcon, GearIcon, LayoutIcon } from '../components/icons'
import { TimerFace } from '../components/TimerFace'
import { TimerControls } from './TimerControls'

export const DRAG_TYPE = 'application/x-coliseu-championship'

interface Props {
  tv: Tv
  championships: Championship[]
  now: number
  /** undefined while displays are loading, null when the TV's screen is not connected */
  display: DisplayInfo | null | undefined
  testMode?: boolean
  /** Opens the settings of this TV (the gear). */
  onSettings?: () => void
}

function displayStatus(display: DisplayInfo | null | undefined, testMode: boolean): { text: string; warn: boolean } {
  if (testMode) return { text: 'Modo de teste: TV em janela', warn: false }
  if (display === undefined) return { text: 'Procurando tela…', warn: false }
  if (display === null) return { text: 'Tela desconectada', warn: true }
  if (display.primary) return { text: 'Associada à tela do notebook', warn: true }
  const name = `${display.label || 'Tela'} · ${display.bounds.width}×${display.bounds.height}`
  return display.taskbar ? { text: `${name} · barra do Windows visível`, warn: true } : { text: name, warn: false }
}

export function TvCard({ tv, championships, now, display, testMode = false, onSettings }: Props) {
  const [message, setMessage] = useState(tv.message)
  useEffect(() => setMessage(tv.message), [tv.message])
  const byId = new Map(championships.map((c) => [c.id, c]))
  const onThisTv = new Set(tv.slots.filter((id): id is string => id !== null))
  // The preview follows what viewers see: the screen's shape, turned by 'Girar imagem'.
  const screenPortrait = !testMode && !!display && display.bounds.height > display.bounds.width
  const portrait = screenPortrait !== (tv.rotation === 90 || tv.rotation === 270)
  const { cols, rows } = layoutGrid(tv.layout)
  const status = displayStatus(display, testMode)
  // The window covers its screen only when it is fullscreen on a TV screen of its own.
  const fullscreen = !testMode && !!display && !display.primary
  const setReleased = (released: boolean) => dispatch({ type: 'tv/update', id: tv.id, patch: { released } })

  const saveMessage = () => {
    if (message !== tv.message) dispatch({ type: 'tv/update', id: tv.id, patch: { message } })
  }

  return (
    <section className="tv-card">
      <header className="tv-card__head">
        <div className="tv-card__title">
          <h3>{tv.name}</h3>
          <span className={`tv-card__status${status.warn ? ' tv-card__status--warn' : ''}`}>{status.text}</span>
        </div>
        <div className="layout-picker" role="group" aria-label="Espaços na TV">
          {LAYOUTS.map((n) => (
            <button
              key={n}
              type="button"
              className="layout-picker__btn"
              aria-label={`${n} ${n === 1 ? 'espaço' : 'espaços'}`}
              aria-pressed={tv.layout === n}
              title={`${n} ${n === 1 ? 'espaço' : 'espaços'}`}
              onClick={() => dispatch({ type: 'tv/setLayout', id: tv.id, layout: n })}
            >
              <LayoutIcon n={n} />
            </button>
          ))}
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
        {tv.slots.map((id, i) => (
          <MiniSlot
            key={i}
            tvId={tv.id}
            index={i}
            championship={id ? (byId.get(id) ?? null) : null}
            championships={championships}
            onThisTv={onThisTv}
            now={now}
          />
        ))}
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
  championship: Championship | null
  championships: Championship[]
  /** Championships already in a slot of this TV. */
  onThisTv: Set<string>
  now: number
}

function MiniSlot({ tvId, index, championship: c, championships, onThisTv, now }: SlotProps) {
  const [over, setOver] = useState(false)
  const assign = (championshipId: string | null) => dispatch({ type: 'tv/assignSlot', tvId, slot: index, championshipId })

  const dropProps = {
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
      // A championship already on this TV is not placed a second time.
      if (!onThisTv.has(id)) assign(id)
    }
  }

  if (!c) {
    // Only the championships not on this TV yet.
    const available = championships.filter((ch) => !onThisTv.has(ch.id))
    return (
      <div className={`mini-slot mini-slot--empty${over ? ' mini-slot--over' : ''}`} data-testid="mini-slot" {...dropProps}>
        <select
          className="select mini-slot__picker"
          aria-label={`Escolher campeonato para o espaço ${index + 1}`}
          value=""
          onChange={(e) => e.target.value && assign(e.target.value)}
        >
          <option value="">{available.length ? 'Escolher campeonato…' : 'Todos os campeonatos já estão nesta TV'}</option>
          {available.map((ch) => (
            <option key={ch.id} value={ch.id}>
              {ch.name} — {roundLabel(ch.round, ch.totalRounds).toLowerCase()}
            </option>
          ))}
        </select>
        <span className="mini-slot__hint">ou arraste um campeonato para cá</span>
      </div>
    )
  }

  return (
    <div
      className={`mini-slot${over ? ' mini-slot--over' : ''}`}
      data-testid="mini-slot"
      style={{ '--c': c.color } as CSSProperties}
      {...dropProps}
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
