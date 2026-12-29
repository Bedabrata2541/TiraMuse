import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Plus, RefreshCcw, Shuffle, Undo2 } from 'lucide-react'
import TiramisuCanvas from '../three/TiramisuCanvas'
import { BuilderScene, type BuilderAnchors } from '../three/scenes/BuilderScene'
import type { Stage } from '../three/stage'
import BotanicalShadow from './BotanicalShadow'
import {
  BUILDER_STEPS,
  builtStepPrice,
  choiceOf,
  type BuilderStepId,
  type BuiltStep,
} from '../data/varieties'
import { formatINR } from '../lib/format'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms))

const DEFAULT_PICKS = Object.fromEntries(BUILDER_STEPS.map((s) => [s.id, s.choices[0].id])) as Record<BuilderStepId, string>

function stepOf(id: BuilderStepId) {
  return BUILDER_STEPS.find((s) => s.id === id) ?? BUILDER_STEPS[0]
}

function calloutTitle(s: BuiltStep): string {
  const step = stepOf(s.stepId)
  const ch = choiceOf(s)
  if (!ch) return step.label
  if (s.stepId === 'cream') return `${ch.label} Mascarpone`
  if (s.stepId === 'base') return `${ch.label} Savoiardi`
  if (s.stepId === 'soak') return ch.label
  if (s.stepId === 'swirl') return `${ch.label} Ribbon`
  if (s.stepId === 'dust') return `${ch.label} Dust`
  return ch.label
}

export default function BuilderStudio() {
  const cart = useCart()
  const { notify } = useToast()
  const [steps, setSteps] = useState<BuiltStep[]>([])
  const [active, setActive] = useState(0)
  const [picks, setPicks] = useState<Record<BuilderStepId, string>>(DEFAULT_PICKS)
  const [busy, setBusy] = useState(false)
  const [surprising, setSurprising] = useState(false)
  const [order] = useState(() => `#${Math.floor(1000 + Math.random() * 8999)}`)
  const sceneRef = useRef<BuilderScene | null>(null)
  const stepsRef = useRef<BuiltStep[]>([])
  const token = useRef(0)
  const sectionRef = useRef<HTMLElement>(null)
  const calloutRefs = useRef<Partial<Record<BuilderStepId, HTMLDivElement | null>>>({})
  const previewRef = useRef<HTMLDivElement>(null)
  const pathRefs = useRef<Partial<Record<BuilderStepId, SVGPathElement | null>>>({})
  const dotRefs = useRef<Partial<Record<BuilderStepId, SVGCircleElement | null>>>({})

  const complete = steps.length === BUILDER_STEPS.length
  const total = steps.reduce((s, st) => s + builtStepPrice(st), 0)
  const watermark = complete ? 'enjoy' : BUILDER_STEPS[Math.min(active, BUILDER_STEPS.length - 1)].watermark
  const nextIndex = steps.length

  useEffect(() => () => void token.current++, [])

  const handleAnchors = useCallback((a: BuilderAnchors) => {
    const section = sectionRef.current
    if (!section) return
    const W = section.clientWidth
    const H = section.clientHeight
    const labelW = 250
    const labelLeft = W - Math.max(24, W * 0.035) - labelW
    const knee = labelLeft - 34
    const gap = 50
    const top = 190
    const bottom = H - 70
    // Stack labels top-to-bottom with a minimum gap, then pull back inside the frame.
    const items = a.layers.filter((l) => calloutRefs.current[l.stepId]).sort((p, q) => p.y - q.y)
    const ys = items.map((l) => l.y)
    for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], i ? ys[i - 1] + gap : top)
    for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], i < ys.length - 1 ? ys[i + 1] - gap : bottom)
    items.forEach((l, i) => {
      const y = ys[i]
      const el = calloutRefs.current[l.stepId]
      if (el) el.style.transform = `translate3d(${labelLeft}px, ${y}px, 0) translateY(-50%)`
      const path = pathRefs.current[l.stepId]
      if (path) path.setAttribute('d', `M${(l.x + 5).toFixed(1)} ${l.y.toFixed(1)} H${(knee - 16).toFixed(1)} L${knee.toFixed(1)} ${y.toFixed(1)} H${(labelLeft - 10).toFixed(1)}`)
      const dot = dotRefs.current[l.stepId]
      if (dot) {
        dot.setAttribute('cx', l.x.toFixed(1))
        dot.setAttribute('cy', l.y.toFixed(1))
      }
    })
    if (previewRef.current) previewRef.current.style.transform = `translate3d(${a.jarCenterX}px, ${a.jarTopY}px, 0) translate(-50%, -100%)`
  }, [])

  const create = useCallback(
    (stage: Stage) => {
      const s = new BuilderScene(stage)
      s.onAnchors = handleAnchors
      return s
    },
    [handleAnchors],
  )

  const handleReady = useCallback((s: BuilderScene) => {
    sceneRef.current = s
    if (stepsRef.current.length) s.sync(stepsRef.current)
  }, [])

  const runStep = useCallback(async (choiceId: string) => {
    const idx = stepsRef.current.length
    if (idx >= BUILDER_STEPS.length) return
    const step: BuiltStep = { stepId: BUILDER_STEPS[idx].id, choiceId }
    const next = [...stepsRef.current, step]
    stepsRef.current = next
    setSteps(next)
    setActive(Math.min(next.length, BUILDER_STEPS.length - 1))
    setBusy(true)
    await sceneRef.current?.addStep(step)
    setBusy(false)
  }, [])

  const undo = () => {
    if (busy || surprising || stepsRef.current.length === 0) return
    sceneRef.current?.removeLast()
    const next = stepsRef.current.slice(0, -1)
    stepsRef.current = next
    setSteps(next)
    setActive(next.length)
  }

  const reset = () => {
    token.current++
    sceneRef.current?.reset()
    stepsRef.current = []
    setSteps([])
    setActive(0)
    setBusy(false)
    setSurprising(false)
  }

  const surprise = async () => {
    reset()
    const my = token.current
    setSurprising(true)
    await sleep(250)
    for (const s of BUILDER_STEPS) {
      if (token.current !== my) return
      const pool = s.choices.filter((c) => c.id !== 'skip')
      const pick = s.optional && Math.random() < 0.12 ? s.choices.find((c) => c.id === 'skip') ?? pool[0] : pool[Math.floor(Math.random() * pool.length)]
      setPicks((p) => ({ ...p, [s.id]: pick.id }))
      await sleep(380)
      if (token.current !== my) return
      await runStep(pick.id)
    }
    if (token.current === my) setSurprising(false)
  }

  const addCustom = () => {
    const get = (id: BuilderStepId) => steps.find((s) => s.stepId === id)
    const soak = get('soak') ? choiceOf(get('soak') as BuiltStep) : undefined
    const swirl = get('swirl') && get('swirl')?.choiceId !== 'skip' ? choiceOf(get('swirl') as BuiltStep) : undefined
    cart.add({
      kind: 'custom',
      name: 'Bespoke TiraMuse Jar',
      subtitle: `${steps.filter((s) => s.choiceId !== 'skip').length} layers · built by you`,
      unitPrice: total,
      details: steps.map((s) => {
        const st = stepOf(s.stepId)
        const ch = choiceOf(s)
        return s.choiceId === 'skip' ? `${st.label}: skipped` : `${st.label}: ${ch?.label ?? ''} (${st.weight})`
      }),
      swatch: {
        sponge: soak?.accent ?? '#A87A5A',
        cream: get('cream') ? (choiceOf(get('cream') as BuiltStep)?.color ?? '#F7F1E6') : '#F7F1E6',
        swirl: swirl?.color ?? null,
        dust: get('dust') ? (choiceOf(get('dust') as BuiltStep)?.color ?? '#3E1E16') : '#3E1E16',
        garnish: get('crown') ? (choiceOf(get('crown') as BuiltStep)?.color ?? '#3B1F13') : '#3B1F13',
      },
    })
    notify('Your bespoke jar is in the bag', { label: 'View bag', onClick: cart.open })
  }

  const activeStep = BUILDER_STEPS[Math.min(active, BUILDER_STEPS.length - 1)]
  const activeDone = active < steps.length
  const canAct = !busy && !surprising && !complete && active === nextIndex

  const actionLabel = (s: typeof activeStep) => {
    const pick = picks[s.id]
    if (s.id === 'swirl' && pick === 'skip') return { text: 'Skip swirl', price: '' }
    return { text: s.action, price: `+${formatINR(s.price)}` }
  }

  const renderStepPanel = (compact = false) => {
    const s = activeStep
    const built = steps[active]
    const a = actionLabel(s)
    return (
      <div className={compact ? '' : 'mt-3'}>
        {activeDone && built ? (
          <p className="flex items-center gap-2 text-[13px] text-ink-soft">
            <Check className="size-3.5 text-rose-deep" /> {built.choiceId === 'skip' ? 'Skipped' : choiceOf(built)?.label} · {s.weight}
            <span className="opacity-60">— undo to change</span>
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`${s.label} options`}>
              {s.choices.map((c) => {
                const on = picks[s.id] === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={surprising}
                    onClick={() => setPicks((p) => ({ ...p, [s.id]: c.id }))}
                    className={`lift inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium ${
                      on ? 'border-ink bg-ink text-cream' : 'border-ink/15 bg-white/55 text-ink hover:border-ink/40'
                    }`}
                  >
                    {c.id !== 'skip' && (
                      <span
                        className="size-2.5 rounded-full ring-1 ring-black/10"
                        style={{ background: c.accent ? `linear-gradient(135deg, ${c.color} 50%, ${c.accent} 50%)` : c.color }}
                      />
                    )}
                    {c.label}
                  </button>
                )
              })}
            </div>
            <p className="mt-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-soft">
              {s.weight} · {s.descriptor}
            </p>
            <button
              type="button"
              disabled={!canAct}
              onClick={() => runStep(picks[s.id])}
              className="lift mt-3 inline-flex h-11 items-center gap-3 rounded-full bg-ink pl-5 pr-1.5 text-[13px] font-semibold text-cream hover:bg-cherry disabled:opacity-50"
            >
              {busy ? 'Layering…' : a.text}
              {a.price ? (
                <span className="tabular rounded-full bg-[#F08CA6] px-3 py-1.5 text-[12px] font-bold text-ink">{a.price}</span>
              ) : (
                <span className="w-2" />
              )}
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <section
      id="build"
      ref={sectionRef}
      aria-label="Build your own tiramisu jar"
      className="relative h-[100svh] min-h-[720px] w-full overflow-hidden text-ink"
    >
      {/* z-0 studio: wall, table, botanical shadows */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden>
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #FCECEF 0%, #F6D6DC 48%, #EFC7CE 66%)' }} />
        <div
          className="absolute inset-x-0 bottom-0 top-[66%]"
          style={{ background: 'linear-gradient(180deg, #F2CBD3 0%, #F7DCE1 40%, #FAE6EA 100%)', boxShadow: '0 -1px 0 rgba(255,255,255,0.6)' }}
        />
        <div className="absolute inset-x-0 top-[66%] h-24 bg-gradient-to-b from-[rgba(150,80,95,0.10)] to-transparent" />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(60% 55% at 50% 45%, rgba(255,255,255,0.45), transparent 70%)' }} />
        <BotanicalShadow className="animate-gobo absolute -right-[5vw] -top-[6vh] w-[62vw] max-w-[900px] origin-top-right" seed={3} />
        <BotanicalShadow
          className="absolute bottom-[-8vh] left-[-6vw] w-[70vw] max-w-[1000px] [transform:scaleY(0.35)_rotate(8deg)]"
          seed={23}
          blur={9}
          opacity={0.09}
        />
      </div>

      {/* z-10 cursive watermark */}
      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center pb-[10vh]" aria-hidden>
        <span
          key={watermark}
          className="animate-watermark whitespace-nowrap font-serif italic leading-none"
          style={{ fontSize: 'clamp(5.5rem, 17vw, 17rem)', color: 'rgba(217, 133, 154, 0.5)' }}
        >
          {watermark}
        </span>
      </div>

      {/* z-20 WebGL jar */}
      <TiramisuCanvas
        className="absolute inset-0 z-20"
        ariaLabel="Empty graduated crystal jar that fills as you build your tiramisu. Drag to orbit."
        camera={{ fov: 30, position: [0, 1.34, 6.2], target: [0, 0.92, 0] }}
        controls={{ minPolar: 0.85, maxPolar: 1.66 }}
        create={create}
        onReady={handleReady}
      />

      {/* Right measurement callouts (desktop): collision-free labels with elbow leaders */}
      <div className="pointer-events-none absolute inset-0 z-[25] hidden lg:block" aria-label="Layer measurements">
        <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          {steps
            .filter((s) => s.choiceId !== 'skip')
            .map((s) => (
              <g key={s.stepId} className="animate-fade-up">
                <path
                  ref={(el) => {
                    pathRefs.current[s.stepId] = el
                  }}
                  fill="none"
                  stroke="rgba(42,20,23,0.32)"
                  strokeWidth="1"
                />
                <circle
                  ref={(el) => {
                    dotRefs.current[s.stepId] = el
                  }}
                  r="3.5"
                  fill="#fff"
                  stroke="rgba(42,20,23,0.55)"
                  strokeWidth="1"
                />
              </g>
            ))}
        </svg>
        {steps
          .filter((s) => s.choiceId !== 'skip')
          .map((s) => {
            const st = stepOf(s.stepId)
            return (
              <div
                key={s.stepId}
                ref={(el) => {
                  calloutRefs.current[s.stepId] = el
                }}
                className="absolute left-0 top-0 w-[250px] will-change-transform"
              >
                <div className="animate-fade-up">
                  <p className="flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.18em] text-ink-soft">
                    <span className="size-2 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: choiceOf(s)?.color }} />
                    {st.num} · {st.crumb}
                    <span className="ml-auto tabular text-ink">{st.weight}</span>
                  </p>
                  <p className="mt-1 truncate font-serif text-[18px] leading-tight text-ink">{calloutTitle(s)}</p>
                </div>
              </div>
            )
          })}
      </div>

      {/* z-30 UI */}
      <div className="pointer-events-none absolute inset-0 z-30">
        {/* top bar */}
        <div className="absolute inset-x-4 top-[84px] flex items-center justify-between gap-6 sm:inset-x-8 lg:top-[100px]">
          <div className="hidden shrink-0 2xl:block">
            <p className="eyebrow text-ink-soft">Build yours · Atelier</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft/70">Savoiardi / Mascarpone / Espresso</p>
          </div>
          <ol className="hidden items-start gap-2.5 lg:flex" aria-label="Build progress">
            {BUILDER_STEPS.map((s, i) => {
              const done = i < steps.length
              const on = i === nextIndex && !complete
              return (
                <li key={s.id} className="w-11 xl:w-[100px]">
                  <span className="block h-[2px] overflow-hidden rounded-full bg-ink/12">
                    <span
                      className="block h-full origin-left bg-rose-deep transition-transform duration-700 ease-luxe"
                      style={{ transform: `scaleX(${done ? 1 : on ? 0.35 : 0})` }}
                    />
                  </span>
                  <span
                    className={`mt-2 block overflow-hidden text-ellipsis whitespace-nowrap font-mono text-[9.5px] tracking-[0.12em] ${done || on ? 'text-ink' : 'text-ink/40'}`}
                  >
                    {s.num}
                    <span className="hidden xl:inline"> {s.crumb}</span>
                  </span>
                </li>
              )
            })}
          </ol>
          <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="tabular font-mono text-[11px] text-ink-soft">
              {String(steps.length).padStart(2, '0')}/06
            </span>
            <span className="tabular min-w-[78px] text-right font-serif text-[30px] leading-none" aria-live="polite">
              {formatINR(total)}
            </span>
            <button
              type="button"
              onClick={undo}
              disabled={busy || surprising || steps.length === 0}
              aria-label="Undo step"
              title="Undo step"
              className="lift flex size-10 items-center justify-center rounded-full bg-white/70 shadow-sm hover:bg-white disabled:opacity-40"
            >
              <Undo2 className="size-4" />
            </button>
            <button
              type="button"
              onClick={surprise}
              disabled={surprising}
              className="lift hidden h-10 items-center gap-2 rounded-full bg-white/70 px-4 text-[13px] font-semibold shadow-sm hover:bg-white disabled:opacity-50 sm:inline-flex"
            >
              <Shuffle className="size-4" /> {surprising ? 'Composing…' : 'Surprise me'}
            </button>
            <button
              type="button"
              onClick={surprise}
              disabled={surprising}
              aria-label="Surprise me"
              className="flex size-10 items-center justify-center rounded-full bg-white/70 shadow-sm disabled:opacity-50 sm:hidden"
            >
              <Shuffle className="size-4" />
            </button>
            <button
              type="button"
              onClick={reset}
              aria-label="Reset jar"
              title="Reset jar"
              className="lift flex size-10 items-center justify-center rounded-full bg-white/70 shadow-sm hover:bg-white"
            >
              <RefreshCcw className="size-4" />
            </button>
          </div>
        </div>

        {/* empty-jar preview chip */}
        <div
          ref={previewRef}
          className={`absolute left-0 top-0 transition-opacity duration-500 ${steps.length === 0 ? 'opacity-100' : 'opacity-0'}`}
          aria-hidden
        >
          <span className="frost block whitespace-nowrap rounded-full px-3.5 py-1.5 font-mono text-[10px] tracking-[0.2em] text-ink-soft">PREVIEW · EMPTY JAR</span>
        </div>

        {/* Left connected step rail (desktop) */}
        {!complete && (
          <nav aria-label="Build steps" className="pointer-events-auto absolute left-[4vw] top-[172px] hidden w-[340px] lg:block xl:w-[380px]">
            <ol className="relative">
              <span className="absolute bottom-5 left-[19px] top-5 w-px bg-ink/12" aria-hidden />
              <span
                className="absolute left-[19px] top-5 w-px origin-top bg-rose-deep transition-transform duration-700 ease-luxe"
                style={{ height: 'calc(100% - 40px)', transform: `scaleY(${Math.min(1, steps.length / (BUILDER_STEPS.length - 1))})` }}
                aria-hidden
              />
              {BUILDER_STEPS.map((s, i) => {
                const done = i < steps.length
                const isActive = i === active
                const reachable = i <= steps.length
                return (
                  <li key={s.id} className="relative flex gap-4 py-2">
                    <button
                      type="button"
                      disabled={!reachable}
                      onClick={() => setActive(i)}
                      aria-current={isActive ? 'step' : undefined}
                      aria-label={`Step ${s.num}: ${s.label}${done ? ', done' : ''}`}
                      className={`relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold transition-all duration-500 ease-luxe ${
                        isActive && !done
                          ? 'border-transparent bg-[#F08CA6] text-ink shadow-[0_0_0_6px_rgba(240,140,166,0.25),0_10px_24px_rgba(181,79,105,0.35)]'
                          : done
                            ? 'border-transparent bg-ink text-cream'
                            : 'border-white/80 bg-white/60 text-ink/50 backdrop-blur'
                      } ${isActive && done ? 'ring-2 ring-rose-deep ring-offset-2 ring-offset-transparent' : ''}`}
                    >
                      {done ? <Check className="size-4" /> : isActive ? <Plus className="size-4" /> : s.num}
                    </button>
                    <div className="min-w-0 flex-1 pt-1.5">
                      <button
                        type="button"
                        disabled={!reachable}
                        onClick={() => setActive(i)}
                        className={`flex items-center gap-2 text-left font-serif text-[22px] leading-none transition-colors ${
                          isActive ? 'text-ink' : reachable ? 'text-ink/70 hover:text-ink' : 'text-ink/35'
                        }`}
                      >
                        {isActive && <span className="size-1.5 rounded-full bg-rose-deep" />}
                        {s.label}
                        {done && !isActive && (
                          <span className="font-sans text-[12px] text-ink-soft">· {steps[i].choiceId === 'skip' ? 'skipped' : choiceOf(steps[i])?.label}</span>
                        )}
                      </button>
                      {isActive && renderStepPanel()}
                    </div>
                  </li>
                )
              })}
            </ol>
          </nav>
        )}

        {/* Mobile / tablet step pills + sheet */}
        {!complete && (
          <div className="pointer-events-auto absolute inset-x-0 bottom-0 lg:hidden">
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 sm:px-8">
              {BUILDER_STEPS.map((s, i) => {
                const done = i < steps.length
                const reachable = i <= steps.length
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!reachable}
                    onClick={() => setActive(i)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 font-mono text-[10.5px] tracking-[0.14em] ${
                      i === active ? 'border-ink bg-ink text-cream' : done ? 'border-ink/20 bg-white/80 text-ink' : 'border-white/70 bg-white/40 text-ink/45'
                    }`}
                  >
                    {done ? <Check className="size-3" /> : s.num} {s.crumb}
                  </button>
                )
              })}
            </div>
            <div className="frost mx-3 mb-3 rounded-[26px] px-5 pb-5 pt-4 sm:mx-8">
              <p className="eyebrow text-ink-soft">
                Step {activeStep.num} — 06
              </p>
              <p className="mt-1 font-serif text-[26px] leading-none">{activeStep.label}</p>
              {renderStepPanel(true)}
            </div>
          </div>
        )}

        {/* Completion card */}
        {complete && (
          <div className="pointer-events-auto absolute inset-x-3 bottom-3 sm:inset-x-8 lg:inset-x-auto lg:bottom-6 lg:left-[4vw] lg:top-[172px] lg:flex lg:w-[360px] lg:items-start">
            <div
              data-lenis-prevent
              className="animate-fade-up no-scrollbar max-h-full w-full overflow-y-auto rounded-[26px] border border-white/80 bg-white/80 p-6 shadow-[0_24px_60px_rgba(72,24,34,0.16)] backdrop-blur-xl"
            >
              <p className="eyebrow text-ink-soft">Order {order}</p>
              <h3 className="mt-2 font-serif text-[38px] leading-none">Serving…</h3>
              <p className="mt-3 font-mono text-[11.5px] leading-relaxed text-ink-soft">
                Your bespoke TiraMuse jar is layered in the exact order you built it. Ready in about 3 minutes.
              </p>
              <ol className="mt-4 hidden space-y-1.5 border-t border-ink/10 pt-3 sm:block">
                {steps.map((s) => {
                  const st = stepOf(s.stepId)
                  return (
                    <li key={s.stepId} className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-ink-soft">{st.num}</span>
                        <span>{s.choiceId === 'skip' ? `${st.label} — skipped` : calloutTitle(s)}</span>
                      </span>
                      <span className="tabular font-mono text-[11px] text-ink-soft">{s.choiceId === 'skip' ? '—' : st.weight}</span>
                    </li>
                  )
                })}
              </ol>
              <div className="mt-4 h-[2px] overflow-hidden rounded-full bg-ink/10">
                <div className="h-full origin-left bg-rose-deep" style={{ animation: 'veil-line 3s cubic-bezier(0.22,1,0.36,1) both' }} />
              </div>
              <button
                type="button"
                onClick={addCustom}
                className="lift mt-5 flex h-12 w-full items-center justify-between rounded-full bg-ink px-5 text-[13.5px] font-semibold text-cream hover:bg-cherry"
              >
                Add custom jar to bag <span className="tabular">{formatINR(total)}</span>
              </button>
              <button
                type="button"
                onClick={reset}
                className="lift mt-2 flex h-11 w-full items-center justify-between rounded-full border border-ink/15 px-5 text-[13px] font-semibold hover:bg-white"
              >
                Build another <RefreshCcw className="size-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
