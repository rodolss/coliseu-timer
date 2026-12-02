import { useEffect, useState } from 'react'
import { ruleFor, withTurns, type FormatRule } from '@shared/format-rules'
import { effectiveRule, formatsFor, gameKey } from '@shared/game-formats'
import type { GameLogoId } from '@shared/game-logos'
import type { AppState } from '@shared/model'
import { dispatch } from '../api'
import { toast } from '../components/toast'

interface Props {
  state: AppState
  game: GameLogoId | null
  /** The model's own times: the first line ("Sem formato"), and what a created format starts with. */
  fallback: FormatRule
  /** Saves the model's own times (the first line). */
  onFallbackChange: (rule: FormatRule) => void
}

/**
 * The formats of a game and their times, one line each: round, extra time (or none) and the TV
 * message when the round's time is up. The first line is the model's own times, used when a
 * championship has no format. Official formats come with the publishers' values; the store can
 * change any (and go back to the official one) or create its own. Changes are saved as they are made.
 */
export function FormatRulesEditor({ state, game, fallback, onFallbackChange }: Props) {
  const key = gameKey(game)
  const { official, custom } = formatsFor(state, game)
  const [newName, setNewName] = useState('')
  const add = () => {
    const name = newName.trim()
    if (!name) return
    dispatch({ type: 'format/add', game: key, name })
    setNewName('')
    toast(`Formato ${name} criado`)
  }
  const saveFormat = (name: string) => (rule: FormatRule) => dispatch({ type: 'format/setRule', game: key, name, rule })
  return (
    <div className="format-rules">
      <div className="format-rules__head" aria-hidden="true">
        <span>Formato</span>
        <span>Rodada</span>
        <span>Tempo extra</span>
        <span>Turnos extras</span>
        <span>Mensagem quando o tempo acaba</span>
        <span />
      </div>
      <FormatRow name="Sem formato" label="Padrão do modelo" rule={fallback} defaultExtra={10} onSave={onFallbackChange} />
      {official.map((name) => {
        const changed = !!state.formatRules[key]?.[name]
        return (
          <FormatRow
            key={`o-${name}`}
            name={name}
            label={changed ? 'Alterado pela loja' : undefined}
            tone={changed ? 'changed' : undefined}
            rule={effectiveRule(state, game, name) ?? fallback}
            defaultExtra={ruleFor(game, name)?.overtimeMinutes ?? 10}
            onSave={saveFormat(name)}
            action={
              changed && (
                <button
                  type="button"
                  className="link-btn"
                  aria-label={`Voltar ao oficial: ${name}`}
                  title="Voltar aos tempos oficiais deste formato"
                  onClick={() => {
                    dispatch({ type: 'format/resetRule', game: key, name })
                    toast(`${name} voltou aos tempos oficiais`)
                  }}
                >
                  Voltar ao oficial
                </button>
              )
            }
          />
        )
      })}
      {custom.map((name) => (
        <FormatRow
          key={`c-${name}`}
          name={name}
          label="Criado pela loja"
          tone="custom"
          rule={effectiveRule(state, game, name) ?? fallback}
          defaultExtra={10}
          onSave={saveFormat(name)}
          action={
            <button
              type="button"
              className="link-btn link-btn--danger"
              aria-label={`Excluir formato ${name}`}
              onClick={() => dispatch({ type: 'format/remove', game: key, name })}
            >
              Excluir
            </button>
          }
        />
      ))}
      <div className="format-rules__add">
        <input
          className="input"
          aria-label="Nome do novo formato deste jogo"
          placeholder="Novo formato (ex.: Cube, Liga da casa)"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <button type="button" className="btn btn--sm" onClick={add} disabled={!newName.trim()}>
          + Adicionar formato
        </button>
      </div>
    </div>
  )
}

interface RowProps {
  name: string
  /** A quiet note under the name (changed, created by the store, the model's default). */
  label?: string
  tone?: 'changed' | 'custom'
  rule: FormatRule
  /** The extra time a line takes when "sem limite" is turned off. */
  defaultExtra: number
  onSave: (rule: FormatRule) => void
  action?: React.ReactNode
}

function FormatRow({ name, label, tone, rule, defaultExtra, onSave, action }: RowProps) {
  const [minutes, setMinutes] = useState(String(rule.minutes))
  const [extra, setExtra] = useState(String(rule.overtimeMinutes ?? ''))
  const [message, setMessage] = useState(rule.endMessage)
  const [turns, setTurns] = useState(rule.extraTurns === null ? '' : String(rule.extraTurns))
  // When the saved values change (saved, or back to the official ones), the fields follow.
  useEffect(() => {
    setMinutes(String(rule.minutes))
    setExtra(String(rule.overtimeMinutes ?? ''))
    setMessage(rule.endMessage)
    setTurns(rule.extraTurns === null ? '' : String(rule.extraTurns))
  }, [rule.minutes, rule.overtimeMinutes, rule.endMessage, rule.extraTurns])

  const save = (patch: Partial<FormatRule>) => {
    const next: FormatRule = { ...rule, ...patch }
    if (
      next.minutes === rule.minutes &&
      next.overtimeMinutes === rule.overtimeMinutes &&
      next.endMessage === rule.endMessage &&
      next.extraTurns === rule.extraTurns
    )
      return
    onSave(next)
  }
  const saveMinutes = () => {
    const n = Math.round(Number(minutes))
    if (n >= 1 && n <= 600) save({ minutes: n })
    else setMinutes(String(rule.minutes))
  }
  const saveExtra = () => {
    const n = Math.round(Number(extra))
    if (extra.trim() !== '' && n >= 0 && n <= 120) save({ overtimeMinutes: n })
    else setExtra(String(rule.overtimeMinutes ?? ''))
  }
  // The number of extra turns; the TV message that speaks of them follows ("TEMPO! 3 TURNOS EXTRAS").
  const saveTurns = () => {
    if (turns.trim() === '') return save({ extraTurns: null })
    const n = Math.round(Number(turns))
    if (n >= 0 && n <= 20) save({ extraTurns: n, endMessage: withTurns(rule.endMessage, n) })
    else setTurns(rule.extraTurns === null ? '' : String(rule.extraTurns))
  }
  const unlimited = rule.overtimeMinutes === null

  return (
    <div className={`format-rules__row${tone ? ` is-${tone}` : ''}`} data-testid="format-row">
      <span className="format-rules__name">
        <strong>{name}</strong>
        {label && <small className={`format-rules__tag${tone ? ` format-rules__tag--${tone}` : ''}`}>{label}</small>}
      </span>
      <label className="format-rules__num">
        <input
          className="input"
          type="number"
          min={1}
          max={600}
          aria-label={`Rodada de ${name} (min)`}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          onBlur={saveMinutes}
          onKeyDown={(e) => e.key === 'Enter' && saveMinutes()}
        />
        <span>min</span>
      </label>
      <span className="format-rules__extra">
        {unlimited ? (
          <span className="format-rules__unlimited">Sem limite</span>
        ) : (
          <label className="format-rules__num">
            <span aria-hidden="true">+</span>
            <input
              className="input"
              type="number"
              min={0}
              max={120}
              aria-label={`Tempo extra de ${name} (min)`}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              onBlur={saveExtra}
              onKeyDown={(e) => e.key === 'Enter' && saveExtra()}
            />
            <span>min</span>
          </label>
        )}
        <label className="format-rules__toggle" title="Sem limite: ao zerar, o relógio continua contando até você passar para a próxima rodada">
          <input
            type="checkbox"
            aria-label={`Sem limite de tempo extra em ${name}`}
            checked={unlimited}
            onChange={(e) => save({ overtimeMinutes: e.target.checked ? null : defaultExtra })}
          />
          sem limite
        </label>
      </span>
      <label className="format-rules__num">
        <input
          className="input"
          type="number"
          min={0}
          max={20}
          aria-label={`Turnos extras de ${name}`}
          placeholder="—"
          title="Quantos turnos os jogadores ainda jogam depois que o tempo acaba (vazio = nenhum)"
          value={turns}
          onChange={(e) => setTurns(e.target.value)}
          onBlur={saveTurns}
          onKeyDown={(e) => e.key === 'Enter' && saveTurns()}
        />
        <span>turnos</span>
      </label>
      <input
        className="input format-rules__message"
        aria-label={`Mensagem de ${name}`}
        placeholder={unlimited ? 'Ex.: TEMPO ENCERRADO' : 'Ex.: TEMPO! 3 TURNOS EXTRAS'}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onBlur={() => save({ endMessage: message.trim() })}
        onKeyDown={(e) => e.key === 'Enter' && save({ endMessage: message.trim() })}
      />
      <span className="format-rules__action">{action}</span>
    </div>
  )
}
