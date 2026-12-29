import { useMemo } from 'react'

interface Props {
  className?: string
  color?: string
  opacity?: number
  blur?: number
  seed?: number
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type P = [number, number]
const BRANCHES: { a: P; c: P; b: P }[] = [
  { a: [640, -30], c: [430, 120], b: [150, 250] },
  { a: [660, 110], c: [500, 250], b: [330, 470] },
  { a: [520, -20], c: [560, 210], b: [470, 430] },
  { a: [430, 130], c: [330, 170], b: [250, 120] },
]

/** Soft, procedurally generated leafy branch silhouettes used as a sunlit gobo shadow. */
export default function BotanicalShadow({ className = '', color = '#9B5666', opacity = 0.11, blur = 3.5, seed = 7 }: Props) {
  const shapes = useMemo(() => {
    const r = rng(seed)
    const twigs: string[] = []
    const leaves: string[] = []
    BRANCHES.forEach(({ a, c, b }, bi) => {
      twigs.push(`M${a[0]} ${a[1]} Q${c[0]} ${c[1]} ${b[0]} ${b[1]}`)
      const steps = bi === 3 ? 6 : 14
      for (let i = 1; i <= steps; i++) {
        const t = i / (steps + 0.5)
        const x = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0]
        const y = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]
        const dx = 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0])
        const dy = 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1])
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI
        const side = i % 2 === 0 ? 1 : -1
        const rot = ang + 90 + side * (40 + r() * 30)
        const l = 34 + r() * 26
        const w = 13 + r() * 9
        leaves.push(
          `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})" d="M0 0 C${w} ${(-l * 0.3).toFixed(1)} ${(w * 0.8).toFixed(1)} ${(-l * 0.85).toFixed(1)} 0 ${-l} C${(-w * 0.8).toFixed(1)} ${(-l * 0.85).toFixed(1)} ${-w} ${(-l * 0.3).toFixed(1)} 0 0Z"/>`,
        )
        if (r() > 0.55) {
          const l2 = l * 0.7
          const w2 = w * 0.75
          leaves.push(
            `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(rot - side * 70).toFixed(1)})" d="M0 0 C${w2} ${(-l2 * 0.3).toFixed(1)} ${(w2 * 0.8).toFixed(1)} ${(-l2 * 0.85).toFixed(1)} 0 ${-l2} C${(-w2 * 0.8).toFixed(1)} ${(-l2 * 0.85).toFixed(1)} ${-w2} ${(-l2 * 0.3).toFixed(1)} 0 0Z"/>`,
          )
        }
      }
    })
    return { twigs, leaves: leaves.join('') }
  }, [seed])

  return (
    <svg viewBox="0 0 660 520" className={`pointer-events-none select-none ${className}`} aria-hidden style={{ filter: `blur(${blur}px)` }}>
      <g style={{ opacity }} fill={color} stroke={color}>
        {shapes.twigs.map((d, i) => (
          <path key={i} d={d} fill="none" strokeWidth={i === 3 ? 3 : 5} strokeLinecap="round" />
        ))}
        <g stroke="none" dangerouslySetInnerHTML={{ __html: shapes.leaves }} />
      </g>
    </svg>
  )
}
