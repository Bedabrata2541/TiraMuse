import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Layers, SlidersHorizontal } from 'lucide-react'
import TiramisuCanvas from '../three/TiramisuCanvas'
import { HeroScene, type CalloutPoint } from '../three/scenes/HeroScene'
import type { Stage } from '../three/stage'
import BotanicalShadow from './BotanicalShadow'
import ConfiguratorPanel from './ConfiguratorPanel'
import JarIllustration from './JarIllustration'
import { DEFAULT_CONFIG, SIZE_OPTIONS, VARIETIES, configDetails, configPrice, type HeroConfig } from '../data/varieties'
import { formatINR } from '../lib/format'
import { garnishKindFor } from '../lib/sections'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'

interface Props {
  index: number
  onIndexChange: (i: number) => void
  onReady: () => void
}

const CALLOUT_IDS = ['soak', 'savoiardi', 'mascarpone', 'swirl', 'dust', 'garnish']

export default function HeroStage({ index, onIndexChange, onReady }: Props) {
  const variety = VARIETIES[index]
  const p = variety.palette
  const cart = useCart()
  const { notify } = useToast()
  const [config, setConfig] = useState<HeroConfig>(DEFAULT_CONFIG)
  const [panelOpen, setPanelOpen] = useState(false)
  const [explode, setExplode] = useState(false)
  const [qty, setQty] = useState(1)
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const sceneRef = useRef<HeroScene | null>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const stateRef = useRef({ index, config, explode, wide })
  stateRef.current = { index, config, explode, wide }
  const calloutRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const calloutVisible = useRef(false)
  const price = configPrice(variety, config)

  useEffect(() => sceneRef.current?.setVariety(variety), [variety])
  useEffect(() => sceneRef.current?.setConfig(config), [config])
  useEffect(() => sceneRef.current?.setExplode(explode), [explode])
  useEffect(() => sceneRef.current?.setCalloutMode(wide ? 'right' : 'alternate'), [wide])
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  // Explode view and the configurator share the right-hand space on desktop.
  const toggleExplode = () => {
    const next = !explode
    if (next && wide) setPanelOpen(false)
    setExplode(next)
  }
  const openPanel = () => {
    if (wide) setExplode(false)
    setPanelOpen(true)
  }

  const handleCallouts = useCallback((pts: CalloutPoint[], k: number) => {
    if (k === 0 && !calloutVisible.current) return
    calloutVisible.current = k > 0
    CALLOUT_IDS.forEach((id) => {
      const el = calloutRefs.current[id]
      if (!el) return
      const pt = pts.find((x) => x.id === id)
      if (!pt) {
        el.style.opacity = '0'
        return
      }
      el.style.opacity = String(k)
      el.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0)`
      const label = el.querySelector<HTMLElement>('[data-detail]')
      if (label && label.textContent !== pt.detail) label.textContent = pt.detail
    })
  }, [])

  const create = useCallback(
    (stage: Stage) => {
      const s = stateRef.current
      const scene = new HeroScene(stage, VARIETIES[s.index], s.config)
      scene.onCallouts = handleCallouts
      return scene
    },
    [handleCallouts],
  )

  const handleReady = useCallback(
    (scene: HeroScene) => {
      sceneRef.current = scene
      const s = stateRef.current
      scene.setVariety(VARIETIES[s.index])
      scene.setConfig(s.config)
      scene.setExplode(s.explode)
      scene.setCalloutMode(s.wide ? 'right' : 'alternate')
      onReady()
    },
    [onReady],
  )

  const go = useCallback((dir: number) => onIndexChange((index + dir + VARIETIES.length) % VARIETIES.length), [index, onIndexChange])

  // Arrow keys switch varieties while the hero is in view
  useEffect(() => {
    let inView = true
    const el = sectionRef.current
    const io = new IntersectionObserver(([e]) => (inView = e.intersectionRatio > 0.5), { threshold: [0, 0.5, 1] })
    if (el) io.observe(el)
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (!inView || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'))) return
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      io.disconnect()
      window.removeEventListener('keydown', onKey)
    }
  }, [go])

  const swipe = useRef<number | null>(null)

  const addToBag = () => {
    cart.add({
      kind: 'preset',
      name: variety.name,
      subtitle: `${SIZE_OPTIONS.find((o) => o.id === config.size)?.label} · Signature ${variety.index}`,
      unitPrice: price,
      qty,
      details: configDetails(config),
      swatch: variety.illus,
      varietyId: variety.id,
    })
    notify(`${qty} × ${variety.name} added`, { label: 'View bag', onClick: cart.open })
    setQty(1)
  }

  const inkStyle = { color: p.ink }
  const softStyle = { color: p.inkSoft }
  const outline = p.dark ? 'rgba(255,244,246,0.35)' : 'rgba(42,20,23,0.25)'

  return (
    <section
      id="showcase"
      ref={sectionRef}
      aria-label="Signature tiramisu showcase"
      className="relative h-[100svh] min-h-[660px] w-full overflow-hidden transition-colors duration-700"
      style={inkStyle}
    >
      {/* z-0: sunlit studio wall + botanical gobo */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden>
        {VARIETIES.map((v, i) => (
          <div
            key={v.id}
            className="absolute inset-0 transition-opacity duration-[1200ms] ease-luxe"
            style={{
              opacity: i === index ? 1 : 0,
              background: `radial-gradient(115% 95% at 52% 46%, ${v.palette.bgCenter} 0%, ${v.palette.bgMid} 50%, ${v.palette.bgEdge} 100%)`,
            }}
          />
        ))}
        <BotanicalShadow
          className="animate-gobo absolute -right-[6vw] -top-[8vh] w-[70vw] max-w-[980px] origin-top-right"
          color={p.dark ? '#12020A' : '#9B5666'}
          opacity={p.dark ? 0.32 : 0.11}
        />
        <BotanicalShadow
          className="animate-gobo absolute -bottom-[16vh] -left-[10vw] w-[48vw] max-w-[700px] rotate-180 opacity-70 [animation-delay:-6s]"
          color={p.dark ? '#12020A' : '#9B5666'}
          opacity={p.dark ? 0.25 : 0.08}
          blur={7}
          seed={19}
        />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/[0.06] to-transparent" />
      </div>

      {/* z-10: giant split backdrop wordmark */}
      <div className="pointer-events-none absolute inset-0 z-10 flex select-none items-center justify-center pb-[22vh] lg:pb-[2vh]" aria-hidden>
        <div
          key={variety.id}
          className="flex font-display uppercase leading-[0.8]"
          style={{ fontSize: 'clamp(6.5rem, 24vw, 26rem)', color: p.wordmark, letterSpacing: '-0.01em' }}
        >
          {variety.backdrop.split('').map((ch, i) => (
            <span key={`${ch}-${i}`} className="animate-letter inline-block" style={{ animationDelay: `${i * 55}ms` }}>
              {ch}
            </span>
          ))}
        </div>
      </div>

      {/* z-20: transparent WebGL stage */}
      <TiramisuCanvas
        className="absolute inset-0 z-20"
        ariaLabel={`Interactive 3D ${variety.name} tiramisu. Drag to orbit, double-click to reset.`}
        camera={{ fov: 30, position: [0, 1.5, 6.4], target: [0, 1.08, 0] }}
        controls={{ minPolar: 0.5, maxPolar: 1.78 }}
        create={create}
        onReady={handleReady}
        onError={onReady}
      />

      {/* explode callouts */}
      <div className="pointer-events-none absolute inset-0 z-[25]" aria-hidden={!explode}>
        {CALLOUT_IDS.map((id, i) => {
          const right = wide || i % 2 === 0
          return (
            <div
              key={id}
              ref={(el) => {
                calloutRefs.current[id] = el
              }}
              className="absolute left-0 top-0 opacity-0 will-change-transform"
            >
              <div className={`absolute top-0 flex -translate-y-1/2 items-center gap-2 ${right ? 'left-0' : 'right-0 flex-row-reverse'}`}>
                <span className="h-px w-8 sm:w-14" style={{ background: p.dark ? 'rgba(255,244,246,0.5)' : 'rgba(42,20,23,0.4)' }} />
                <span
                  className="whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] shadow-sm"
                  style={{
                    background: p.dark ? 'rgba(110,24,44,0.75)' : 'rgba(253,245,247,0.85)',
                    border: `1px solid ${p.panelBorder}`,
                    WebkitBackdropFilter: 'blur(12px)',
                    backdropFilter: 'blur(12px)',
                  }}
                >
                  <span className="font-mono uppercase tracking-[0.16em] opacity-60">0{i + 1} </span>
                  <span className="font-semibold">{['Soak', 'Savoiardi', 'Mascarpone', 'Swirl ribbon', 'Dust dome', 'Top garnish'][i]}</span>
                  <span className="opacity-60"> · </span>
                  <span data-detail className="font-serif text-[13px] italic" />
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* z-30: floating UI */}
      <div className="pointer-events-none absolute inset-0 z-30">
        {/* Desktop editorial stack */}
        <div key={`stack-${variety.id}`} className="absolute left-[5vw] top-1/2 hidden w-[min(430px,31vw)] -translate-y-[46%] lg:block">
          <p className="eyebrow animate-fade-up flex items-center gap-3" style={softStyle}>
            {variety.index} <span className="h-px w-10" style={{ background: 'currentColor' }} /> 04 · Signature tiramisu
          </p>
          <h1 className="animate-fade-up mt-5 font-serif text-[clamp(3.4rem,5.4vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.01em] [animation-delay:80ms]">
            {variety.name.split(' ').length > 2 ? (
              <>
                {variety.name.split(' ').slice(0, -1).join(' ')} <em className="font-normal">{variety.name.split(' ').slice(-1)}</em>
              </>
            ) : (
              <>
                {variety.name.split(' ')[0]} <em className="font-normal">{variety.name.split(' ').slice(1).join(' ')}</em>
              </>
            )}
          </h1>
          <p className="animate-fade-up mt-4 text-[15px] font-extrabold uppercase italic tracking-[0.02em] [animation-delay:140ms]" style={{ color: p.dark ? p.accent : p.accentDeep }}>
            {variety.tagline}
          </p>
          <p className="animate-fade-up mt-4 max-w-[380px] text-[15.5px] leading-relaxed [animation-delay:200ms]" style={softStyle}>
            {variety.description}
          </p>
          <ul className="animate-fade-up mt-6 flex flex-wrap gap-2 [animation-delay:260ms]">
            {variety.ingredients.map((ing) => (
              <li key={ing} className="rounded-full border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.16em]" style={{ borderColor: outline }}>
                {ing}
              </li>
            ))}
          </ul>
          <div className="animate-fade-up mt-8 flex items-end gap-3 [animation-delay:320ms]">
            <span className="eyebrow pb-1.5" style={softStyle}>
              From
            </span>
            <span className="tabular text-[38px] font-extrabold leading-none tracking-tight">{formatINR(price)}</span>
          </div>
          <div className="pointer-events-auto animate-fade-up mt-6 flex gap-3 [animation-delay:380ms]">
            <button
              type="button"
              onClick={openPanel}
              className="lift inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-full px-6 text-[14px] font-semibold"
              style={{ background: p.chipActiveBg, color: p.chipActiveInk }}
            >
              Customize <ArrowRight className="size-4" />
            </button>
            <button
              type="button"
              onClick={toggleExplode}
              aria-pressed={explode}
              className="lift inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-full border px-5 text-[14px] font-semibold"
              style={{ borderColor: outline, background: explode ? (p.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.55)') : 'transparent' }}
            >
              <Layers className="size-4" /> {explode ? 'Assemble' : 'Explode layers'}
            </button>
          </div>
        </div>

        {/* Mobile / tablet compact header */}
        <div key={`m-${variety.id}`} className="absolute inset-x-5 top-[84px] sm:inset-x-8 lg:hidden">
          <p className="eyebrow animate-fade-up" style={softStyle}>
            {variety.index} — 04 · Signature tiramisu
          </p>
          <h1 className="animate-fade-up mt-2 font-serif text-[clamp(2.4rem,9vw,3.6rem)] font-medium leading-[0.95]">{variety.name}</h1>
          <p className="animate-fade-up mt-2 text-[12px] font-extrabold uppercase italic tracking-[0.02em]" style={{ color: p.dark ? p.accent : p.accentDeep }}>
            {variety.tagline}
          </p>
        </div>

        {/* Right spec strip */}
        <dl
          className={`absolute right-[5vw] top-1/2 hidden w-[250px] -translate-y-1/2 transition-all duration-700 ease-luxe lg:block ${
            panelOpen ? 'translate-x-8 opacity-0' : 'opacity-100'
          }`}
        >
          {variety.specs.map((s, i) => (
            <div
              key={s.label}
              className="animate-fade-up flex items-baseline justify-between border-t py-3.5 last:border-b"
              style={{ borderColor: p.hairline, animationDelay: `${i * 70}ms` }}
            >
              <dt className="eyebrow" style={softStyle}>
                {s.label}
              </dt>
              <dd className="text-[15px] font-semibold">{s.value}</dd>
            </div>
          ))}
          <p className="eyebrow mt-4 text-right" style={softStyle}>
            {variety.weight} · hand-layered
          </p>
        </dl>

        {/* Orbiting drag badge */}
        <div
          className={`absolute left-[calc(50%+min(17vw,250px))] top-[60%] hidden transition-opacity duration-500 md:block ${panelOpen ? 'lg:opacity-0' : 'opacity-100'}`}
          aria-hidden
        >
          <div
            className="animate-badge flex size-[84px] items-center justify-center rounded-full font-mono text-[11px] font-semibold tracking-[0.2em]"
            style={{
              background: p.dark ? 'rgba(255,244,246,0.85)' : 'rgba(253,245,247,0.7)',
              color: p.dark ? '#3E0C18' : p.ink,
              border: '1px solid rgba(255,255,255,0.8)',
              WebkitBackdropFilter: 'blur(14px)',
              backdropFilter: 'blur(14px)',
              boxShadow: '0 18px 40px rgba(72,24,34,0.18)',
            }}
          >
            ‹ DRAG ›
          </div>
        </div>

        {/* Mobile price + actions */}
        <div className="pointer-events-auto absolute inset-x-5 bottom-[118px] flex items-center justify-between gap-3 sm:inset-x-8 lg:hidden">
          <div>
            <span className="eyebrow block" style={softStyle}>
              From
            </span>
            <span className="tabular text-[26px] font-extrabold leading-none">{formatINR(price)}</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleExplode}
              aria-pressed={explode}
              aria-label={explode ? 'Assemble layers' : 'Explode layers'}
              className="flex size-11 items-center justify-center rounded-full border"
              style={{ borderColor: outline, background: explode ? 'rgba(255,255,255,0.4)' : 'transparent' }}
            >
              <Layers className="size-4" />
            </button>
            <button
              type="button"
              onClick={openPanel}
              className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13px] font-semibold"
              style={{ background: p.chipActiveBg, color: p.chipActiveInk }}
            >
              <SlidersHorizontal className="size-4" /> Customize
            </button>
          </div>
        </div>

        {/* Flavor carousel */}
        <div
          className={`pointer-events-auto absolute bottom-5 left-1/2 flex -translate-x-1/2 flex-col items-center transition-[left] duration-700 ease-luxe ${
            panelOpen ? 'lg:left-[calc(50%-196px)]' : ''
          }`}
          onPointerDown={(e) => (swipe.current = e.clientX)}
          onPointerUp={(e) => {
            if (swipe.current === null) return
            const dx = e.clientX - swipe.current
            swipe.current = null
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
          }}
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous flavor"
              className="lift flex size-10 items-center justify-center rounded-full border sm:size-11"
              style={{ borderColor: outline }}
            >
              <ChevronLeft className="size-4" />
            </button>
            <div role="tablist" aria-label="Choose a tiramisu" className="flex items-center gap-2 sm:gap-3">
              {VARIETIES.map((v, i) => {
                const on = i === index
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    aria-label={v.name}
                    onClick={() => onIndexChange(i)}
                    className={`lift relative flex items-center justify-center rounded-full transition-all duration-500 ease-luxe ${on ? 'size-14 sm:size-[62px]' : 'size-11 opacity-80 hover:opacity-100 sm:size-[52px]'}`}
                    style={{
                      background: `radial-gradient(circle at 50% 35%, ${v.palette.bgCenter}, ${v.palette.bgEdge})`,
                      boxShadow: on ? `0 0 0 2px ${p.dark ? '#FFF4F6' : '#2A1417'}, 0 0 0 5px ${p.dark ? 'rgba(255,244,246,0.2)' : 'rgba(42,20,23,0.12)'}` : '0 6px 16px rgba(42,20,23,0.12)',
                    }}
                  >
                    <JarIllustration {...v.illus} garnishKind={garnishKindFor(v.id)} className="h-[78%] w-auto" />
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next flavor"
              className="lift flex size-10 items-center justify-center rounded-full border sm:size-11"
              style={{ borderColor: outline }}
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-3 font-mono text-[10.5px] tracking-[0.18em]" style={softStyle}>
            <span className="tabular font-semibold" style={inkStyle}>
              {variety.index}
            </span>
            <span>/ 04</span>
            <span className="relative h-px w-16 overflow-hidden sm:w-28" style={{ background: p.hairline }}>
              <span
                className="absolute inset-y-0 left-0 transition-all duration-700 ease-luxe"
                style={{ width: `${((index + 1) / VARIETIES.length) * 100}%`, background: p.ink }}
              />
            </span>
            <span className="hidden sm:inline">DRAG TO EXPLORE</span>
          </div>
        </div>

        <ConfiguratorPanel
          variety={variety}
          config={config}
          onChange={setConfig}
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
          qty={qty}
          onQty={setQty}
          price={price}
          onAdd={addToBag}
        />
      </div>
    </section>
  )
}
