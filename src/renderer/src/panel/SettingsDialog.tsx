import { useEffect, useState, type ReactNode } from 'react'
import type { AllTvsPatch } from '@shared/commands'
import type { AppState } from '@shared/model'
import { api, dispatch } from '../api'
import { toast } from '../components/toast'
import { Frame } from '../components/Frame'
import { useDisplays, useUpdate } from '../hooks'
import { updateLabel } from '@shared/update'
import { normalizeUrl } from '@shared/commands'
import { storeLayout, storeTables, TABLES_PER_LONG_TABLE, validCapacity } from '@shared/tables'
import { brandLogo } from '../media'
import { HistoryDialog } from './HistoryDialog'
import { Switch } from './TvSettingsDialog'
import { RotationPicker, SavedBadge, SettingsCard } from './settings-ui'
import { QUICK_MESSAGES } from './TvCard'
import { BellIcon, MonitorIcon, StoreIcon, TrophyIcon, TvIcon } from '../components/icons'
import { AlarmSettings } from './AlarmSettings'

type SettingsTab = 'telas' | 'alarmes' | 'loja' | 'torneios' | 'computador'

const TABS: { id: SettingsTab; label: string; hint: string; Icon: () => ReactNode }[] = [
  { id: 'telas', label: 'Telas e TVs', hint: 'Imagem e mensagens', Icon: TvIcon },
  { id: 'alarmes', label: 'Alarmes', hint: 'Som, toques e saídas', Icon: BellIcon },
  { id: 'loja', label: 'Sua loja', hint: 'Nome, logo, check-in e mesas', Icon: StoreIcon },
  { id: 'torneios', label: 'Torneios', hint: 'Histórico e intervalos', Icon: TrophyIcon },
  { id: 'computador', label: 'Computador', hint: 'Mouse e inicialização', Icon: MonitorIcon }
]

/** The value every TV shares, or 'mixed' when they differ. */
function common<T>(values: T[]): T | 'mixed' {
  return values.every((v) => v === values[0]) ? values[0]! : 'mixed'
}

export function SettingsDialog({ state, onClose, page = false }: { state: AppState; onClose: () => void; page?: boolean }) {
  const displays = useDisplays()
  const update = useUpdate()
  const [message, setMessage] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [tab, setTab] = useState<SettingsTab>('telas')
  // This computer's memory, for the Modo leve hint (unknown until the main process answers).
  const [memoryGb, setMemoryGb] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    void api()
      .getSystemInfo()
      .then((info) => {
        if (alive) setMemoryGb(info.totalMemoryGb)
      })
    return () => {
      alive = false
    }
  }, [])
  const [storeName, setStoreName] = useState(state.settings.storeName)
  useEffect(() => setStoreName(state.settings.storeName), [state.settings.storeName])
  const saveStoreName = () => {
    const name = storeName.trim()
    if (!name) return setStoreName(state.settings.storeName)
    if (name !== state.settings.storeName) dispatch({ type: 'settings/update', patch: { storeName: name } })
  }
  const [checkinUrl, setCheckinUrl] = useState(state.settings.checkinUrl)
  useEffect(() => setCheckinUrl(state.settings.checkinUrl), [state.settings.checkinUrl])
  const saveCheckinUrl = () => {
    const url = normalizeUrl(checkinUrl)
    if (url !== state.settings.checkinUrl) dispatch({ type: 'settings/update', patch: { checkinUrl: url } })
    setCheckinUrl(url)
  }
  const pickStoreLogo = async () => {
    const picked = await api().pickMedia('image')
    if (picked) dispatch({ type: 'settings/update', patch: { storeLogo: picked.file } })
  }
  const capacity = state.settings.storeCapacity
  const [capacityDraft, setCapacityDraft] = useState(String(capacity))
  useEffect(() => setCapacityDraft(String(capacity)), [capacity])
  const saveCapacity = () => {
    const typed = validCapacity(capacityDraft.trim() === '' ? Number.NaN : Number(capacityDraft))
    if (typed === null) return setCapacityDraft(String(capacity))
    if (typed !== capacity) dispatch({ type: 'settings/update', patch: { storeCapacity: typed } })
    setCapacityDraft(String(typed))
  }
  const breakMinutes = Math.round(state.settings.roundBreakMs / 60_000)
  const [breakDraft, setBreakDraft] = useState(String(breakMinutes))
  useEffect(() => setBreakDraft(String(breakMinutes)), [breakMinutes])
  const saveBreak = () => {
    const typed = Number(breakDraft)
    if (breakDraft.trim() === '' || !Number.isFinite(typed)) return setBreakDraft(String(breakMinutes))
    const minutes = Math.max(0, Math.min(120, Math.round(typed)))
    if (minutes !== breakMinutes) dispatch({ type: 'settings/update', patch: { roundBreakMs: minutes * 60_000 } })
    setBreakDraft(String(minutes))
  }
  const taskbarOnTv = !state.settings.testMode && (displays ?? []).some((d) => !d.primary && d.taskbar)
  const tvs = state.tvs
  const rotation = common(tvs.map((tv) => tv.rotation))
  const showToday = common(tvs.map((tv) => tv.showToday))
  const showUpcoming = common(tvs.map((tv) => tv.showUpcoming))
  const showFeatured = common(tvs.map((tv) => tv.showFeatured))
  const updateAll = (patch: AllTvsPatch) => dispatch({ type: 'tvs/updateAll', patch })
  const sendToAll = (text: string) => {
    setMessage(text)
    updateAll({ message: text })
    toast(text ? 'Mensagem enviada para todas as TVs' : 'Mensagens tiradas de todas as TVs')
  }

  return (
    <Frame
      variant={page ? 'page' : 'dialog'}
      subtitle="O que vale para todas as TVs, a sua loja, os torneios e este computador. Tudo é salvo na hora."
      title="Configurações"
      kicker="Programa"
      onClose={onClose}
      wide
      className={page ? 'page--settings' : 'dialog--settings'}
      actions={
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Concluído
        </button>
      }
    >
      <SavedBadge saved={[state.settings, state.tvs, state.presets]} />
      <div className={`settings-layout${state.settings.liteMode ? ' settings-layout--still' : ''}`} data-testid="settings">
        <nav className="settings-nav" role="tablist" aria-orientation="vertical" aria-label="Seções das configurações">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="settings-nav__item" onClick={() => setTab(t.id)}>
              <i className="settings-nav__icon">
                <t.Icon />
              </i>
              <strong>{t.label}</strong>
              <span>{t.hint}</span>
            </button>
          ))}
        </nav>
        <div className="settings-pane">
      <section className="settings-section" role="tabpanel" hidden={tab !== 'telas'}>
        <div className="settings-section__head">
          <h3>Todas as TVs</h3>
          <button type="button" className="btn btn--sm" onClick={() => api().identifyDisplays()}>
            Identificar telas
          </button>
        </div>
        <p className="field-hint">
          Cada tela ligada ao computador aparece sozinha como uma TV no painel. Para ajustar uma TV só, use a engrenagem no card dela.
          Aqui você muda todas de uma vez.
        </p>
        {taskbarOnTv && (
          <p className="banner banner--inline">
            A barra de tarefas do Windows aparece por cima de uma TV. No Windows, abra Configurações › Personalização › Barra de
            tarefas › Comportamentos da barra de tarefas e desmarque “Mostrar minha barra de tarefas em todas as telas”.
          </p>
        )}
        {tvs.length === 0 ? (
          <p className="empty-hint__text">Nenhuma TV. Ligue uma tela ao computador: ela aparece sozinha.</p>
        ) : (
          <>
            <SettingsCard title="Imagem" hint={rotation === 'mixed' ? 'Cada TV de um jeito. Escolha uma para igualar.' : 'Gire se a TV estiver em pé ou invertida.'}>
              <RotationPicker label="Girar imagem de todas as TVs" value={rotation === 'mixed' ? null : rotation} onChange={(r) => updateAll({ rotation: r })} />
            </SettingsCard>
            <SettingsCard title="Calendário nas TVs" hint="O que aparece quando não há torneio na tela. Com tudo desligado, fica só a logo e a hora.">
              <Switch label="Torneios de hoje" description="A lista do dia, com o check-in e o QR code." checked={showToday === true} mixed={showToday === 'mixed'} onChange={() => updateAll({ showToday: showToday !== true })} />
              <Switch label="Torneio em destaque" description="O torneio marcado no calendário, em tela cheia." checked={showFeatured === true} mixed={showFeatured === 'mixed'} onChange={() => updateAll({ showFeatured: showFeatured !== true })} />
              <Switch label="Próximos torneios" description="Os torneios dos próximos dias." checked={showUpcoming === true} mixed={showUpcoming === 'mixed'} onChange={() => updateAll({ showUpcoming: showUpcoming !== true })} />
            </SettingsCard>
            <SettingsCard title="Mensagem em todas as TVs" hint="Aparece na barra de baixo de cada tela.">
              <div className="settings-all__message">
                <input
                  className="input form-row__grow"
                  aria-label="Mensagem em todas as TVs"
                  value={message}
                  placeholder="Ex.: Pausa de 10 minutos"
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') sendToAll(message)
                  }}
                />
                <button type="button" className="btn btn--primary" onClick={() => sendToAll(message)}>
                  Enviar para todas
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => sendToAll('')}>
                  Limpar de todas
                </button>
              </div>
              <div className="quick-messages" role="group" aria-label="Mensagens prontas para todas as TVs">
                {QUICK_MESSAGES.map((text) => (
                  <button key={text} type="button" className="quick-chip" onClick={() => sendToAll(text)}>
                    {text}
                  </button>
                ))}
              </div>
            </SettingsCard>
          </>
        )}
      </section>

      <section className="settings-section" role="tabpanel" hidden={tab !== 'alarmes'}>
        <AlarmSettings state={state} />
      </section>

      <section className="settings-section" role="tabpanel" hidden={tab !== 'loja'}>
        <div className="settings-section__head">
          <h3>Sua loja</h3>
        </div>
        <SettingsCard title="Marca" hint="O nome e o logo aparecem nas TVs (faixa de baixo, tela de descanso, calendário) e no topo do painel.">
        {/* The TVs' bottom bar, as it will look. */}
        <div className="bar-preview" aria-hidden="true">
          <img src={brandLogo(state.settings)} alt="" />
          <span>{storeName}</span>
          <time>19:30</time>
        </div>
        <div className="store-brand">
          <img className="store-brand__logo" src={brandLogo(state.settings)} alt="" />
          <div className="store-brand__fields">
            <label className="field">
              Nome da loja
              <input
                className="input"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                onBlur={saveStoreName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveStoreName()
                }}
              />
            </label>
            <div className="store-brand__actions">
              <button type="button" className="btn btn--sm" onClick={() => void pickStoreLogo()}>
                Escolher logo da loja…
              </button>
              {state.settings.storeLogo && (
                <button type="button" className="btn btn--sm btn--ghost" onClick={() => dispatch({ type: 'settings/update', patch: { storeLogo: null } })}>
                  Usar o logo do Coliseu
                </button>
              )}
            </div>
          </div>
        </div>
        </SettingsCard>
        <SettingsCard title="Check-in e mesas">
        {/* A QR code on the TVs while check-in is open, when the tournament has no link of its own. */}
        <label className="field">
          Link padrão do check-in
          <input
            className="input"
            inputMode="url"
            value={checkinUrl}
            placeholder="Ex.: o formulário de inscrição da loja (vira QR code nas TVs durante o check-in)"
            onChange={(e) => setCheckinUrl(e.target.value)}
            onBlur={saveCheckinUrl}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveCheckinUrl()
            }}
          />
        </label>
        {/* No tournament's tables go past the store's last one (asked when a tournament starts). */}
        <label className="field settings-capacity">
          Capacidade da loja (jogadores ao mesmo tempo)
          <input
            className="input"
            type="number"
            min={2}
            max={9999}
            value={capacityDraft}
            onChange={(e) => setCapacityDraft(e.target.value)}
            onBlur={saveCapacity}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveCapacity()
            }}
          />
        </label>
        <p className="field-hint">
          {storeTables(capacity)} mesas de 2 jogadores, em {storeLayout(storeTables(capacity)).length} mesas compridas de {TABLES_PER_LONG_TABLE * 2} lugares
          ({TABLES_PER_LONG_TABLE} de cada lado). Ao começar um torneio, o programa pergunta a primeira mesa e não deixa a última
          passar da mesa {storeTables(capacity)}.
        </p>
        </SettingsCard>
      </section>

      <section className="settings-section" role="tabpanel" hidden={tab !== 'torneios'}>
        <div className="settings-section__head">
          <h3>Torneios</h3>
          <button type="button" className="btn btn--sm" onClick={() => setShowHistory(true)}>
            Histórico de torneios ({state.history.length})
          </button>
        </div>
        <SettingsCard title="Previsão de término" hint="Usa o histórico de torneios encerrados. Sem histórico daquele jogo, soma o tempo da rodada, o limite de tempo extra e este intervalo (resultados e pareamento).">
        <label className="field settings-break">
          Intervalo entre rodadas (min)
          <input
            className="input"
            type="number"
            min={0}
            max={120}
            value={breakDraft}
            onChange={(e) => setBreakDraft(e.target.value)}
            onBlur={saveBreak}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveBreak()
            }}
          />
        </label>
        </SettingsCard>
      </section>

      <section className="settings-section" role="tabpanel" hidden={tab !== 'computador'}>
        <div className="settings-section__head">
          <h3>Meu Computador</h3>
        </div>
        <SettingsCard title="Ao usar o computador">
        <Switch
          label="Iniciar com o Windows"
          description="O programa abre sozinho quando o computador liga, e as TVs voltam a mostrar os timers."
          checked={state.settings.openAtLogin}
          onChange={(openAtLogin) => dispatch({ type: 'settings/update', patch: { openAtLogin } })}
        />
        <Switch
          label="Travar o mouse na tela principal"
          description="O mouse não escapa para as TVs. Também dá para ligar e desligar pelo ícone da bandeja do Windows."
          checked={state.settings.lockMouse}
          onChange={(lockMouse) => dispatch({ type: 'settings/update', patch: { lockMouse } })}
        />
        <Switch
          label="Widget do timer na área de trabalho"
          description="Uma janelinha sempre por cima mostra o tempo dos campeonatos quando o painel está fechado, minimizado ou atrás de outras janelas. Clique nela para abrir o painel; segure e arraste para pôr onde quiser na tela."
          checked={state.settings.showWidget}
          onChange={(showWidget) => dispatch({ type: 'settings/update', patch: { showWidget } })}
        />
        <div className="settings-widget-place">
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            disabled={state.settings.widgetPlace === null}
            onClick={() => dispatch({ type: 'settings/update', patch: { widgetPlace: null } })}
          >
            Voltar o widget para o canto
          </button>
        </div>
        <Switch
          label="Modo leve"
          description={`Desliga as animações de enfeite das TVs (faíscas, luzes e brilhos) para gastar bem menos memória. Os avisos de fim de tempo continuam. Recomendado para computadores com 8 GB ou menos${memoryGb === null ? '.' : `; este tem ${memoryGb} GB.`}`}
          checked={state.settings.liteMode}
          onChange={(liteMode) => dispatch({ type: 'settings/update', patch: { liteMode } })}
        />
        </SettingsCard>
        <details className="settings-advanced">
          <summary>Avançado</summary>
          <Switch
            label="Modo de teste (TVs em janelas)"
            description="Para usar sem TVs ligadas: cada TV abre numa janela comum deste computador."
            checked={state.settings.testMode}
            onChange={(testMode) => dispatch({ type: 'settings/update', patch: { testMode } })}
          />
        </details>
        {/* The program updates itself from GitHub: downloads in the background, installs on close. */}
        {update && <p className="field-hint settings-version">{updateLabel(update)}</p>}
      </section>
        </div>
      </div>
      {showHistory && <HistoryDialog history={state.history} onClose={() => setShowHistory(false)} />}
    </Frame>
  )
}

