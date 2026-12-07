import type { ReactNode } from 'react'

/** What the TV shows: its timers, no picture (cable out), or see-through (Windows "Peek"). */
export type TvLook = 'on' | 'nosignal' | 'glass'

interface Props {
  tv: TvLook
  cable?: 'in' | 'out'
  /** The notebook's windows see-through (Windows "Peek"). */
  peek?: boolean
  /** On the TV's corner (a badge). */
  tvBadge?: ReactNode
  /** On the notebook's screen, over its windows (the taskbar). */
  children?: ReactNode
}

/**
 * The store's corner, drawn: the notebook with the organizer's panel and a TV with its timers,
 * joined by the HDMI cable. Both screens are the real program, small.
 */
export function Room({ tv, cable = 'in', peek = false, tvBadge, children }: Props) {
  return (
    <div className="room" data-cable={cable}>
      <style>{ROOM_CSS}</style>
      <div className="room__table" />
      <div className="room__tv">
        <div className="room__tv-screen" data-look={tv}>
          <iframe title="TV" src="index.html?scene=1.10.0/tela-tv" width={1280} height={720} />
          <div className="room__nosignal">
            <span>HDMI 1</span>
            <strong>Sem sinal</strong>
          </div>
          {tvBadge}
        </div>
        <span className="room__led" />
        <span className="room__stand" />
      </div>
      <div className="room__notebook">
        <div className="room__nb-screen" data-peek={peek || undefined}>
          <div className="room__wallpaper" />
          <iframe title="Painel" src="index.html?scene=1.10.0/tela-painel" width={1440} height={900} />
          {children}
        </div>
        <span className="room__nb-base" />
      </div>
      <svg className="room__cable" viewBox="0 0 1280 800" aria-hidden="true">
        <path d="M478 560 C 560 640, 760 650, 860 600" />
        <g className="room__plug">
          <path d="M860 600 C 880 585, 880 560, 880 500" />
          <rect x="868" y="474" width="24" height="30" rx="4" />
        </g>
      </svg>
    </div>
  )
}

const ROOM_CSS = `
.room { position: fixed; inset: 0; overflow: hidden; background: radial-gradient(80% 70% at 60% 25%, #1f1f24, #0b0b0d 70%); }
.room__table { position: absolute; left: 0; right: 0; top: 560px; bottom: 0;
  background: linear-gradient(180deg, #2a2019, #15100c); box-shadow: 0 -1px 0 rgba(255,255,255,.06); }
.room__tv { position: absolute; left: 560px; top: 80px; }
.room__tv, .room__notebook, .room__cable, .room__table { translate: 0 34px; }
.room__tv-screen { position: relative; width: 640px; height: 360px; overflow: hidden; border: 12px solid #050505;
  border-radius: 12px; background: #000; box-shadow: 0 30px 70px rgba(0,0,0,.6), 0 0 0 1px #222; }
.room__tv-screen iframe, .room__nb-screen iframe { position: absolute; left: 0; top: 0; border: 0; pointer-events: none;
  transform-origin: 0 0; transition: opacity 700ms ease, filter 700ms ease; }
.room__tv-screen iframe { transform: scale(0.5); }
.room__tv-screen[data-look='nosignal'] iframe { opacity: 0; }
.room__tv-screen[data-look='glass'] iframe { opacity: 0.04; }
.room__nosignal { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 6px;
  color: #cfcfcf; font: 600 15px 'Segoe UI', sans-serif; opacity: 0; transition: opacity 500ms ease; }
.room__nosignal strong { padding: 8px 18px; border: 1px solid #444; border-radius: 6px; background: #161616; font-size: 20px; }
.room__tv-screen[data-look='nosignal'] .room__nosignal { opacity: 1; }
.room__led { position: absolute; left: 50%; bottom: -6px; width: 6px; height: 6px; margin-left: -3px; border-radius: 50%;
  background: #22c55e; box-shadow: 0 0 8px #22c55e; }
.room[data-cable='out'] .room__led { background: #ef4444; box-shadow: 0 0 8px #ef4444; }
.room__stand { position: absolute; left: 50%; top: 382px; width: 150px; height: 98px; margin-left: -75px;
  background: linear-gradient(180deg, #1a1a1a, #0d0d0d); clip-path: polygon(44% 0, 56% 0, 60% 82%, 100% 90%, 100% 100%, 0 100%, 0 90%, 40% 82%); }
.room__notebook { position: absolute; left: 70px; top: 290px; }
.room__nb-screen { position: relative; width: 400px; height: 250px; overflow: hidden; border: 9px solid #0a0a0a;
  border-radius: 10px 10px 4px 4px; background: #000; box-shadow: 0 20px 50px rgba(0,0,0,.6), 0 0 0 1px #2a2a2a; }
.room__nb-screen iframe { transform: scale(0.2778); }
.room__nb-screen[data-peek] iframe { opacity: 0.06; }
.room__wallpaper { position: absolute; inset: 0; background: radial-gradient(70% 90% at 70% 20%, #1d4ed8, transparent 60%),
  radial-gradient(60% 80% at 20% 90%, #7c3aed, transparent 55%), #0b1636; }
.room__nb-base { position: absolute; left: -30px; top: 268px; width: 478px; height: 16px; border-radius: 2px 2px 12px 12px;
  background: linear-gradient(180deg, #3a3a3e, #1b1b1e); box-shadow: 0 12px 24px rgba(0,0,0,.5); }
.room__cable { position: absolute; inset: 0; width: 1280px; height: 800px; pointer-events: none; }
.room__cable path { fill: none; stroke: #2b2b2f; stroke-width: 7; stroke-linecap: round; }
.room__plug { transform-box: view-box; transform-origin: 860px 600px; transition: transform 600ms cubic-bezier(.22,.9,.24,1); }
.room__plug rect { fill: #3a3a3f; stroke: #111; stroke-width: 2; }
.room[data-cable='out'] .room__plug { transform: rotate(-38deg) translate(-8px, 26px); }
`
