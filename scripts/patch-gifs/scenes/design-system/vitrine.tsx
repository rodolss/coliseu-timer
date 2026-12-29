import { useState, type CSSProperties, type ReactNode } from 'react'
import { Dialog } from '@renderer/components/Dialog'
import { HelpTip } from '@renderer/components/HelpTip'
import { CalendarIcon, GearIcon, LinkIcon, MoreIcon, PencilIcon, PlusIcon, TrashIcon, TrophyIcon, TvIcon } from '@renderer/components/icons'
import { Menu, MenuItem } from '@renderer/components/Menu'
import { toast, Toaster } from '@renderer/components/toast'
import { AgendaItem, NextUp } from '@renderer/panel/CalendarAgenda'
import { PaySwitch } from '@renderer/panel/PaySwitch'
import { PrizeFields } from '@renderer/panel/PrizeFields'
import { SettingsCard, SettingsRow, Stepper } from '@renderer/panel/settings-ui'
import { SignupSwitch } from '@renderer/panel/SignupSwitch'
import { Switch } from '@renderer/panel/TvSettingsDialog'
import '@renderer/styles/panel.css'
import '@renderer/styles/organizer.css'
import '@renderer/styles/calendar.css'
import { NO_PRIZE, type PrizeConfig } from '@shared/prize'
import type { Scene } from '../scene'
import type { ScheduledEvent } from '@shared/model'
import { imageSrc } from '@renderer/media'
import { store } from '../1.10.0/store'
import './vitrine.css'

const COLORS: [string, string[]][] = [
  ['Base', ['--bg', '--bg-app', '--surface-1', '--surface-2', '--surface-3', '--border', '--border-strong']],
  ['Texto', ['--text', '--muted', '--steel', '--faint']],
  ['Marca e estados', ['--red', '--red-soft', '--ok', '--amber', '--orange', '--blue', '--featured']],
  ['Cronômetro', ['--phase-ok', '--phase-warn', '--phase-over', '--ot']]
]
const TEXTS = ['--text-xs', '--text-sm', '--text-md', '--text-lg', '--text-xl', '--text-2xl']
const SPACES = ['--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6']
const PILLS = [['live', 'Rodando'], ['paused', 'Pausado'], ['warn', 'Tempo extra'], ['danger', 'Tempo esgotado'], ['info', 'Check-in'], ['muted', 'Encerrado']]

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="ds__part">
    <h2>{title}</h2>
    {children}
  </section>
)

/** A Friday at 14:00, so that the picture is always the same. */
const NOW = new Date(2026, 11, 4, 14, 0).getTime()

function CalendarPart() {
  const s = store()
  const event = (i: number, over: Partial<ScheduledEvent>): ScheduledEvent => ({ id: `v${i}`, presetId: s.presets[i]!.id, name: 'Standard', date: '2026-12-04', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: 3000, weekly: false, until: null, ...over })
  const [next, ...others] = [event(1, {}), event(0, { name: 'Pré-Release', startTime: '10:00', featured: true, priceCents: 18000 }), event(2, { startTime: '16:00' }), event(3, { name: 'Constructed', startTime: '18:30', priceCents: 0 })]
  const startAt = NOW + 5 * 3600_000
  const color = (e: ScheduledEvent) => ({ '--c': s.presets.find((p) => p.id === e.presetId)!.color }) as CSSProperties
  return (
    <Part title="Calendário">
      <div className="ds__calendar">
        <NextUp state={s} now={NOW} entry={{ key: 'v', event: next!, startAt, checkinAt: startAt - 30 * 60_000, status: 'scheduled', championship: null }} onOpen={() => undefined} />
        <div className="agenda__day">
          <h3>Amanhã</h3>
          {others.map((e) => (
            <AgendaItem key={e.id} state={s} event={e} onOpen={() => undefined} />
          ))}
        </div>
        <div className="ds__days">
          <div className="cal__games">
            <button type="button" className="cal__game" aria-pressed="true">
              Todos <b>4</b>
            </button>
            {s.presets.slice(0, 2).map((p) => (
              <button key={p.id} type="button" className="cal__game" aria-pressed="false" aria-label={p.name}>
                {p.image ? <img src={imageSrc(p.image)} alt="" /> : p.name} <b>1</b>
              </button>
            ))}
          </div>
          {[
            ['4', 'cal__day--today', [next!]],
            ['5', '', others]
          ].map(([num, mod, list]) => (
            <div key={num as string} className={`cal__day cal__day--busy ${mod as string}`} style={color((list as ScheduledEvent[])[0]!)}>
              <span className="cal__past">
                <span className="cal__num">{num as string}</span>
              </span>
              <div className="cal__events">
                {(list as ScheduledEvent[]).map((e) => (
                  <button key={e.id} type="button" className={`cal__event${e.featured ? ' cal__event--featured' : ''}`} style={color(e)}>
                    <span>
                      {e.featured && '★ '}
                      <time>{e.startTime}</time> {e.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Part>
  )
}

function View() {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState('Reais')
  const [on, setOn] = useState(true)
  const [n, setN] = useState(3)
  const [signedUp, setSignedUp] = useState(true)
  const [paid, setPaid] = useState(true)
  const [prize, setPrize] = useState<PrizeConfig>({ ...NO_PRIZE, unit: 'boosters', entry: 20, storePercent: 10, packs: { kinds: [{ name: 'Play Booster', price: 20 }, { name: 'Set Booster', price: 12 }], round: 'up' } })
  return (
    <main className="ds">
      <h1>Design system · ColiseuTCG Timer</h1>
      <Part title="Cores">
        {COLORS.map(([group, names]) => (
          <div key={group} className="ds__colors">
            <strong>{group}</strong>
            {names.map((name) => (
              <span key={name}>
                <i style={{ background: `var(${name})` }} />
                {name}
              </span>
            ))}
          </div>
        ))}
      </Part>
      <Part title="Letras e medidas">
        <div className="ds__row ds__row--base">
          {TEXTS.map((t) => (
            <span key={t} style={{ fontSize: `var(${t})` }}>
              {t.slice(2)}
            </span>
          ))}
          <span style={{ fontFamily: 'var(--font-display)' }}>Título do painel</span>
          <span style={{ fontFamily: 'var(--font-num)' }}>29:00</span>
          <span style={{ fontFamily: 'var(--font-title)', fontWeight: 800 }}>TÍTULO NA TV</span>
        </div>
        <div className="ds__row ds__row--base">
          {SPACES.map((s) => (
            <span key={s} className="ds__space">
              <i style={{ width: `var(${s})` }} />
              {s.slice(2)}
            </span>
          ))}
          {['--radius-xs', '--radius-sm', '--radius-md', '--radius-lg'].map((r) => (
            <span key={r} className="ds__radius" style={{ borderRadius: `var(${r})` }}>
              {r.slice(2)}
            </span>
          ))}
        </div>
      </Part>
      <Part title="Botões">
        <div className="ds__row">
          <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>
            Abrir janela
          </button>
          <button type="button" className="btn" onClick={() => toast('Link do check-in salvo')}>
            Mostrar aviso
          </button>
          <button type="button" className="btn btn--ghost">
            Discreto
          </button>
          <button type="button" className="btn btn--danger">
            Remover
          </button>
          <button type="button" className="btn btn--sm">
            Pequeno
          </button>
          <button type="button" className="btn" disabled>
            Desligado
          </button>
          <button type="button" className="btn btn--icon" aria-label="Remover linha">
            ×
          </button>
          <button type="button" className="btn btn--icon prize-packs__plus" aria-label="Adicionar linha">
            +
          </button>
          <button type="button" className="chip-btn chip-btn--on">
            <TvIcon />
            TV Entrada
          </button>
          <button type="button" className="chip-btn chip-btn--off">
            <TvIcon />
            Fora das TVs
          </button>
          <button type="button" className="chip-btn chip-btn--add">
            <TvIcon />
            Adicionar outro
          </button>
          <button type="button" className="link-btn">
            Mostrar inscritos na TV
          </button>
          <Menu label={<MoreIcon />} ariaLabel="Mais ações">
            {(close) => (
              <>
                <MenuItem icon={<PencilIcon />} onSelect={close}>
                  Editar
                </MenuItem>
                <MenuItem icon={<TrashIcon />} danger onSelect={close}>
                  Remover
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
        <div className="ds__row ds__icons">
          <TvIcon />
          <CalendarIcon />
          <GearIcon />
          <TrophyIcon />
          <LinkIcon />
          <PlusIcon />
          <PencilIcon />
        </div>
      </Part>
      <Part title="Situação">
        <div className="ds__row">
          {PILLS.map(([tone, text]) => (
            <span key={tone} className={`status-pill status-pill--${tone}`}>
              {text}
            </span>
          ))}
        </div>
      </Part>
      <Part title="Campos e escolhas">
        <div className="ds__two">
          <label className="field">
            Nome do torneio
            <input className="input" placeholder="Commander" />
            <span className="field-hint">Aparece no card e nas TVs</span>
          </label>
          <div className="field">
            <span>
              O prêmio é em <HelpTip topic="O prêmio é em" items={[['Reais', 'Cada premiado recebe um valor em reais.'], ['Boosters', 'Cada premiado recebe boosters.']]} />
            </span>
            <div className="segmented" role="radiogroup" aria-label="O prêmio é em">
              {['Reais', 'Boosters', 'Sem prêmio'].map((k) => (
                <button key={k} type="button" role="radio" aria-checked={k === kind} onClick={() => setKind(k)}>
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Switch label="Mostrar o relógio" description="A hora certa no canto da TV" checked={on} onChange={setOn} />
        <ul className="roster__list" aria-label="Inscritos">
          <li className="roster__row">
            <span className="roster__name">Ana Souza</span>
            <SignupSwitch signedUp={signedUp} onChange={setSignedUp} />
            <PaySwitch paid={paid} onChange={setPaid} />
          </li>
        </ul>
        {['', ' setup__link--set'].map((tone) => (
          <div key={tone} className={`setup__link${tone}`}>
            <strong>
              <LinkIcon />
              Link do check-in
            </strong>
            <input className="input" aria-label="Link do check-in" placeholder="Cole o link deste torneio" defaultValue={tone ? 'https://loja.link/commander' : ''} />
            <span>{tone ? 'QR code pronto' : 'Sem QR code'}</span>
          </div>
        ))}
      </Part>
      <Part title="Grupo de ajustes">
        <SettingsCard title="Alarme" hint="O que toca quando a rodada acaba">
          <SettingsRow label="Toques" hint="Quantas vezes o sino toca">
            <Stepper what="toques" value={n} min={1} max={9} format={String} onChange={setN} />
          </SettingsRow>
        </SettingsCard>
      </Part>
      <Part title="Premiação: conta, boosters e tabela de referência">
        <PrizeFields value={prize} onChange={setPrize} players={16} example />
      </Part>
      <Part title="Lista vazia">
        <div className="empty-state">
          <h3>Nenhum campeonato rodando</h3>
          <p>Crie um campeonato para controlar o tempo das rodadas e mostrá-lo nas TVs.</p>
          <div className="empty-state__actions">
            <button type="button" className="btn btn--primary">
              + Novo campeonato
            </button>
          </div>
        </div>
      </Part>
      <CalendarPart />
      {open && (
        <Dialog
          kicker="Magic"
          title="Commander"
          onClose={() => setOpen(false)}
          actions={
            <button type="button" className="btn btn--primary" onClick={() => setOpen(false)}>
              Continuar
            </button>
          }
        >
          <p className="field-hint">Uma ação principal, embaixo à direita.</p>
        </Dialog>
      )}
      <Toaster />
    </main>
  )
}

/** The program's look on one page, with its real components (`npm run design-system`). */
const scene: Scene = { state: store, View }
export default scene
