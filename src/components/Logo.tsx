import mark from '../assets/tiramuse-mark.png'
import wordmark from '../assets/tiramuse-wordmark.png'

interface LogoProps {
  tone?: 'brand' | 'light'
  className?: string
}

/** TiraMuse emblem + wordmark. "brand" uses the original artwork; "light" types the wordmark for dark surfaces. */
export default function Logo({ tone = 'brand', className = '' }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <img src={mark} alt="" aria-hidden className="h-8 w-auto select-none" draggable={false} />
      {tone === 'brand' ? (
        <img src={wordmark} alt="TiraMuse" className="h-[18px] w-auto select-none md:h-5" draggable={false} />
      ) : (
        <span className="font-serif text-[26px] font-semibold leading-none tracking-tight">
          <span className="text-cream">Tira</span>
          <span className="text-[#F48AA4]">Muse</span>
        </span>
      )}
    </span>
  )
}
