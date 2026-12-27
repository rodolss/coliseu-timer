/** A gladiator, feet at 0,0 and about 100 tall. */
export function Gladiator({ tunic }: { tunic: string }) {
  return (
    <>
      <g className="gladiator__legs" stroke="#c68a5c" strokeWidth="9" strokeLinecap="round">
        <path d="M-5 -36L-9 -3" />
        <path d="M5 -36L9 -3" />
      </g>
      <path d="M-15 -72Q0 -80 15 -72L18 -30Q0 -24 -18 -30Z" fill={tunic} />
      <path d="M-17 -46H17V-39H-17Z" fill="#d9a441" />
      <circle cy="-86" r="11" fill="#c68a5c" />
      <path d="M-13 -84Q-13 -101 0 -101Q13 -101 13 -84L7 -84V-88H-7V-84Z" fill="#d9a441" />
      <path d="M-12 -99Q0 -118 13 -97Q0 -106 -12 -99Z" fill="#e10613" />
      <g className="gladiator__sword">
        <path d="M14 -68L32 -92" stroke="#c68a5c" strokeWidth="8" strokeLinecap="round" />
        <path d="M25 -96L41 -86" stroke="#d9a441" strokeWidth="5" strokeLinecap="round" />
        <path d="M30 -94L56 -138L38 -88Z" fill="#e8edf2" stroke="#8d99a5" strokeWidth="1.5" />
      </g>
      <circle cx="-19" cy="-54" r="16" fill="#8f1a20" stroke="#d9a441" strokeWidth="4" />
      <circle cx="-19" cy="-54" r="4" fill="#d9a441" />
    </>
  )
}

/** The same one as a picture of its own, standing on the bottom of its box. */
export const GladiatorPicture = ({ tunic }: { tunic: string }) => (
  <svg viewBox="-60 -142 120 146" aria-hidden="true">
    <Gladiator tunic={tunic} />
  </svg>
)
