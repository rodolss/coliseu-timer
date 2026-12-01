import { useState } from 'react'
import { isPauseAllActive } from '@shared/alarms'
import { formatClock } from '@shared/format'
import { notesFor } from '@shared/patch-notes'
import type { AppState, Championship } from '@shared/model'
import { api, dispatch } from '../api'
import { useAlarms } from '../audio/useAlarms'
import { useAnnouncements } from '../audio/useAnnouncements'
import { useSpeaker } from '../audio/Speaker'
import { useSpeechesAhead } from '../audio/useSpeechesAhead'
import { CalendarIcon, GearIcon, MonitorIcon, PauseIcon, PlayIcon, StackIcon } from '../components/icons'
import { useAppState, useDisplays, useNow, useUpdate } from '../hooks'
import { brandLogo, brandName } from '../media'
import { CalendarDialog } from '../panel/CalendarDialog'
import { ChampionshipDialog } from '../panel/ChampionshipDialog'
import { ChampionshipList } from '../panel/ChampionshipList'
import { PatchNotesDialog } from '../panel/PatchNotesDialog'
import { PresetsDialog } from '../panel/PresetsDialog'
import { SettingsDialog } from '../panel/SettingsDialog'
import { TvBoard } from '../panel/TvBoard'
import { TvSettingsDialog } from '../panel/TvSettingsDialog'
import '../styles/panel.css'

export type PanelDialog =
  | { kind: 'create' }
  | { kind: 'edit'; id: string }
  | { kind: 'presets' }
  | { kind: 'settings' }
  | { kind: 'calendar' }
  | { kind: 'tv'; id: string }
  | null

const NONE: Championship[] = []

export function PanelView() {
  const state = useAppState()
  const now = useNow()
  const displays = useDisplays()
  const update = useUpdate()
  const [dialog, setDialog] = useState<PanelDialog>(null)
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
  // The sentences are made ahead (rounds 1 to 10…), so each is said the moment it happens.
  useSpeechesAhead(state, state?.settings.voiceAnnouncements ?? false)

  if (!state) return <main className="panel panel--loading">Carregando…</main>

  const anyRunning = state.championships.some((c) => c.timer.status === 'running')
  // While anything runs, the big button always pauses (an emergency must never resume timers);
  // it offers to resume only when nothing runs and Pausar tudo left timers paused.
  const resumeMode = !anyRunning && isPauseAllActive(state)
  // First time the program opens after an update: show what is new, once.
  const patchNotes = update && state.settings.lastSeenVersion !== update.current ? notesFor(update.current) : null

  return (
    <main className="panel">
      <header className="panel__header">
        <div className="brand">
          <img className="brand__logo" src={brandLogo(state.settings)} alt={brandName(state.settings)} />
          <div>
            <p className="kicker">Painel de campeonato</p>
            <h1 className="brand__title">{brandName(state.settings)} Timer</h1>
          </div>
        </div>
        <time className="panel__clock">{formatClock(now)}</time>
        <nav className="panel__tools">
          <button type="button" className="btn btn--ghost btn--nav" onClick={() => setDialog({ kind: 'calendar' })}>
            <CalendarIcon />
            Calendário
          </button>
          <button type="button" className="btn btn--ghost btn--nav" onClick={() => setDialog({ kind: 'presets' })}>
            <StackIcon />
            Presets
          </button>
          <button type="button" className="btn btn--ghost btn--nav" onClick={() => setDialog({ kind: 'settings' })}>
            <GearIcon />
            Configurações
          </button>
          <span className="panel__tools-divider" aria-hidden="true" />
          <button
            type="button"
            className={`btn pause-all${resumeMode ? ' pause-all--resume' : ''}`}
            disabled={!resumeMode && !anyRunning}
            onClick={() => dispatch({ type: resumeMode ? 'all/resume' : 'all/pause' })}
          >
            {resumeMode ? <PlayIcon /> : <PauseIcon />}
            {resumeMode ? 'RETOMAR TUDO' : 'PAUSAR TUDO'}
          </button>
        </nav>
      </header>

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

      <div className="panel__body">
        <section className="panel__tvs" aria-label="TVs">
          <header className="section-head">
            <div>
              <p className="kicker">Telas</p>
              <h2 className="section-head__title">TVs conectadas</h2>
            </div>
            <button type="button" className="btn btn--sm" onClick={() => api().identifyDisplays()} title="Mostra um número em cada tela, para saber qual é qual">
              <MonitorIcon />
              Identificar telas
            </button>
          </header>
          <TvBoard
            state={state}
            now={now}
            displays={displays}
            onOpenSettings={() => setDialog({ kind: 'settings' })}
            onTvSettings={(id) => setDialog({ kind: 'tv', id })}
          />
        </section>
        <ChampionshipList
          state={state}
          now={now}
          onCreate={() => setDialog({ kind: 'create' })}
          onEdit={(id) => setDialog({ kind: 'edit', id })}
          alarms={progress}
        />
      </div>
      <PanelDialogs dialog={dialog} state={state} now={now} onClose={() => setDialog(null)} />
      {patchNotes && (
        <PatchNotesDialog
          notes={patchNotes}
          onClose={() => dispatch({ type: 'settings/update', patch: { lastSeenVersion: patchNotes.version } })}
        />
      )}
    </main>
  )
}

function PanelDialogs({ dialog, state, now, onClose }: { dialog: PanelDialog; state: AppState; now: number; onClose: () => void }) {
  if (!dialog) return null
  if (dialog.kind === 'calendar') return <CalendarDialog state={state} now={now} onClose={onClose} />
  if (dialog.kind === 'create') return <ChampionshipDialog mode={{ kind: 'create' }} state={state} onClose={onClose} />
  if (dialog.kind === 'edit') {
    const championship = state.championships.find((c) => c.id === dialog.id)
    return championship ? <ChampionshipDialog mode={{ kind: 'edit', championship }} state={state} onClose={onClose} /> : null
  }
  if (dialog.kind === 'presets') return <PresetsDialog state={state} onClose={onClose} />
  if (dialog.kind === 'tv') return <TvSettingsDialog tvId={dialog.id} state={state} onClose={onClose} />
  return <SettingsDialog state={state} onClose={onClose} />
}
