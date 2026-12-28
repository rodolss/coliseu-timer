import { useState, type CSSProperties } from 'react'
import type { EventInput } from '@shared/commands'
import { gameOf } from '@shared/game-formats'
import type { AppState, ScheduledEvent } from '@shared/model'
import { eventDates, localDate, localTime, priceLabel } from '@shared/schedule'
import { CANCELLED_LINK } from '@shared/commands'
import { dispatch } from '../api'
import { toast } from '../components/toast'
import { ConfirmDialog, Dialog } from '../components/Dialog'
import { Frame } from '../components/Frame'
import { HelpTip, type HelpItem } from '../components/HelpTip'
import { ChevronIcon, PlusIcon } from '../components/icons'
import { imageSrc } from '../media'
import '../styles/calendar.css'
import { CalendarAgenda } from './CalendarAgenda'
import { FormatPicker } from './FormatPicker'
import { FormBlock, GameTiles, SummaryCard } from './TournamentParts'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const WEEKDAYS_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
/** Tournaments that fit in a day of the month; the rest open beside it. */
const MAX_IN_DAY = 3
/** Weeks always in sight from today on. */
const WEEKS_AHEAD = 3
const CHECKIN_CHOICES = [15, 30, 45, 60]
const REPEAT_HELP: readonly HelpItem[] = [
  ['Uma vez', 'Acontece só na data escolhida.'],
  ['Toda semana', 'Repete no mesmo dia da semana, toda semana.'],
  ['Quinzenal', 'Semana sim, semana não: repete a cada 14 dias, a partir da data escolhida.'],
  ['Mensal', 'Repete no mesmo dia da semana e na mesma posição do mês: se a data for o 1º sábado, será sempre o 1º sábado de cada mês (o 5º vira o último do mês).']
]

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
  /** Which way the month came from: 1 = forward. */
  const [way, setWay] = useState(0)
  const [only, setOnly] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing>(null)

  // As a window, the form takes its place; as a page, it opens over the month.
  if (editing && !page) return <EventForm state={state} editing={editing} onDone={() => setEditing(null)} />

  const thisMonth = month.year === dayOf(today).getFullYear() && month.month === dayOf(today).getMonth()
  const weeks = monthWeeks(month.year, month.month)
  // Near the end of the month, the first weeks of the next one too: what matters is ahead.
  if (thisMonth) {
    while (weeks.length - weeks.findIndex((w) => w.includes(today)) < WEEKS_AHEAD) {
      const last = dayOf(weeks.at(-1)![6]!)
      weeks.push(Array.from({ length: 7 }, (_, i) => localDate(new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1 + i, 12).getTime())))
    }
  }
  const from = localTime(weeks[0]![0]!)
  const to = localTime(weeks[weeks.length - 1]![6]!, '23:59')
  // What happens on each day of the grid, by start time.
  const byDay = new Map<string, ScheduledEvent[]>()
  // How many tournaments of each game are in sight, to choose one.
  const perGame = new Map<string, number>()
  for (const e of state.schedule) {
    for (const date of eventDates(e, from, to)) {
      // That day was cancelled on the live screen.
      if (state.scheduleLinks[`${e.id}@${date}`] === CANCELLED_LINK) continue
      if (e.presetId) perGame.set(e.presetId, (perGame.get(e.presetId) ?? 0) + 1)
      if (!only || e.presetId === only) byDay.set(date, [...(byDay.get(date) ?? []), e])
    }
  }
  const total = [...perGame.values()].reduce((a, b) => a + b, 0)
  const games = state.presets.filter((p) => perGame.has(p.id) || p.id === only)
  for (const list of byDay.values()) list.sort((a, b) => a.startTime.localeCompare(b.startTime))
  const goTo = (by: number, change: Parameters<typeof setMonth>[0]) => {
    setWay(by)
    setPicked(null)
    setMonth(change)
  }
  const shift = (by: number) => goTo(by, ({ year, month: m }) => ({ year: new Date(year, m + by, 1).getFullYear(), month: new Date(year, m + by, 1).getMonth() }))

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
        <button type="button" className="btn" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <div className="cal">
        <div className="cal__main">
        <header className="cal__head">
          <h3 className="cal__month" data-testid="calendar-month">
            {MONTHS[month.month]} <span>{month.year}</span>
          </h3>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Mês anterior" onClick={() => shift(-1)}>
            <ChevronIcon turn="left" />
          </button>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Próximo mês" onClick={() => shift(1)}>
            <ChevronIcon turn="right" />
          </button>
          <button type="button" className="btn btn--sm" disabled={thisMonth} onClick={() => goTo(0, { year: dayOf(today).getFullYear(), month: dayOf(today).getMonth() })}>
            Hoje
          </button>
          {games.length > 0 && (
            <div className="cal__games" role="group" aria-label="Mostrar só um jogo">
              <button type="button" className="cal__game" aria-pressed={only === null} onClick={() => setOnly(null)}>
                Todos <b>{total}</b>
              </button>
              {games.map((p) => (
                <button key={p.id} type="button" className="cal__game" style={{ '--c': p.color } as CSSProperties} aria-pressed={only === p.id} aria-label={`Só ${p.name}: ${perGame.get(p.id) ?? 0}`} title={p.name} onClick={() => setOnly(only === p.id ? null : p.id)}>
                  {p.image ? <img src={imageSrc(p.image)} alt="" /> : p.name}
                  <b>{perGame.get(p.id) ?? 0}</b>
                </button>
              ))}
            </div>
          )}
        </header>

        <div className="cal__weekdays">
          {WEEKDAYS_SHORT.map((d) => (
            <span key={d} className="cal__weekday" data-testid="weekday">
              {d}
            </span>
          ))}
        </div>
        <div key={`${month.year}-${month.month}`} className="cal__grid" role="grid" style={{ '--way': way, gridTemplateRows: weeks.map((w) => (w[6]! < today ? 'minmax(min-content, 0.4fr)' : 'minmax(6.3rem, 1fr)')).join(' ') } as CSSProperties}>
          {weeks.flat().map((date) => {
            const inMonth = dayOf(date).getMonth() === month.month
            const past = date < today
            const events = byDay.get(date) ?? []
            const shown = events.length > MAX_IN_DAY ? events.slice(0, MAX_IN_DAY - 1) : events
            const colour = events.length ? (state.presets.find((p) => p.id === events[0]!.presetId)?.color ?? 'var(--red)') : null
            return (
              <div
                key={date}
                className={`cal__day${inMonth ? '' : ' cal__day--out'}${past ? ' cal__day--past' : ''}${date === today ? ' cal__day--today' : ''}${colour ? ' cal__day--busy' : ''}${date === picked ? ' cal__day--picked' : ''}`}
                style={colour ? ({ '--c': colour } as CSSProperties) : undefined}
                data-testid={`day-${date}`}
                aria-current={date === today ? 'date' : undefined}
              >
                {past ? (
                  <span className="cal__past">
                    <span className="cal__num">{dayOf(date).getDate()}</span>
                  </span>
                ) : (
                  // The whole empty area of a day schedules a tournament there.
                  <button type="button" className="cal__add" aria-label={`Agendar torneio em ${dayName(date)}`} onClick={() => setEditing({ kind: 'new', date })}>
                    <span className="cal__num">
                      {dayOf(date).getDate()}
                      {!inMonth && dayOf(date).getDate() === 1 && <small> {MONTHS[dayOf(date).getMonth()]!.slice(0, 3).toLowerCase()}</small>}
                    </span>
                    <span className="cal__plus" aria-hidden="true">
                      +
                    </span>
                  </button>
                )}
                <div className="cal__events">
                  {shown.map((e) => {
                    const preset = state.presets.find((p) => p.id === e.presetId)
                    return (
                      <button
                        key={e.id}
                        type="button"
                        className={`cal__event${e.featured ? ' cal__event--featured' : ''}`}
                        style={{ '--c': preset?.color ?? 'var(--red)' } as CSSProperties}
                        title={`${e.featured ? 'Destaque · ' : ''}${e.name} · ${preset?.name ?? ''} · ${priceLabel(e.priceCents).toLowerCase()}${e.note ? ` · ${e.note}` : ''}${e.weekly ? ` · ${repeatLabel(e)}` : ''}`}
                        onClick={() => setEditing({ kind: 'edit', event: e })}
                      >
                        <span>
                          {e.featured && '★ '}
                          <time>{e.startTime}</time> {e.name}
                        </span>
                      </button>
                    )
                  })}
                  {shown.length < events.length && (
                    <button type="button" className="cal__more" aria-label={`Ver os ${events.length} torneios de ${dayName(date)}`} onClick={() => setPicked(date)}>
                      mais {events.length - shown.length}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        </div>
        <CalendarAgenda
          state={state}
          now={now}
          preset={only}
          day={picked ? { date: picked, events: byDay.get(picked) ?? [] } : null}
          onDay={setPicked}
          onOpen={(event) => setEditing({ kind: 'edit', event })}
          onNew={() => setEditing({ kind: 'new', date: today })}
        />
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
                <HelpTip topic="Repetição" items={REPEAT_HELP} />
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
