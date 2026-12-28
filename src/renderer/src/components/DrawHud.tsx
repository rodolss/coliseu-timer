import { memo, type CSSProperties } from 'react'
import { isFighting, noise, type Draw, type DrawKind } from '@shared/draw'
import { formatTime } from '@shared/format'

const css = (vars: Record<string, string | number>) => vars as CSSProperties
const FEED = 6

/** What each of the three calls who is left, who is out, and who won. */
const WORDS: Record<DrawKind, { inside: string; out: string; won: string }> = {
  battle: { inside: 'na arena', out: 'Eliminados', won: 'O gladiador vencedor é' },
  naval: { inside: 'no mar', out: 'Naufragados', won: 'O capitão vencedor é' },
  race: { inside: 'na pista', out: 'Fora da corrida', won: 'O campeão da corrida é' }
}

/** First names, with the next initial where two would read the same. */
export function shortNames(nameOf: Map<string, string>, ids: string[]): Map<string, string> {
  const first = (id: string) => (nameOf.get(id) ?? '').split(' ')[0]!
  const count = new Map<string, number>()
  for (const id of ids) count.set(first(id), (count.get(first(id)) ?? 0) + 1)
  return new Map(
    ids.map((id) => {
      const next = (nameOf.get(id) ?? '').split(' ')[1]
      return [id, `${first(id).slice(0, 12)}${next && count.get(first(id))! > 1 ? ` ${next[0]}.` : ''}`]
    })
  )
}

/** Shafts of the low sun through the dust, and the specks that shine in them. */
export const Light = memo(() => (
  <>
    <div className="arena__light arena__light--ground" aria-hidden="true">
      <div className="arena__rays" />
    </div>
    <div className="arena__light" aria-hidden="true">
      <div className="arena__rays arena__rays--late" />
      {Array.from({ length: 18 }, (_, i) => (
        <i key={i} style={{ left: `${8 + noise(i, 51) * 80}%`, top: `${10 + noise(i, 52) * 70}%`, animationDelay: `${-noise(i, 53) * 9}s`, animationDuration: `${7 + noise(i, 54) * 6}s` }} />
      ))}
    </div>
  </>
))
Light.displayName = 'Light'

interface Props {
  draw: Draw
  nameOf: Map<string, string>
  /** The short ones. */
  names: Map<string, string>
  now: number
  alive: number
  /** Who is out, in order. */
  left: string[]
  duel: [string, string] | null
  beat: number
}

/** What is written over any of the draws: the time, who is out, who meets whom, and the winner. */
export function DrawHud({ draw, nameOf, names, now, alive, left, duel, beat }: Props) {
  const over = !isFighting(draw, now)
  const words = WORDS[draw.kind ?? 'battle']
  const winner = nameOf.get(draw.winner) ?? ''
  return (
    <>
      {over && (
        <div className="arena__confetti" aria-hidden="true">
          {Array.from({ length: 40 }, (_, i) => (
            <i key={i} style={{ left: `${noise(i, 21) * 100}%`, background: ['#e10613', '#facc15', '#f7f4ef', '#22c55e'][i % 4], animationDelay: `${noise(i, 22) * 4000}ms` }} />
          ))}
        </div>
      )}

      {over ? (
        <div className="arena__told" role="status">
          <span>{words.won}</span>
          <strong style={css({ '--chars': Math.max(8, winner.length) })}>{winner}</strong>
        </div>
      ) : (
        <>
          <div className="arena__head">
            <span>Sorteio · {alive === 1 ? 'resta 1' : left.length > 0 ? `restam ${alive}` : `${alive} ${words.inside}`}</span>
            <time>{formatTime(Math.max(0, draw.at + draw.lengthMs - now))}</time>
          </div>
          {left.length > 0 && (
            <div className="arena__feed">
              <span>{words.out}</span>
              <ul>
                {left
                  .map((id, n) => ({ id, n }))
                  .slice(-FEED)
                  .reverse()
                  .map(({ id }) => (
                    <li key={id}>{nameOf.get(id) ?? ''}</li>
                  ))}
              </ul>
            </div>
          )}
          {duel && (
            <p key={beat} className="arena__versus">
              {names.get(duel[0])} <b>×</b> {names.get(duel[1])}
            </p>
          )}
        </>
      )}
    </>
  )
}
