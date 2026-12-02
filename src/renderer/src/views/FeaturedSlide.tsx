import { useMemo, type CSSProperties } from 'react'
import type { AppState } from '@shared/model'
import { priceLabel, type BoardEntry } from '@shared/schedule'
import { QrCode } from '../components/QrCode'
import { brandLogo, imageSrc } from '../media'
import { popularGameName } from '../panel/labels'
import '../styles/tv-featured.css'

const WEEKDAY = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' })
const DAY_MONTH = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long' })
const pad = (n: number) => String(n).padStart(2, '0')

/** "Sexta-feira, 04 de dezembro · 14:00". */
function whenLabel(ms: number): string {
  const weekday = WEEKDAY.format(ms)
  const d = new Date(ms)
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${DAY_MONTH.format(ms)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Rising sparks, placed once: they drift up on their own clocks. */
function Sparks({ count = 40 }: { count?: number }) {
  const sparks = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        // Spread evenly with a little jitter (no Math.random: the same screen on every TV).
        left: ((i * 37) % 100) + ((i * 13) % 7) / 7,
        delay: -((i * 2.3) % 12),
        duration: 7 + ((i * 1.7) % 9),
        size: 0.2 + ((i * 0.11) % 0.55),
        drift: (((i * 29) % 24) - 12) / 1
      })),
    [count]
  )
  return (
    <div className="fs-sparks" aria-hidden="true">
      {sparks.map((s, i) => (
        <span
          key={i}
          style={
            {
              left: `${s.left}%`,
              animationDelay: `${s.delay}s`,
              animationDuration: `${s.duration}s`,
              '--size': `${s.size}cqmin`,
              '--drift': `${s.drift}cqw`
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

/**
 * A featured tournament announced on the TV ("Holofote"): light beams and sparks in the game's
 * colour, its logo floating, the name in gold, a live countdown to the start, and when, the fee,
 * the prizes (the event's note) and a QR code to sign up.
 */
export function FeaturedSlide({ entry, state, now }: { entry: BoardEntry; state: AppState; now: number }) {
  const preset = state.presets.find((p) => p.id === entry.event.presetId)
  const color = preset?.color ?? '#e10613'
  const game = preset ? popularGameName(preset) : ''
  const left = Math.max(0, entry.startAt - now)
  const s = Math.floor(left / 1000)
  const parts: [number, string][] = [
    [Math.floor(s / 86400), 'dias'],
    [Math.floor((s % 86400) / 3600), 'horas'],
    [Math.floor((s % 3600) / 60), 'min'],
    [s % 60, 'seg']
  ]
  // Where to sign up: the tournament's own link, else the store's.
  const signup = entry.championship?.checkinUrl || entry.event.checkinUrl || state.settings.checkinUrl || null
  const checkinOpen = entry.status === 'checkin'

  return (
    <main className="tv fs" data-testid="tv-featured" style={{ '--g': color } as CSSProperties}>
      <div className="fs__beams" aria-hidden="true">
        <span />
        <span />
      </div>
      <Sparks />
      <header className="fs__kicker">
        <span aria-hidden="true">★</span> Torneio em destaque <span aria-hidden="true">★</span>
      </header>
      <div className="fs__hero">
        {preset?.image ? <img className="fs__logo" src={imageSrc(preset.image)} alt="" /> : <img className="fs__logo" src={brandLogo(state.settings)} alt="" />}
        <h1 className="fs__title">{entry.event.name}</h1>
        {game && <p className="fs__format">{game}</p>}
      </div>
      {checkinOpen ? (
        <p className="fs__open" data-testid="tv-featured-open">
          Check-in aberto · inscreva-se agora
        </p>
      ) : (
        <div className="fs__count" data-testid="tv-featured-countdown">
          {parts.map(([n, label]) => (
            <div key={label} className="fs__tile">
              <strong>{pad(n)}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      <footer className="fs__info">
        <span>
          <em>Quando</em>
          {whenLabel(entry.startAt)}
        </span>
        <span>
          <em>Inscrição</em>
          {priceLabel(entry.event.priceCents).replace(/^INSCRIÇÃO /, '')}
        </span>
        {entry.event.note && (
          <span className="fs__note">
            <em>Premiação</em>
            {entry.event.note}
          </span>
        )}
        {signup && (
          <span className="fs__qr">
            <QrCode url={signup} logo={brandLogo(state.settings)} />
          </span>
        )}
      </footer>
    </main>
  )
}
