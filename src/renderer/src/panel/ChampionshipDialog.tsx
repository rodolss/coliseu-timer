import { useState } from 'react'
import { championshipInputFromPreset, type ChampionshipInput, type PresetInput } from '@shared/commands'
import { effectiveRule, gameOf } from '@shared/game-formats'
import type { AppState, Championship, TimerConfig } from '@shared/model'
import { DEFAULT_COLOR } from '@shared/palette'
import { NO_PRIZE } from '@shared/prize'
import { swissRounds, validPlayers } from '@shared/swiss'
import { validFirstTable } from '@shared/tables'
import {
  DEFAULT_ALARM_PLAYS_FINAL,
  DEFAULT_ALARM_PLAYS_TIME_UP,
  DEFAULT_FINAL_MESSAGE,
  DEFAULT_OVERTIME_MS,
  DEFAULT_SOUND,
  timingFromRule
} from '@shared/persistence'
import { dispatch } from '../api'
import { toast } from '../components/toast'
import { Dialog } from '../components/Dialog'
import { FormatPicker } from './FormatPicker'
import { TimerConfigFields } from './TimerConfigFields'
import { FormBlock, GameTiles, minutesLabel, SummaryCard } from './TournamentParts'

export type ChampionshipDialogMode = { kind: 'create' } | { kind: 'edit'; championship: Championship }

interface Props {
  mode: ChampionshipDialogMode
  state: AppState
  onClose: () => void
}

const BLANK: ChampionshipInput = {
  presetId: null,
  name: '',
  color: DEFAULT_COLOR,
  image: null,
  round: 1,
  durationMs: 50 * 60000,
  overtimeEnabled: true,
  overtimeDurationMs: DEFAULT_OVERTIME_MS,
  totalRounds: 4,
  endMessage: 'TEMPO ENCERRADO',
  finalMessage: DEFAULT_FINAL_MESSAGE,
  alarmPlaysTimeUp: DEFAULT_ALARM_PLAYS_TIME_UP,
  alarmPlaysFinal: DEFAULT_ALARM_PLAYS_FINAL,
  sound: DEFAULT_SOUND,
  volume: 1,
  prize: NO_PRIZE
}

function initialInput(mode: ChampionshipDialogMode, state: AppState): ChampionshipInput {
  if (mode.kind === 'edit') {
    const c = mode.championship
    return {
      presetId: c.presetId,
      name: c.name,
      color: c.color,
      image: c.image,
      round: c.round,
      durationMs: c.durationMs,
      overtimeEnabled: c.overtimeEnabled,
      overtimeDurationMs: c.overtimeDurationMs,
      totalRounds: c.totalRounds,
      endMessage: c.endMessage,
      finalMessage: c.finalMessage,
      alarmPlaysTimeUp: c.alarmPlaysTimeUp,
      alarmPlaysFinal: c.alarmPlaysFinal,
      sound: c.sound,
      volume: c.volume,
      players: c.players,
      firstTable: c.firstTable,
      prize: c.prize
    }
  }
  const first = state.presets[0]
  // The title is the tournament format, picked below; the game comes from the preset.
  return first
    ? { ...championshipInputFromPreset(first), name: '' }
    : { ...BLANK, alarmPlaysTimeUp: state.settings.alarmPlaysTimeUp, alarmPlaysFinal: state.settings.alarmPlaysFinal }
}

function toPresetInput(input: ChampionshipInput): PresetInput {
  const { presetId: _presetId, round: _round, players: _players, firstTable: _firstTable, ...preset } = input
  return preset
}

/** "50 min por rodada · tempo extra até 10 min · 4 rodadas": the timings in one line. */
function timingLine(input: ChampionshipInput): string {
  const extra = input.overtimeEnabled ? `tempo extra até ${minutesLabel(input.overtimeDurationMs)}` : 'sem limite de tempo extra'
  return `${minutesLabel(input.durationMs)} por rodada · ${extra} · ${input.totalRounds} ${input.totalRounds === 1 ? 'rodada' : 'rodadas'}`
}

export function ChampionshipDialog({ mode, state, onClose }: Props) {
  const [input, setInput] = useState<ChampionshipInput>(() => initialInput(mode, state))
  const [saveAsPreset, setSaveAsPreset] = useState(false)
  const [error, setError] = useState('')
  // The timings are summarised and only open when the operator asks (or something is wrong with them).
  const [adjusting, setAdjusting] = useState(false)
  const creating = mode.kind === 'create'
  const set = (patch: Partial<ChampionshipInput>) => setInput((current) => ({ ...current, ...patch }))

  const choosePreset = (id: string) => {
    const preset = state.presets.find((p) => p.id === id)
    setInput(preset ? { ...championshipInputFromPreset(preset), name: '' } : { ...input, presetId: null })
  }

  const game = gameOf(state.presets.find((p) => p.id === input.presetId) ?? { image: input.image, name: '' })

  /** An official format brings its round time, overtime and extra-turns message (see format-rules.ts). */
  const chooseFormat = (name: string) => {
    const rule = effectiveRule(state, game, name)
    setError('')
    set(rule ? { name, ...timingFromRule(rule) } : { name })
  }

  const submit = () => {
    if (input.durationMs <= 0) {
      setError('Defina uma duração maior que zero.')
      setAdjusting(true)
      return
    }
    const presetName = state.presets.find((p) => p.id === input.presetId)?.name
    const format = input.name.trim()
    const final = { ...input, name: format || presetName || 'Campeonato' }
    if (mode.kind === 'create') dispatch({ type: 'championship/create', input: final })
    else dispatch({ type: 'championship/update', id: mode.championship.id, patch: final })
    toast(mode.kind === 'create' ? `Campeonato ${final.name} criado` : 'Alterações salvas')
    if (saveAsPreset) {
      // A preset is named after its game; the format goes with it ("POKEMON Expanded").
      const name = presetName && format && format !== presetName ? `${presetName} ${format}` : final.name
      dispatch({ type: 'preset/create', input: { ...toPresetInput(final), name } })
    }
    onClose()
  }

  return (
    <Dialog
      title={creating ? 'Novo campeonato' : `Editar ${mode.championship.name}`}
      kicker={creating ? 'Campeonato' : 'Editar'}
      onClose={onClose}
      wide
      className="dialog--form"
      actions={
        <>
          <label className="check dialog__actions-left">
            <input type="checkbox" checked={saveAsPreset} onChange={(e) => setSaveAsPreset(e.target.checked)} />
            Salvar também como novo modelo
          </label>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={submit}>
            {creating ? 'Criar campeonato' : 'Salvar alterações'}
          </button>
        </>
      }
    >
      <form
        className="tform"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="tform__main">
          <FormBlock step={1} title={creating ? 'Jogo e formato' : 'Formato'}>
            {creating && <GameTiles presets={state.presets} value={input.presetId} onPick={choosePreset} blank />}
            <FormatPicker state={state} game={game} value={input.name} onChange={chooseFormat} />
          </FormBlock>

          <FormBlock
            step={2}
            title="Tempo"
            action={
              <button type="button" className="btn btn--sm btn--ghost" aria-expanded={adjusting} onClick={() => setAdjusting((open) => !open)}>
                {adjusting ? 'Recolher' : 'Ajustar tempos'}
              </button>
            }
          >
            <p className="tform__timing">{timingLine(input)}</p>
            {/* A late player or a drop: the Swiss rounds follow, never below the round being played. */}
            {!creating && (
              <div className="form-row">
              <label className="field form-row__narrow">
                Jogadores
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={9999}
                  value={input.players ?? ''}
                  onChange={(e) => {
                    const players = validPlayers(e.target.value === '' ? Number.NaN : Number(e.target.value))
                    set(players ? { players, totalRounds: Math.max(input.round, swissRounds(players)) } : { players: null })
                  }}
                />
              </label>
              {/* Tables moved: the TV shows the new ones for a few minutes. */}
              <label className="field form-row__narrow">
                Primeira mesa
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={9999}
                  value={input.firstTable ?? ''}
                  onChange={(e) => set({ firstTable: validFirstTable(e.target.value === '' ? Number.NaN : Number(e.target.value)) })}
                />
              </label>
              </div>
            )}
            {adjusting && (
              <div className="tform__adjust">
                <label className="field form-row__narrow">
                  Rodada atual
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={input.round}
                    onChange={(e) => set({ round: Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
                  />
                </label>
                <TimerConfigFields
                  value={input}
                  onChange={(config: TimerConfig) => {
                    setError('')
                    set(config)
                  }}
                  previewDeviceId={state.settings.panelAudioDeviceId}
                  gameSettings={false}
                />
              </div>
            )}
            <p className="field-hint">Cor, logo, mensagens da TV e alarme vêm do modelo do jogo. Para mudá-los, use Modelos.</p>
          </FormBlock>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <SummaryCard
          preset={state.presets.find((p) => p.id === input.presetId)}
          title={input.name}
          rows={[
            { label: 'Rodada', value: minutesLabel(input.durationMs) },
            { label: 'Tempo extra', value: input.overtimeEnabled ? `até ${minutesLabel(input.overtimeDurationMs)}` : 'sem limite' },
            { label: 'Rodadas', value: String(input.totalRounds) },
            ...(input.round > 1 ? [{ label: 'Começa na rodada', value: String(input.round) }] : [])
          ]}
        />
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
