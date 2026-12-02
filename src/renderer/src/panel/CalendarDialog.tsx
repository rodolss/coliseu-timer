import { useState, type CSSProperties } from 'react'
import type { EventInput } from '@shared/commands'
import { gameOf } from '@shared/game-formats'
import type { AppState, ScheduledEvent } from '@shared/model'
import { eventDates, localDate, localTime, priceLabel } from '@shared/schedule'
import { dispatch } from '../api'
import { toast } from '../components/toast'
import { ConfirmDialog, Dialog } from '../components/Dialog'
import { Frame } from '../components/Frame'
import { PlusIcon } from '../components/icons'
import { imageSrc } from '../media'
import { FormatPicker } from './FormatPicker'
import { FormBlock, GameTiles, SummaryCard } from './TournamentParts'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const WEEKDAYS_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const CHECKIN_CHOICES = [15, 30, 45, 60]

const dayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}
const shortDate = (date: string) => {
  const d = dayOf(date)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}
/** sexta, 04/12 */
/** What a repeating event says about itself: "toda sábado", "a cada 2 semanas, sábado", "todo 1º sábado do mês". */
function repeatLabel(e: { date: string; repeat?: 'weekly' | 'biweekly' | 'monthly' }): string {
  const day = WEEKDAYS[dayOf(e.date).getDay()]!
  if (e.repeat === 'biweekly') return `a cada 2 semanas (${day})`
  if (e.repeat === 'monthly') {
    const n = Math.ceil(dayOf(e.date).getDate() / 7)
    return n >= 5 ? `todo último ${day} do mês` : `todo ${n}º ${day} do mês`
  }
  return `toda ${day}`
}
const dayName = (date: string) => `${WEEKDAYS[dayOf(date).getDay()]}, ${shortDate(date)}`

/** Most digits the fee takes (99.999,99). */
const MAX_DIGITS = 7

/** Cents as the field shows them, like a bank app: 0,03 · 30,00 · 1.250,00. */
const centsText = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Bank-app typing: only the digits count, read as cents, so each new digit comes in from the
 * right (3 → 0,03, 30 → 0,30, 3000 → 30,00) and erasing drops the last one. No digits = free;
 * more digits than fit = the keystroke is ignored.
 */
function centsFromTyping(text: string): { cents: number | null } | null {
  const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  if (digits.length > MAX_DIGITS) return null
  return { cents: digits ? Number(digits) : null }
}

type Editing = { kind: 'new'; date: string } | { kind: 'edit'; event: ScheduledEvent } | null

/** The weeks shown for a month: Sunday to Saturday, from the week of the 1st to the week of the last day. */
function monthWeeks(year: number, month: number): string[][] {
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay(), 12)
  const last = new Date(year, month + 1, 0)
  const weeks: string[][] = []
  const cursor = new Date(start)
  while (cursor <= last || weeks.length === 0 || weeks[weeks.length - 1]!.length < 7) {
    if (weeks.length === 0 || weeks[weeks.length - 1]!.length === 7) {
      if (cursor > last) break
      weeks.push([])
    }
    weeks[weeks.length - 1]!.push(localDate(cursor.getTime()))
    cursor.setDate(cursor.getDate() + 1)
  }
  return weeks
}

/**
 * The store's calendar, as a month: tournaments sit on their days (weekly ones on every week).
 * Click a day to schedule one there, click a tournament to change it. Each one shows on idle TVs
 * (airport board), and its championship appears in the list by itself when check-in opens.
 */
export function CalendarDialog({ state, now, onClose, page = false }: { state: AppState; now: number; onClose: () => void; page?: boolean }) {
  const today = localDate(now)
  const [month, setMonth] = useState(() => ({ year: dayOf(today).getFullYear(), month: dayOf(today).getMonth() }))
  const [editing, setEditing] = useState<Editing>(null)

  // As a window, the form takes its place; as a page, it opens over the month.
  if (editing && !page) return <EventForm state={state} editing={editing} onDone={() => setEditing(null)} />

  const weeks = monthWeeks(month.year, month.month)
  const from = localTime(weeks[0]![0]!)
  const to = localTime(weeks[weeks.length - 1]![6]!, '23:59')
  // What happens on each day of the grid, by start time.
  const byDay = new Map<string, ScheduledEvent[]>()
  for (const e of state.schedule) {
    for (const date of eventDates(e, from, to)) byDay.set(date, [...(byDay.get(date) ?? []), e])
  }
  for (const list of byDay.values()) list.sort((a, b) => a.startTime.localeCompare(b.startTime))
  const shift = (by: number) => setMonth(({ year, month: m }) => ({ year: new Date(year, m + by, 1).getFullYear(), month: new Date(year, m + by, 1).getMonth() }))
  const thisMonth = month.year === dayOf(today).getFullYear() && month.month === dayOf(today).getMonth()

  return (
    <Frame
      variant={page ? 'page' : 'dialog'}
      title={page ? 'Calendário' : 'Calendário de torneios'}
      kicker="Aparece nas TVs sem timer"
      subtitle="Os torneios agendados aparecem nas TVs sem timer e viram campeonatos sozinhos quando o check-in abre."
      onClose={onClose}
      xl
      className={page ? 'page--calendar' : undefined}
      pageActions={
        <button type="button" className="btn btn--primary" onClick={() => setEditing({ kind: 'new', date: today })}>
          <PlusIcon />
          Novo torneio
        </button>
      }
      actions={
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <div className="cal">
        <header className="cal__head">
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Mês anterior" onClick={() => shift(-1)}>
            ‹
          </button>
          <h3 className="cal__month" data-testid="calendar-month">
            {MONTHS[month.month]} {month.year}
          </h3>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Próximo mês" onClick={() => shift(1)}>
            ›
          </button>
          <button type="button" className="btn btn--sm" disabled={thisMonth} onClick={() => setMonth({ year: dayOf(today).getFullYear(), month: dayOf(today).getMonth() })}>
            Hoje
          </button>
          <span className="cal__hint">Clique num dia para agendar · clique num torneio para editar</span>
        </header>

        <div className="cal__grid" role="grid">
          {WEEKDAYS_SHORT.map((d) => (
            <span key={d} className="cal__weekday" data-testid="weekday">
              {d}
            </span>
          ))}
          {weeks.flat().map((date) => {
            const inMonth = dayOf(date).getMonth() === month.month
            const past = date < today
            const events = byDay.get(date) ?? []
            return (
              <div
                key={date}
                className={`cal__day${inMonth ? '' : ' cal__day--out'}${past ? ' cal__day--past' : ''}${date === today ? ' cal__day--today' : ''}`}
                data-testid={`day-${date}`}
                aria-current={date === today ? 'date' : undefined}
              >
                {past ? (
                  <span className="cal__num">{dayOf(date).getDate()}</span>
                ) : (
                  // The whole empty area of a day schedules a tournament there.
                  <button type="button" className="cal__add" aria-label={`Agendar torneio em ${dayName(date)}`} onClick={() => setEditing({ kind: 'new', date })}>
                    <span className="cal__num">{dayOf(date).getDate()}</span>
                    <span className="cal__plus" aria-hidden="true">
                      +
                    </span>
                  </button>
                )}
                <div className="cal__events">
                  {events.map((e) => {
                    const preset = state.presets.find((p) => p.id === e.presetId)
                    return (
                      <button
                        key={e.id}
                        type="button"
                        className={`cal__event${e.featured ? ' cal__event--featured' : ''}`}
                        style={{ '--c': preset?.color ?? '#e10600' } as CSSProperties}
                        title={`${e.featured ? 'Destaque · ' : ''}${e.name} · ${preset?.name ?? ''} · ${priceLabel(e.priceCents).toLowerCase()}${e.note ? ` · ${e.note}` : ''}${e.weekly ? ` · ${repeatLabel(e)}` : ''}`}
                        onClick={() => setEditing({ kind: 'edit', event: e })}
                      >
                        {preset?.image && <img src={imageSrc(preset.image)} alt="" />}
                        <span>
                          {e.featured && '★ '}
                          {e.startTime} {e.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {editing && page && <EventForm state={state} editing={editing} onDone={() => setEditing(null)} />}
    </Frame>
  )
}

function EventForm({ state, editing, onDone }: { state: AppState; editing: Exclude<Editing, null>; onDone: () => void }) {
  const [input, setInput] = useState<EventInput>(() =>
    editing.kind === 'edit'
      ? { ...editing.event }
      : { presetId: state.presets[0]?.id ?? null, name: '', date: editing.date, startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null, featured: false, checkinUrl: '' }
  )
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (patch: Partial<EventInput>) => setInput((i) => ({ ...i, ...patch }))
  const preset = state.presets.find((p) => p.id === input.presetId)
  const game = preset ? gameOf(preset) : null
  // The fee is kept in cents; the field always shows it as money (bank-app typing).
  const typePrice = (text: string) => {
    const typed = centsFromTyping(text)
    if (typed) set({ priceCents: typed.cents })
  }

  const save = () => {
    if (!input.name.trim()) return setError('Escolha o formato do torneio.')
    if (!input.date || !input.startTime) return setError('Informe a data e o horário de início.')
    const event = { ...input, until: input.weekly ? input.until : null }
    if (editing.kind === 'edit') dispatch({ type: 'schedule/update', id: editing.event.id, patch: event })
    else dispatch({ type: 'schedule/add', event })
    toast(editing.kind === 'edit' ? 'Torneio do calendário atualizado' : 'Torneio salvo no calendário')
    onDone()
  }

  return (
    <Dialog
      title={editing.kind === 'edit' ? `Editar ${editing.event.name}` : 'Novo torneio'}
      kicker={input.date ? `Calendário · ${dayName(input.date)}` : 'Calendário'}
      onClose={onDone}
      wide
      className="dialog--form"
      actions={
        <>
          {editing.kind === 'edit' && (
            <button type="button" className="btn btn--danger-quiet cal-form__delete" onClick={() => setConfirmDelete(true)}>
              Excluir torneio
            </button>
          )}
          <button type="button" className="btn" onClick={onDone}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={save}>
            Salvar no calendário
          </button>
        </>
      }
    >
      <form className="tform" onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="tform__main">
          {editing.kind === 'edit' && editing.event.weekly && (
            <p className="banner banner--inline">Repete {repeatLabel(editing.event)}: as alterações valem para todas as {editing.event.repeat ? 'datas' : 'semanas'}.</p>
          )}

          <FormBlock step={1} title="Jogo e formato">
            <GameTiles presets={state.presets} value={input.presetId} onPick={(presetId) => set({ presetId, name: '' })} />
            <FormatPicker state={state} game={game} value={input.name} onChange={(name) => set({ name })} />
          </FormBlock>

          <FormBlock step={2} title="Quando">
            <div className="form-row">
              <label className="field">
                Data
                <input className="input" type="date" value={input.date} onChange={(e) => set({ date: e.target.value })} />
              </label>
              <label className="field">
                Início
                <input className="input" type="time" value={input.startTime} onChange={(e) => set({ startTime: e.target.value })} />
              </label>
            </div>
            <div className="field">
              <span className="field__label-row">
                Repetição
                <span className="info-tip">
                  <button type="button" className="info-tip__btn" aria-label="Sobre as opções de repetição">
                    i
                  </button>
                  <span className="info-tip__box" role="tooltip">
                    <strong>Uma vez</strong> acontece só na data escolhida.
                    <strong>Toda semana</strong> repete no mesmo dia da semana, toda semana.
                    <strong>Quinzenal</strong> semana sim, semana não: repete a cada 14 dias, a partir da data escolhida.
                    <strong>Mensal</strong> repete no mesmo dia da semana e na mesma posição do mês: se a data for o 1º sábado, será sempre o 1º sábado de cada mês (o 5º vira o último do mês).
                  </span>
                </span>
              </span>
              <div className="cal-form__repeat">
                <div className="segmented" role="radiogroup" aria-label="Repetição">
                  <button type="button" role="radio" aria-checked={!input.weekly} onClick={() => set({ weekly: false, repeat: undefined })}>
                    Uma vez
                  </button>
                  {/* A repeating tournament is never featured. */}
                  <button type="button" role="radio" aria-checked={input.weekly && !input.repeat} onClick={() => set({ weekly: true, repeat: undefined, featured: false, checkinUrl: '' })}>
                    Toda semana
                  </button>
                  <button type="button" role="radio" aria-checked={input.repeat === 'biweekly'} onClick={() => set({ weekly: true, repeat: 'biweekly', featured: false, checkinUrl: '' })}>
                    Quinzenal
                  </button>
                  <button type="button" role="radio" aria-checked={input.repeat === 'monthly'} onClick={() => set({ weekly: true, repeat: 'monthly', featured: false, checkinUrl: '' })}>
                    Mensal
                  </button>
                </div>
                {input.weekly ? (
                  <label className="field cal-form__until">
                    Até (opcional)
                    <input className="input" type="date" value={input.until ?? ''} onChange={(e) => set({ until: e.target.value || null })} />
                  </label>
                ) : (
                  // A big one-off tournament can stand out on the TVs.
                  <button
                    type="button"
                    className={`feature-toggle${input.featured ? ' feature-toggle--on' : ''}`}
                    aria-pressed={!!input.featured}
                    title="Fica destacado no telão (Hoje e Próximos dias)"
                    onClick={() => set({ featured: !input.featured })}
                  >
                    ★ Torneio em destaque
                  </button>
                )}
              </div>
            </div>
            <div className="field">
              <span>Check-in abre antes do início</span>
              <div className="cal-form__checkin">
                <div className="segmented" role="radiogroup" aria-label="Check-in">
                  {CHECKIN_CHOICES.map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={input.checkinMinutes === m} onClick={() => set({ checkinMinutes: m })}>
                      {m} min
                    </button>
                  ))}
                </div>
                <input
                  className="input cal-form__minutes"
                  type="number"
                  min={0}
                  max={600}
                  aria-label="Check-in abre (min antes)"
                  value={input.checkinMinutes}
                  onChange={(e) => set({ checkinMinutes: Number(e.target.value) })}
                />
              </div>
            </div>
          </FormBlock>

          <FormBlock step={3} title="Inscrição e avisos">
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
                    inputMode="numeric"
                    value={input.priceCents === null ? '' : centsText(input.priceCents)}
                    placeholder="vazio = gratuita"
                    onChange={(e) => typePrice(e.target.value)}
                  />
                </span>
              </label>
              <label className="field form-row__grow">
                Observação na TV
                <input className="input" value={input.note} placeholder="Ex.: Premiação em booster" onChange={(e) => set({ note: e.target.value })} />
              </label>
            </div>
            {/* Players scan it on the TVs while check-in is open. A weekly tournament has none here:
                each week gets its own link on its championship, in the list. */}
            {!input.weekly && (
            <label className="field">
              Link do check-in (QR code na TV)
              <input
                className="input"
                inputMode="url"
                value={input.checkinUrl ?? ''}
                placeholder={state.settings.checkinUrl ? `vazio = link padrão da loja (${state.settings.checkinUrl})` : 'Ex.: forms.gle/… ou o link de inscrição do torneio'}
                onChange={(e) => set({ checkinUrl: e.target.value })}
              />
            </label>
            )}
          </FormBlock>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <SummaryCard
          preset={preset}
          title={input.name}
          rows={[
            { label: 'Quando', value: input.date ? `${dayName(input.date)} às ${input.startTime}` : 'Escolha a data' },
            { label: 'Repete', value: input.weekly ? repeatLabel(input) : 'Uma vez' },
            { label: 'Check-in', value: input.checkinMinutes > 0 ? `abre ${input.checkinMinutes} min antes` : 'abre na hora' },
            { label: 'Inscrição', value: priceLabel(input.priceCents) }
          ]}
        />
        <button type="submit" hidden />
      </form>

      {confirmDelete && editing.kind === 'edit' && (
        <ConfirmDialog
          title={`Excluir ${editing.event.name} do calendário?`}
          confirmLabel="Excluir"
          danger
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            dispatch({ type: 'schedule/remove', id: editing.event.id })
            toast('Torneio excluído do calendário')
            onDone()
          }}
        >
          {editing.event.weekly
            ? `Todas as ${editing.event.repeat ? 'datas' : 'semanas'} deste torneio saem do calendário e das TVs.`
            : 'Ele sai do calendário e das TVs.'}
        </ConfirmDialog>
      )}
    </Dialog>
  )
}
