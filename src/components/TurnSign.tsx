import type { CSSProperties } from 'react'

// 轮到你了, as a casino's sign says it: letters of its own (drawn here, stroke by stroke, a gold tube with a line of
// light in it), in a frame of bulbs, beside the brass bell of a cashier's counter, which is struck twice. Its motion is
// in global.css; whoever shows it plays the bell (turnBellSound) at SIGN_STRIKE_MS.

/** From the sign's coming to the bell's first strike (ms). */
export const SIGN_STRIKE_MS = 160

/** The letters, each in a square of 100: their strokes' middle lines. */
const LETTERS = [
  // 轮
  'M7 20H45M25 6L11 46H45M29 33V94M6 71H47M70 7L50 40M70 7L95 40M88 46L62 63M61 46V80Q61 91 72 91H84Q94 91 94 78',
  // 到
  'M7 13H58M31 14L14 42H50M43 29L55 46M33 52V84M11 65H55M7 91L58 84M72 20V67M92 7V80Q92 93 79 93H74',
  // 你
  'M31 7L9 47M22 34V94M55 7L41 38M50 24H93L86 40M68 25V80Q68 93 56 93H52M51 51L40 76M83 51L94 76',
  // 了
  'M14 14H84L51 42V78Q51 92 37 92H25',
]
const W = 380
const H = 128

/** The bulbs' places, all round the frame. */
const BULBS = (() => {
  const [x0, y0, x1, y1] = [13, 13, W - 13, H - 13]
  const [across, down] = [22, 6]
  const at: [number, number][] = []
  for (let i = 0; i < across; i++) at.push([x0 + ((x1 - x0) * i) / across, y0])
  for (let i = 0; i < down; i++) at.push([x1, y0 + ((y1 - y0) * i) / down])
  for (let i = 0; i < across; i++) at.push([x1 - ((x1 - x0) * i) / across, y1])
  for (let i = 0; i < down; i++) at.push([x0, y1 - ((y1 - y0) * i) / down])
  return at
})()

const GOLD = '#f2b632'
const DEEP = '#2a0509'
const CREAM = '#fff6dc'

export default function TurnSign({ width }: { width: number }) {
  return (
    <svg className="sign-in block overflow-visible" width={width} viewBox={`0 0 ${W} ${H}`} aria-hidden style={{ '--at': `${SIGN_STRIKE_MS}ms` } as CSSProperties}>
      <rect x="1.5" y="1.5" width={W - 3} height={H - 3} rx="22" fill={GOLD} stroke={DEEP} strokeWidth="3" />
      <rect x="5" y="5" width={W - 10} height={H - 10} rx="18.5" fill="#7d101d" />
      <rect x="21" y="21" width={W - 42} height={H - 42} rx="8" fill="#a51626" stroke={GOLD} strokeWidth="2.5" />
      {BULBS.map(([x, y], i) => (
        <circle key={i} className="sign-bulb" cx={x} cy={y} r="3.6" fill={CREAM} stroke={DEEP} strokeWidth="1" style={{ animationDelay: `${-(i % 2) * 250}ms` }} />
      ))}

      <g transform="translate(70 92)">
        <g className="bell-ring" fill="none" stroke={CREAM} strokeWidth="3.6" strokeLinecap="round">
          <path d="M-37 -32L-45 -37M-29 -45L-35 -53M37 -32L45 -37M29 -45L35 -53" />
        </g>
        <g className="bell-press" stroke={DEEP} strokeWidth="2.5">
          <rect x="-3" y="-51" width="6" height="14" fill={GOLD} />
          <rect x="-8.5" y="-57" width="17" height="8" rx="4" fill={GOLD} />
        </g>
        <g className="bell-shake" stroke={DEEP} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M-31 -9C-31 -29 -18 -41 0 -41S31 -29 31 -9Z" fill={GOLD} />
          <path d="M-22 -15C-21 -25 -15 -31 -7 -34" fill="none" stroke={CREAM} strokeWidth="3.6" strokeLinecap="round" />
        </g>
        <rect x="-36" y="-10" width="72" height="11" rx="4" fill="#1c1c22" stroke={DEEP} strokeWidth="2.5" />
        <path d="M-31 -6.5H31" stroke={GOLD} strokeWidth="1.8" strokeLinecap="round" />
      </g>

      {LETTERS.map((d, i) => (
        <g key={i} transform={`translate(${121 + i * 58.5} 36) scale(0.56)`}>
          <g className="sign-letter" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ animationDelay: `${60 + i * 55}ms` }}>
            <path d={d} stroke={DEEP} strokeWidth="18" />
            <path d={d} stroke={GOLD} strokeWidth="11.5" />
            <path d={d} stroke={CREAM} strokeWidth="3" />
          </g>
        </g>
      ))}
    </svg>
  )
}
