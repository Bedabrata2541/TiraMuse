import { useId } from 'react'
import type { Swatch } from '../context/CartContext'

interface Props extends Swatch {
  className?: string
  garnishKind?: 'round' | 'bean' | 'leaf'
}

/** Crisp SVG miniature of a layered TiraMuse tumbler, used for thumbnails, cards and the bag. */
export default function JarIllustration({ sponge, cream, swirl, dust, garnish, className = '', garnishKind = 'round' }: Props) {
  const uid = useId().replace(/:/g, '')
  const clip = `jar-clip-${uid}`
  const glassGrad = `jar-glass-${uid}`
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden>
      <defs>
        <clipPath id={clip}>
          <path d="M31 17 C25 47 16 71 18 100 C20 124 36 133 60 133 C84 133 100 124 102 100 C104 71 95 47 89 17 Z" />
        </clipPath>
        <linearGradient id={glassGrad} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="143" rx="38" ry="4.5" fill="#2A1417" opacity="0.14" />
      <g clipPath={`url(#${clip})`}>
        <rect x="0" y="0" width="120" height="150" fill="#fff" opacity="0.08" />
        <path d="M0 104 C14 98 24 106 36 101 C48 96 58 104 70 99 C82 95 94 103 120 98 V150 H0 Z" fill={sponge} />
        <path d="M0 126 C30 123 60 128 120 124 V150 H0 Z" fill="#000" opacity="0.22" />
        <path d="M0 67 H120 V101 C104 106 92 98 80 103 C66 108 54 99 40 104 C28 108 14 100 0 104 Z" fill={cream} />
        {swirl && (
          <path
            d="M0 84 C18 78 30 90 48 84 C64 78 78 90 96 83 C106 80 114 84 120 82 V90 C110 93 100 87 88 92 C72 98 58 86 42 92 C26 97 14 88 0 92 Z"
            fill={swirl}
          />
        )}
        <path d="M0 70 C20 66 34 52 60 50 C86 52 100 66 120 70 V74 H0 Z" fill={dust} />
        <path d="M0 72 H120 V76 C90 74 30 78 0 75 Z" fill={cream} opacity="0.5" />
      </g>
      {garnishKind === 'bean' ? (
        <g fill={garnish}>
          <ellipse cx="52" cy="47" rx="5" ry="3.4" transform="rotate(-20 52 47)" />
          <ellipse cx="64" cy="45" rx="5" ry="3.4" transform="rotate(25 64 45)" />
          <ellipse cx="58" cy="41" rx="5" ry="3.4" />
        </g>
      ) : garnishKind === 'leaf' ? (
        <g fill={garnish}>
          <path d="M50 46 q6 -10 14 -6 q-4 8 -14 6Z" />
          <path d="M60 45 q8 -8 14 -2 q-6 6 -14 2Z" opacity="0.8" />
        </g>
      ) : (
        <g>
          <circle cx="60" cy="43" r="6.5" fill={garnish} />
          <circle cx="58" cy="41" r="1.8" fill="#fff" opacity="0.6" />
          <path d="M60 37 q3 -8 9 -10" stroke="#5E5A22" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </g>
      )}
      <path
        d="M28 14 C22 46 12 70 14 100 C16 128 34 140 60 140 C86 140 104 128 106 100 C108 70 98 46 92 14 Z"
        fill={`url(#${glassGrad})`}
        stroke="#fff"
        strokeOpacity="0.85"
        strokeWidth="1.6"
      />
      <path d="M22 60 C19 76 19 94 23 110" stroke="#fff" strokeOpacity="0.8" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <ellipse cx="60" cy="14" rx="32" ry="3.2" fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1.6" />
      <path d="M24 132 C40 141 80 141 96 132" stroke="#fff" strokeOpacity="0.5" strokeWidth="3" fill="none" />
    </svg>
  )
}
