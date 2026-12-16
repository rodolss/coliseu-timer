import type { AppState } from '@shared/model'
import { dispatch } from '../api'

const CHOICES = Array.from({ length: 11 }, (_, n) => n)
const label = (n: number): string => (n === 0 ? 'Sem som' : n === 1 ? '1 vez' : `${n} vezes`)

/** How many times the alarm sounds at each end of time, for every game at once. */
export function AlarmSettings({ state }: { state: AppState }) {
  const { alarmPlaysTimeUp: timeUp, alarmPlaysFinal: final } = state.settings
  const differ = [...state.presets, ...state.championships].some((x) => x.alarmPlaysTimeUp !== timeUp || x.alarmPlaysFinal !== final)
  const field = (text: string, value: number, change: (n: number) => void) => (
    <label className="field settings-break">
      {text}
      <select className="select" value={value} onChange={(e) => change(Number(e.target.value))}>
        {CHOICES.map((n) => (
          <option key={n} value={n}>
            {label(n)}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <>
      <div className="settings-section__head">
        <h3>Alarmes</h3>
      </div>
      <p className="field-hint">Vale para todos os jogos, inclusive os torneios já abertos. A TV continua piscando até você confirmar o término.</p>
      {field('Toques ao fim do tempo', timeUp, (n) => dispatch({ type: 'alarms/setPlays', timeUp: n }))}
      {field('Toques ao fim do tempo extra', final, (n) => dispatch({ type: 'alarms/setPlays', final: n }))}
      {differ && (
        <p className="field-hint">
          Há modelos ou torneios com valores próprios.{' '}
          <button type="button" className="link-btn" onClick={() => dispatch({ type: 'alarms/setPlays', timeUp, final })}>
            Igualar todos
          </button>
        </p>
      )}
    </>
  )
}
