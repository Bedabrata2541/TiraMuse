import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight } from 'lucide-react'
import TiramisuCanvas from '../three/TiramisuCanvas'
import { StoryScene } from '../three/scenes/StoryScene'
import type { Stage } from '../three/stage'
import BotanicalShadow from './BotanicalShadow'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'
import { VARIETIES, configDetails, configPrice, DEFAULT_CONFIG } from '../data/varieties'
import { formatINR } from '../lib/format'

gsap.registerPlugin(ScrollTrigger)

const CHAPTERS = [
  {
    num: '01',
    title: 'Let it pour',
    word: 'POUR',
    body: 'Dark-roast espresso streams over twice-baked savoiardi, slow enough that every finger drinks it in without losing its bite.',
    meta: ['30 ml espresso', '12 s pour', '4 savoiardi'],
    dark: false,
  },
  {
    num: '02',
    title: 'Silk & air',
    word: 'SILK',
    body: 'Vanilla-bean mascarpone, whipped to soft peaks, spirals down in one unbroken ribbon and billows into a cloud-light middle.',
    meta: ['95 g mascarpone', 'Soft peaks', 'Madagascar vanilla'],
    dark: false,
  },
  {
    num: '03',
    title: 'Cacao rain',
    word: 'RAIN',
    body: 'Seventy-percent Dutch cocoa is sifted twice from height, bursting into a fine storm before settling into a matte, velvet crest.',
    meta: ['8 g cocoa', 'Sifted twice', '70% cacao'],
    dark: true,
  },
  {
    num: '04',
    title: 'Ready to gift',
    word: 'GIFT',
    body: 'Finished by hand, crowned with beans and a curl of dark chocolate, then nested in pleated parchment inside our blush keepsake box.',
    meta: ['Cold-pack sealed', 'Keeps 48 h', 'Hand-tied ribbon'],
    dark: false,
  },
]

const BG = ['#F6D6DC', '#F8F1E8', '#310A14', '#F6D6DC']
const INK = ['#2A1417', '#2A1417', '#FDF7F3', '#2A1417']

export default function StoryScroll() {
  const sectionRef = useRef<HTMLElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  const mobileFillRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<StoryScene | null>(null)
  const progressRef = useRef(0)
  const [chapter, setChapter] = useState(0)
  const cart = useCart()
  const { notify } = useToast()

  useEffect(() => {
    const section = sectionRef.current
    const sticky = stickyRef.current
    if (!section || !sticky) return
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => {
          const prog = self.progress
          progressRef.current = prog
          sceneRef.current?.setProgress(prog)
          if (fillRef.current) fillRef.current.style.transform = `scaleY(${prog})`
          if (mobileFillRef.current) mobileFillRef.current.style.transform = `scaleX(${prog})`
          const ch = Math.min(3, Math.floor(prog * 4 + 0.02))
          setChapter((prev) => (prev === ch ? prev : ch))
        },
      })
      const tl = gsap.timeline({
        scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: 0.8 },
        defaults: { ease: 'none' },
      })
      for (let i = 1; i < 4; i++) {
        tl.to(sticky, { backgroundColor: BG[i], '--story-ink': INK[i], duration: 0.3 }, i - 0.2)
      }
      tl.set({}, {}, 4)
    }, section)
    return () => ctx.revert()
  }, [])

  const create = useCallback((stage: Stage) => {
    const s = new StoryScene(stage)
    s.setProgress(progressRef.current)
    return s
  }, [])

  const handleReady = useCallback((s: StoryScene) => {
    sceneRef.current = s
    s.setProgress(progressRef.current)
  }, [])

  const orderBox = () => {
    const v = VARIETIES[0]
    const cfg = { ...DEFAULT_CONFIG, size: 'gift' as const }
    cart.add({
      kind: 'preset',
      name: `${v.name} Gift Box`,
      subtitle: 'Keepsake box · Signature 01',
      unitPrice: configPrice(v, cfg),
      details: configDetails(cfg),
      swatch: v.illus,
      varietyId: v.id,
    })
    notify('Gift box added to your bag', { label: 'View bag', onClick: cart.open })
  }

  const isDark = CHAPTERS[chapter].dark

  return (
    <section id="story" ref={sectionRef} aria-label="The making of TiraMuse" className="relative h-[480vh]">
      <div
        ref={stickyRef}
        className="sticky top-0 h-[100svh] overflow-hidden"
        style={{ backgroundColor: BG[0], '--story-ink': INK[0], color: 'var(--story-ink)' } as CSSProperties}
      >
        <div className={`pointer-events-none absolute inset-0 z-0 transition-opacity duration-1000 ${isDark ? 'opacity-0' : 'opacity-100'}`} aria-hidden>
          <BotanicalShadow className="animate-gobo absolute -right-[4vw] -top-[6vh] w-[60vw] max-w-[860px] origin-top-right" seed={11} />
        </div>
        <div
          className={`pointer-events-none absolute inset-0 z-0 transition-opacity duration-1000 ${isDark ? 'opacity-100' : 'opacity-0'}`}
          style={{ background: 'radial-gradient(70% 60% at 62% 50%, rgba(181,79,105,0.28), transparent 70%)' }}
          aria-hidden
        />

        {/* giant chapter word */}
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center lg:justify-end lg:pr-[4vw]" aria-hidden>
          {CHAPTERS.map((c, i) => (
            <span
              key={c.word}
              className="absolute font-display leading-none transition-all duration-1000 ease-luxe"
              style={{
                fontSize: 'clamp(8rem, 30vw, 30rem)',
                color: c.dark ? 'rgba(255,244,246,0.06)' : 'rgba(255,255,255,0.62)',
                opacity: chapter === i ? 1 : 0,
                transform: `translate3d(0, ${chapter === i ? 0 : chapter > i ? -6 : 6}%, 0)`,
                filter: chapter === i ? 'blur(0)' : 'blur(10px)',
              }}
            >
              {c.word}
            </span>
          ))}
        </div>

        <TiramisuCanvas
          className="absolute inset-0 z-20"
          ariaLabel="A tiramisu being layered as you scroll"
          camera={{ fov: 30, position: [1.1, 1.25, 4.1], target: [0, 0.72, 0] }}
          create={create}
          onReady={handleReady}
        />

        {/* Vertical progress rail (desktop) */}
        <div className="pointer-events-none absolute left-[3vw] top-1/2 z-30 hidden h-[52vh] -translate-y-1/2 lg:block">
          <div className="absolute left-[5px] top-0 h-full w-px" style={{ background: 'color-mix(in srgb, var(--story-ink) 18%, transparent)' }} />
          <div ref={fillRef} className="absolute left-[5px] top-0 h-full w-px origin-top" style={{ background: 'var(--story-ink)', transform: 'scaleY(0)' }} />
          {CHAPTERS.map((c, i) => (
            <div key={c.num} className="absolute left-0 flex items-center gap-3" style={{ top: `${(i / 3) * 100}%`, transform: 'translateY(-50%)' }}>
              <span
                className="size-[11px] rounded-full border transition-all duration-500"
                style={{ borderColor: 'var(--story-ink)', background: chapter >= i ? 'var(--story-ink)' : 'transparent' }}
              />
              <span className={`eyebrow whitespace-nowrap transition-opacity duration-500 ${chapter === i ? 'opacity-100' : 'opacity-40'}`}>Chapter {c.num}</span>
            </div>
          ))}
        </div>

        {/* Mobile progress bar */}
        <div className="pointer-events-none absolute inset-x-5 top-[84px] z-30 lg:hidden">
          <div className="flex justify-between">
            {CHAPTERS.map((c, i) => (
              <span key={c.num} className={`eyebrow text-[10px] transition-opacity ${chapter === i ? 'opacity-100' : 'opacity-40'}`}>
                {c.num}
              </span>
            ))}
          </div>
          <div className="relative mt-2 h-px" style={{ background: 'color-mix(in srgb, var(--story-ink) 18%, transparent)' }}>
            <div ref={mobileFillRef} className="absolute inset-0 origin-left" style={{ background: 'var(--story-ink)', transform: 'scaleX(0)' }} />
          </div>
        </div>

        {/* Chapter copy */}
        <div className="pointer-events-none absolute inset-x-5 bottom-8 z-30 sm:inset-x-8 lg:inset-x-auto lg:bottom-auto lg:left-[calc(3vw+170px)] lg:top-1/2 lg:w-[min(460px,34vw)] lg:-translate-y-1/2">
          {CHAPTERS.map((c, i) => {
            const on = chapter === i
            return (
              <article
                key={c.num}
                aria-hidden={!on}
                className={`transition-all duration-700 ease-luxe ${i === 0 ? 'relative' : 'absolute inset-x-0 bottom-0 lg:bottom-auto lg:top-0'} ${
                  on ? 'translate-y-0 opacity-100' : chapter > i ? '-translate-y-6 opacity-0' : 'translate-y-6 opacity-0'
                }`}
              >
                <p className="eyebrow opacity-70">Chapter {c.num} — 04</p>
                <h2 className="mt-3 font-serif text-[clamp(2.9rem,6.4vw,6.2rem)] font-medium uppercase leading-[0.88] tracking-[-0.01em]">{c.title}</h2>
                {i === 3 && <p className="mt-3 font-serif text-[clamp(1.6rem,2.6vw,2.4rem)] italic leading-none opacity-90">Layered for keeps.</p>}
                <p className="mt-4 max-w-[420px] text-[15px] leading-relaxed opacity-80 sm:text-[16px]">{c.body}</p>
                <ul className="mt-5 hidden flex-wrap gap-2 sm:flex">
                  {c.meta.map((m) => (
                    <li
                      key={m}
                      className="rounded-full border px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em]"
                      style={{ borderColor: 'color-mix(in srgb, var(--story-ink) 25%, transparent)' }}
                    >
                      {m}
                    </li>
                  ))}
                </ul>
                {i === 3 && (
                  <button
                    type="button"
                    tabIndex={on ? 0 : -1}
                    onClick={orderBox}
                    className="lift pointer-events-auto mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[14px] font-semibold text-cream hover:bg-cherry"
                  >
                    Order this box <ArrowRight className="size-4" />
                    <span className="tabular ml-1 rounded-full bg-white/15 px-2 py-0.5 text-[12px]">{formatINR(configPrice(VARIETIES[0], { ...DEFAULT_CONFIG, size: 'gift' }))}</span>
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
