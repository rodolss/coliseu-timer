import { pendencies } from '@shared/roster'
import { useEffect, useState, type ReactNode } from 'react'
import { isPauseAllActive } from '@shared/alarms'
import { formatClock } from '@shared/format'
import { notesFor } from '@shared/patch-notes'
import type { AppState, Championship } from '@shared/model'
import { assignDisplays, IDENTIFY_MS } from '@shared/displays'
import { boardEntries, localDate } from '@shared/schedule'
import { api, dispatch } from '../api'
import { TvAudio } from '../audio/TvAudio'
import { useAlarms } from '../audio/useAlarms'
import { useDrawSounds } from '../audio/DrawSounds'
import { useAnnouncements } from '../audio/useAnnouncements'
import { useSpeaker } from '../audio/Speaker'
import { useSpeechesAhead } from '../audio/useSpeechesAhead'
import { CalendarIcon, ChartIcon, GearIcon, LiveIcon, MonitorIcon, PauseIcon, PlayIcon, PlusIcon, StackIcon, FlagIcon, TrophyIcon } from '../components/icons'
import { Page } from '../components/Page'
import { toast, Toaster } from '../components/toast'
import { useAppState, useDisplays, useLiveTvs, useNow, useUpdate } from '../hooks'
import { brandLogo, brandName } from '../media'
import { CalendarDialog } from '../panel/CalendarDialog'
import { ChampionshipDialog } from '../panel/ChampionshipDialog'
import { ChampionshipList } from '../panel/ChampionshipList'
import { PendingPage } from '../panel/PendingPage'
import { ReportsPage } from '../panel/ReportsPage'
import { HistoryPage } from '../panel/HistoryPage'
import { PatchNotesDialog } from '../panel/PatchNotesDialog'
import { PresetsDialog } from '../panel/PresetsDialog'
import { SettingsDialog } from '../panel/SettingsDialog'
import { TodayStrip } from '../panel/TodayStrip'
import { TvBoard } from '../panel/TvBoard'
import { TvSettingsDialog } from '../panel/TvSettingsDialog'
import '../styles/panel.css'
import '../styles/organizer.css'

/** The pages of the side menu. */
export type PanelPage = 'live' | 'calendar' | 'models' | 'history' | 'pending' | 'reports' | 'settings'

/** The windows that open over a page. */
export type PanelDialog = { kind: 'create' } | { kind: 'edit'; id: string } | { kind: 'tv'; id: string } | null

const NONE: Championship[] = []

const LONG_DATE = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const formatLongDate = (ms: number): string => {
  const text = LONG_DATE.format(ms)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** One line under the page title: what is going on right now. */
function summary(state: AppState, tvs: number): string {
  const total = state.championships.length
  const running = state.championships.filter((c) => c.timer.status === 'running').length
  const parts = [
    total === 0 ? 'Nenhum campeonato' : `${total} ${total === 1 ? 'campeonato' : 'campeonatos'}`,
    running > 0 ? `${running} em andamento` : null,
    `${tvs} ${tvs === 1 ? 'tela' : 'telas'}`
  ]
  return parts.filter(Boolean).join(' · ')
}

/** Typing in a field must never trigger a shortcut. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/**
 * The organizer screen: a side menu of pages (Ao vivo, Calendário, Modelos, Histórico,
 * Configurações) and the page. Ao vivo is where tournaments are run: what starts today, the
 * championships as cards, and the TVs beside them.
 */
export function PanelView() {
  const state = useAppState()
  const now = useNow()
  const displays = useDisplays()
  const update = useUpdate()
  const [page, setPage] = useState<PanelPage>('live')
  const [dialog, setDialog] = useState<PanelDialog>(null)
  // Identificar: while the screens show their numbers, the same numbers light up on the TVs here.
  const [identifying, setIdentifying] = useState(0)
  useEffect(() => {
    if (!identifying) return
    const timer = window.setTimeout(() => setIdentifying(0), IDENTIFY_MS)
    return () => window.clearTimeout(timer)
  }, [identifying])
  const [notesOpen, setNotesOpen] = useState(false)
  const { blocked, progress } = useAlarms(state?.championships ?? NONE, now, state?.settings.panelAudioDeviceId ?? '', true, {
    ready: state !== null
  })

  // The notebook says every announcement (like it sounds every alarm).
  const speaker = useSpeaker(state?.settings.panelAudioDeviceId ?? '')
  useAnnouncements(state, now, {
    enabled: state?.settings.voiceAnnouncements ?? false,
    audible: () => true,
    progress,
    say: (ssml, volume) => speaker.say(ssml, volume)
  })
  useDrawSounds(state?.championships ?? NONE, now, state?.settings.panelAudioDeviceId ?? '', state?.settings.drawVolume ?? 0)
  // The sentences are made ahead (rounds 1 to 10…), so each is said the moment it happens.
  useSpeechesAhead(state, state?.settings.voiceAnnouncements ?? false)
  // A TV with no live window (no screen, opening, reopening after a crash) is sounded from here.
  const liveTvs = useLiveTvs()
  // The TVs' process crashed and they reopened by themselves (or kept crashing and were left closed).
  useEffect(
    () =>
      api().onNotice((kind) =>
        kind === 'reopened' ? toast('As TVs travaram e foram reabertas.') : toast('As TVs travaram várias vezes. Feche e abra o programa de novo.', 60_000)
      ),
    []
  )

  // N: a new championship, from any page (never while typing, never over another window).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.altKey || e.metaKey || typing(e.target)) return
      if (dialog || document.querySelector('.dialog-backdrop')) return
      e.preventDefault()
      setPage('live')
      setDialog({ kind: 'create' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialog])

  if (!state) return <main className="panel panel--loading">Carregando…</main>

  const anyRunning = state.championships.some((c) => c.timer.status === 'running')
  // While anything runs, the big button always pauses (an emergency must never resume timers);
  // it offers to resume only when nothing runs and Pausar tudo left timers paused.
  const resumeMode = !anyRunning && isPauseAllActive(state)
  // First time the program opens after an update: show what is new, once.
  // The notes of the running version: shown by themselves once after an update, and from the version under the clock.
  const versionNotes = update ? notesFor(update.current) : null
  const patchNotes = versionNotes && (notesOpen || state.settings.lastSeenVersion !== versionNotes.version) ? versionNotes : null
  const today = localDate(now)
  const todayCount = boardEntries(state, now).filter((e) => localDate(e.startAt) === today && e.status !== 'running').length
  const closePage = () => setPage('live')
  // The TVs the panel lists: the computer's own screen does not count when it is hidden.
  const assigned = displays ? assignDisplays(state.tvs, displays) : null
  const visibleTvs = state.tvs.filter((tv) => !(state.settings.hideMainTv && assigned?.get(tv.id)?.primary)).length

  const nav: { id: PanelPage; label: string; icon: ReactNode; badge?: number }[] = [
    { id: 'live', label: 'Ao vivo', icon: <LiveIcon />, badge: state.championships.length || undefined },
    { id: 'calendar', label: 'Calendário', icon: <CalendarIcon />, badge: todayCount || undefined },
    { id: 'models', label: 'Modelos', icon: <StackIcon /> },
    { id: 'history', label: 'Histórico', icon: <ChartIcon /> },
    { id: 'pending', label: 'Pendências', icon: <FlagIcon />, badge: pendencies(state, now).length || undefined },
    { id: 'reports', label: 'Relatórios', icon: <TrophyIcon /> },
    { id: 'settings', label: 'Configurações', icon: <GearIcon /> }
  ]

  return (
    <div className="panel">
      <aside className="rail" aria-label="Menu principal">
        <div className="rail__brand">
          <img className="rail__logo" src={brandLogo(state.settings)} alt={brandName(state.settings)} />
          <div>
            <strong className="rail__name">{brandName(state.settings)}</strong>
            <span className="rail__product">Timer</span>
          </div>
        </div>
        <nav className="rail__nav" aria-label="Páginas">
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rail__item${page === item.id ? ' rail__item--current' : ''}`}
              aria-current={page === item.id ? 'page' : undefined}
              onClick={() => setPage(item.id)}
            >
              {item.icon}
              <span className="rail__label">{item.label}</span>
              {item.badge !== undefined && <span className="rail__badge">{item.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="rail__foot">
          <time className="rail__clock">{formatClock(now)}</time>
          <span className="rail__date">{formatLongDate(now)}</span>
          {update &&
            (versionNotes ? (
              <button type="button" className="rail__version rail__version--notes" aria-label={`Novidades da versão ${update.current}`} title="Ver as novidades desta versão" onClick={() => setNotesOpen(true)}>
                Versão {update.current}
                <span className="rail__notes">Novidades</span>
              </button>
            ) : (
              <span className="rail__version">Versão {update.current}</span>
            ))}
        </div>
      </aside>

      <main className="stage">
        {/* A new version was downloaded: it installs when the program closes, or now if asked. */}
        {update?.status.kind === 'ready' && (
          <p className="banner banner--update" role="status">
            <span>Nova versão {update.status.version} pronta. Ela instala sozinha quando o programa for fechado.</span>
            <button type="button" className="btn btn--sm btn--primary" onClick={() => api().installUpdate()}>
              Reiniciar agora
            </button>
          </p>
        )}

        {blocked && (
          <p className="banner" role="alert">
            O som foi bloqueado. Clique na tela para liberar.
          </p>
        )}

        {page === 'live' && (
          <Page
            title="Ao vivo"
            subtitle={summary(state, visibleTvs)}
            className="page--live"
            actions={
              <>
                <button type="button" className="btn btn--primary" title="Novo campeonato (atalho: N)" onClick={() => setDialog({ kind: 'create' })}>
                  <PlusIcon />
                  Novo campeonato
                </button>
                <button
                  type="button"
                  className={`btn pause-all${resumeMode ? ' pause-all--resume' : ''}`}
                  disabled={!resumeMode && !anyRunning}
                  title={resumeMode ? 'Retomar os timers pausados por Pausar tudo' : 'Pausar todos os timers de uma vez'}
                  onClick={() => dispatch({ type: resumeMode ? 'all/resume' : 'all/pause' })}
                >
                  {resumeMode ? <PlayIcon /> : <PauseIcon />}
                  {resumeMode ? 'RETOMAR TUDO' : 'PAUSAR TUDO'}
                </button>
              </>
            }
          >
            <div className="live">
              <div className="live__main">
                <TodayStrip state={state} now={now} onOpenCalendar={() => setPage('calendar')} />
                <ChampionshipList
                  state={state}
                  now={now}
                  onCreate={() => setDialog({ kind: 'create' })}
                  onEdit={(id) => setDialog({ kind: 'edit', id })}
                  onCalendar={() => setPage('calendar')}
                  alarms={progress}
                  displays={displays}
                />
              </div>
              <aside className="live__side" aria-label="TVs">
                <header className="section-head">
                  <h2 className="section-head__title">
                    Telas <span className="section-head__count">{visibleTvs}</span>
                  </h2>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => {
                      api().identifyDisplays()
                      setIdentifying((n) => n + 1)
                    }}
                    title="Mostra um número grande em cada tela, para saber qual é qual (o mesmo número aparece em cada TV aqui)"
                  >
                    <MonitorIcon />
                    Identificar
                  </button>
                </header>
                <TvBoard
                  state={state}
                  now={now}
                  displays={displays}
                  onOpenSettings={() => setPage('settings')}
                  onTvSettings={(id) => setDialog({ kind: 'tv', id })}
                  identifying={identifying > 0}
                />
              </aside>
            </div>
          </Page>
        )}
        {page === 'calendar' && <CalendarDialog page state={state} now={now} onClose={closePage} />}
        {page === 'models' && <PresetsDialog page state={state} onClose={closePage} />}
        {page === 'history' && <HistoryPage state={state} now={now} />}
        {page === 'pending' && <PendingPage state={state} now={now} />}
        {page === 'reports' && <ReportsPage state={state} now={now} />}
        {page === 'settings' && <SettingsDialog page state={state} onClose={closePage} />}
      </main>

      <PanelDialogs dialog={dialog} state={state} onClose={() => setDialog(null)} />
      {patchNotes && (
        <PatchNotesDialog
          notes={patchNotes}
          onClose={() => {
            setNotesOpen(false)
            if (state.settings.lastSeenVersion !== patchNotes.version) dispatch({ type: 'settings/update', patch: { lastSeenVersion: patchNotes.version } })
          }}
        />
      )}
      <Toaster />
      {liveTvs && state.tvs.filter((tv) => !liveTvs.has(tv.id)).map((tv) => <TvAudio key={tv.id} state={state} tv={tv} now={now} />)}
    </div>
  )
}

function PanelDialogs({ dialog, state, onClose }: { dialog: PanelDialog; state: AppState; onClose: () => void }) {
  if (!dialog) return null
  if (dialog.kind === 'create') return <ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={onClose} />
  if (dialog.kind === 'edit') {
    const championship = state.championships.find((c) => c.id === dialog.id)
    return championship ? <ChampionshipDialog mode={{ kind: 'edit', championship }} state={state} onClose={onClose} /> : null
  }
  return <TvSettingsDialog tvId={dialog.id} state={state} onClose={onClose} />
}
