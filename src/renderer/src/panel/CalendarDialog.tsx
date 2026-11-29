import { useState } from 'react'
import type { EventInput } from '@shared/commands'
import { gameOf } from '@shared/game-formats'
import type { AppState, ScheduledEvent } from '@shared/model'
import { localDate, nextDate, parsePrice, priceLabel } from '@shared/schedule'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { PencilIcon, TrashIcon } from '../components/icons'
import { imageSrc } from '../media'
import { FormatPicker } from './FormatPicker'

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

const dayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}
const shortDate = (date: string) => {
  const d = dayOf(date)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** A money value as it is typed: up to 5 digits, then a comma and up to 2 decimals. */
const MONEY = /^\d{0,5}(,\d{0,2})?$/

/** Cents as the field shows them: 30,00 (no thousands dots, so it still matches MONEY). */
const centsText = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

type Editing = { kind: 'new' } | { kind: 'edit'; event: ScheduledEvent } | null

/**
 * The store's calendar. Each tournament on it shows on idle TVs (airport board), and its
 * championship appears in the list by itself when check-in opens.
 */
export function CalendarDialog({ state, now, onClose }: { state: AppState; now: number; onClose: () => void }) {
  const [editing, setEditing] = useState<Editing>(null)

  if (editing) {
    return <EventForm state={state} now={now} editing={editing} onDone={() => setEditing(null)} />
  }

  const rows = state.schedule
    .map((event) => ({ event, next: nextDate(event, now) }))
    // Next date first; one happening now (no date ahead) goes last. Events that are over are deleted.
    .sort((a, b) => (a.next && b.next ? a.next.localeCompare(b.next) || a.event.startTime.localeCompare(b.event.startTime) : a.next ? -1 : b.next ? 1 : 0))

  return (
    <Dialog
      title="Calendário de torneios"
      kicker="Aparece nas TVs sem timer"
      onClose={onClose}
      wide
      actions={
        <>
          <button type="button" className="btn" onClick={() => setEditing({ kind: 'new' })}>
            + Novo torneio no calendário
          </button>
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Fechar
          </button>
        </>
      }
    >
      <p className="field-hint">
        As TVs sem timer alternam entre os torneios de hoje, os dos próximos 30 dias e a tela do Coliseu. Quando o check-in abre, o
        campeonato aparece sozinho na lista de campeonatos, já configurado.
      </p>
      {rows.length === 0 ? (
        <p className="empty-hint__text">Nenhum torneio no calendário ainda.</p>
      ) : (
        <ul className="calendar">
          {rows.map(({ event, next }) => {
            const preset = state.presets.find((p) => p.id === event.presetId)
            return (
              <li key={event.id} className={`calendar__row${next ? '' : ' calendar__row--now'}`} data-testid="calendar-row">
                <span className="calendar__when">
                  {next ? (
                    <>
                      <strong>{shortDate(next)}</strong> {WEEKDAYS[dayOf(next).getDay()]} · {event.startTime}
                    </>
                  ) : (
                    'Acontecendo agora'
                  )}
                </span>
                <span className="calendar__game">{preset?.image && <img src={imageSrc(preset.image)} alt="" />}</span>
                <span className="calendar__name">
                  <strong data-testid="calendar-name">{event.name}</strong>
                  <small>
                    {event.weekly ? `Toda ${WEEKDAYS[dayOf(event.date).getDay()]}${event.until ? ` até ${shortDate(event.until)}` : ''}` : 'Uma vez'}
                    {' · '}check-in {event.checkinMinutes} min antes{event.priceCents !== null ? ` · ${priceLabel(event.priceCents)!.toLowerCase().replace('r$', 'R$')}` : ''}{event.note ? ` · ${event.note}` : ''}
                  </small>
                </span>
                <span className="calendar__actions">
                  <button type="button" className="btn btn--ghost btn--icon" aria-label={`Editar ${event.name}`} onClick={() => setEditing({ kind: 'edit', event })}>
                    <PencilIcon />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    aria-label={`Excluir ${event.name}`}
                    onClick={() => dispatch({ type: 'schedule/remove', id: event.id })}
                  >
                    <TrashIcon />
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Dialog>
  )
}

function EventForm({ state, now, editing, onDone }: { state: AppState; now: number; editing: Exclude<Editing, null>; onDone: () => void }) {
  const [input, setInput] = useState<EventInput>(() =>
    editing.kind === 'edit'
      ? { ...editing.event }
      : { presetId: state.presets[0]?.id ?? null, name: '', date: localDate(now), startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }
  )
  const [error, setError] = useState('')
  // The fee as typed (30, 30,00); turned into cents when saved.
  const [price, setPrice] = useState(() => (input.priceCents === null ? '' : centsText(input.priceCents)))
  // Typing keeps only a money value (a dot counts as the comma); anything else is ignored.
  const typePrice = (text: string) => {
    const value = text.replace(/\./g, ',')
    if (MONEY.test(value)) setPrice(value)
  }
  // Leaving the field completes the cents: 30 → 30,00, 15,5 → 15,50.
  const completePrice = () => {
    const cents = parsePrice(price)
    if (cents !== null) setPrice(centsText(cents))
  }
  const set = (patch: Partial<EventInput>) => setInput((i) => ({ ...i, ...patch }))
  const preset = state.presets.find((p) => p.id === input.presetId)
  const game = preset ? gameOf(preset) : null

  const save = () => {
    if (!input.name.trim()) return setError('Escolha o formato do torneio.')
    if (!input.date || !input.startTime) return setError('Informe a data e o horário de início.')
    const priceCents = parsePrice(price)
    if (price.trim() && priceCents === null) return setError('Digite o valor da inscrição só com números (ex.: 30 ou 30,00).')
    const event = { ...input, priceCents, until: input.weekly ? input.until : null }
    if (editing.kind === 'edit') dispatch({ type: 'schedule/update', id: editing.event.id, patch: event })
    else dispatch({ type: 'schedule/add', event })
    onDone()
  }

  return (
    <Dialog
      title={editing.kind === 'edit' ? `Editar ${editing.event.name}` : 'Novo torneio no calendário'}
      kicker="Calendário de torneios"
      onClose={onDone}
      wide
      actions={
        <>
          <button type="button" className="btn" onClick={onDone}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={save}>
            Salvar no calendário
          </button>
        </>
      }
    >
      <div className="calendar-form">
        <div className="form-row">
          <label className="field">
            Jogo
            <select className="select" value={input.presetId ?? ''} onChange={(e) => set({ presetId: e.target.value || null, name: '' })}>
              {state.presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <FormatPicker state={state} game={game} value={input.name} onChange={(name) => set({ name })} />
        </div>
        <div className="form-row">
          <label className="field">
            Data
            <input className="input" type="date" value={input.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="field">
            Início
            <input className="input" type="time" value={input.startTime} onChange={(e) => set({ startTime: e.target.value })} />
          </label>
          <label className="field">
            Check-in abre (min antes)
            <input
              className="input"
              type="number"
              min={0}
              max={600}
              value={input.checkinMinutes}
              onChange={(e) => set({ checkinMinutes: Number(e.target.value) })}
            />
          </label>
        </div>
        <div className="form-row">
          <label className="field calendar-form__price">
            Inscrição (R$)
            <span className="money-input">
              <span className="money-input__prefix" aria-hidden="true">
                R$
              </span>
              <input
                className="input"
                aria-label="Inscrição (R$)"
                inputMode="decimal"
                value={price}
                placeholder="30,00 (0 = gratuita)"
                onChange={(e) => typePrice(e.target.value)}
                onBlur={completePrice}
              />
            </span>
          </label>
          <label className="field form-row__grow">
            Observação na TV
            <input className="input" value={input.note} placeholder="Ex.: Premiação em booster" onChange={(e) => set({ note: e.target.value })} />
          </label>
        </div>
        <div className="form-row calendar-form__repeat">
          <label className="check">
            <input type="checkbox" checked={input.weekly} onChange={(e) => set({ weekly: e.target.checked })} />
            Repetir toda semana
          </label>
          {input.weekly && (
            <label className="field">
              Até (opcional)
              <input className="input" type="date" value={input.until ?? ''} onChange={(e) => set({ until: e.target.value || null })} />
            </label>
          )}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
