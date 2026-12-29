import { useEffect, useState } from 'react'
import logo from '../assets/tiramuse-logo-full.png'

export default function LoadingVeil({ ready }: { ready: boolean }) {
  const [progress, setProgress] = useState(0.06)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => setProgress(0.82))
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    if (!ready) return
    setProgress(1)
    const t = window.setTimeout(() => setGone(true), 1300)
    return () => window.clearTimeout(t)
  }, [ready])

  if (gone) return null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={ready ? 'TiraMuse is ready' : 'Preparing the TiraMuse atelier'}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center transition-opacity duration-700 ease-luxe ${
        ready ? 'pointer-events-none opacity-0 delay-500' : 'opacity-100'
      }`}
      style={{ background: 'radial-gradient(120% 90% at 50% 45%, #FCECEF 0%, #F6D6DC 55%, #E5A9B8 100%)' }}
    >
      <img src={logo} alt="TiraMuse" className="w-[min(240px,56vw)] select-none" draggable={false} />
      <p className="eyebrow mt-6 text-ink-soft">Layering your atelier</p>
      <div className="mt-5 h-px w-[min(280px,64vw)] overflow-hidden bg-ink/10">
        <div
          className="h-full origin-left bg-rose-deep"
          style={{
            transform: `scaleX(${progress})`,
            transition: `transform ${ready ? 0.5 : 3.2}s cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        />
      </div>
    </div>
  )
}
