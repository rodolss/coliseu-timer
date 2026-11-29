import { useMemo } from 'react'
import { create } from 'qrcode'

/** Quiet border around the code, in modules (readers need some white around it). */
const MARGIN = 2
/** Size of a corner finder, in modules (fixed by the QR standard). */
const FINDER = 7

interface Props {
  url: string
  /** The store's logo, drawn in the middle. */
  logo: string
  className?: string
}

/**
 * The check-in link as an elegant QR code: rounded dots, a white card with rounded corners and
 * the store's logo in the middle. The three corner finders stay square: rounding them, even a
 * little, stops readers from finding the code when it is shown big (checked with a QR reader).
 * It uses the highest error correction (H, ~30%), so the logo covering the middle does not stop
 * phones from reading it.
 */
export function QrCode({ url, logo, className }: Props) {
  const { size, dots, logoBox } = useMemo(() => {
    const qr = create(url, { errorCorrectionLevel: 'H' })
    const n = qr.modules.size
    // The logo covers a fifth of the code's width, kept odd so it is centred on a module.
    let box = Math.floor(n * 0.2)
    if (box % 2 === 0) box += 1
    const start = (n - box) / 2
    const inFinder = (r: number, c: number) => (r < FINDER && (c < FINDER || c >= n - FINDER)) || (r >= n - FINDER && c < FINDER)
    const inLogo = (r: number, c: number) => r >= start - 0.5 && r < start + box && c >= start - 0.5 && c < start + box
    const list: [number, number][] = []
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.modules.get(r, c) && !inFinder(r, c) && !inLogo(r, c)) list.push([r, c])
      }
    }
    return { size: n, dots: list, logoBox: { start, box } }
  }, [url])

  const total = size + MARGIN * 2
  const finders: [number, number][] = [
    [0, 0],
    [0, size - FINDER],
    [size - FINDER, 0]
  ]
  return (
    <svg
      className={`qr${className ? ` ${className}` : ''}`}
      viewBox={`0 0 ${total} ${total}`}
      role="img"
      aria-label={`QR code do check-in: ${url}`}
      shapeRendering="geometricPrecision"
    >
      <rect className="qr__card" x={0} y={0} width={total} height={total} rx={2.2} fill="#fff" />
      <g transform={`translate(${MARGIN} ${MARGIN})`} fill="#111">
        {dots.map(([r, c]) => (
          <rect key={`${r}-${c}`} className="qr__dot" x={c} y={r} width={1.02} height={1.02} rx={0.38} />
        ))}
        {finders.map(([r, c]) => (
          <g key={`${r}-${c}`} className="qr__finder" transform={`translate(${c} ${r})`}>
            <rect x={0.5} y={0.5} width={6} height={6} fill="none" stroke="#111" strokeWidth={1} />
            <rect x={2} y={2} width={3} height={3} fill="#111" />
          </g>
        ))}
        {/* The store's logo on a white tile in the middle. */}
        <rect
          x={logoBox.start - 0.4}
          y={logoBox.start - 0.4}
          width={logoBox.box + 0.8}
          height={logoBox.box + 0.8}
          rx={1.2}
          fill="#fff"
        />
        <image href={logo} x={logoBox.start} y={logoBox.start} width={logoBox.box} height={logoBox.box} preserveAspectRatio="xMidYMid meet" />
      </g>
    </svg>
  )
}
