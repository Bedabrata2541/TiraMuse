import { Plus, Rotate3d } from 'lucide-react'
import JarIllustration from './JarIllustration'
import { DEFAULT_CONFIG, VARIETIES, configDetails } from '../data/varieties'
import { formatINR } from '../lib/format'
import { garnishKindFor } from '../lib/sections'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'

interface Props {
  onInspect: (index: number) => void
}

export default function CollectionGrid({ onInspect }: Props) {
  const cart = useCart()
  const { notify } = useToast()

  return (
    <section id="collection" aria-labelledby="collection-title" className="relative overflow-hidden bg-blush-50 px-4 pb-28 pt-28 sm:px-8 lg:pt-36">
      <div className="mx-auto max-w-[1440px]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="eyebrow text-ink-soft">The collection · 04 signature jars</p>
            <h2 id="collection-title" className="mt-4 max-w-[760px] font-serif text-[clamp(2.8rem,6vw,5.4rem)] font-medium leading-[0.92] tracking-[-0.01em]">
              Four ways to fall <em className="font-normal">for tiramisu.</em>
            </h2>
          </div>
          <p className="max-w-[380px] text-[15px] leading-relaxed text-ink-soft">
            Layered by hand each morning in our Bandra atelier, chilled at 4°C and delivered in cold-packed keepsake glass.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {VARIETIES.map((v, i) => {
            const p = v.palette
            return (
              <article
                key={v.id}
                className="group lift flex flex-col overflow-hidden rounded-[30px] border border-white/70 bg-white/55 shadow-[0_18px_50px_rgba(72,24,34,0.08)] hover:shadow-[0_28px_70px_rgba(72,24,34,0.16)]"
              >
                <div
                  className="relative flex h-[300px] items-end justify-center overflow-hidden"
                  style={{ background: `radial-gradient(110% 90% at 50% 40%, ${p.bgCenter}, ${p.bgMid} 55%, ${p.bgEdge})`, color: p.ink }}
                >
                  <span
                    className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-[58%] text-center font-display leading-none"
                    style={{ fontSize: 'clamp(5rem, 9vw, 7.5rem)', color: p.wordmark }}
                    aria-hidden
                  >
                    {v.backdrop}
                  </span>
                  <span className="eyebrow absolute left-5 top-5" style={{ color: p.inkSoft }}>
                    {v.index} / 04
                  </span>
                  <span
                    className="tabular absolute right-5 top-4 rounded-full px-3 py-1 text-[13px] font-bold"
                    style={{ background: p.dark ? 'rgba(255,244,246,0.14)' : 'rgba(255,255,255,0.7)' }}
                  >
                    {formatINR(v.price)}
                  </span>
                  <JarIllustration
                    {...v.illus}
                    garnishKind={garnishKindFor(v.id)}
                    className="relative mb-4 h-[230px] w-auto drop-shadow-[0_20px_30px_rgba(42,20,23,0.25)] transition-transform duration-700 ease-luxe group-hover:-translate-y-2 group-hover:rotate-[-3deg]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="font-serif text-[30px] font-medium leading-none">{v.name}</h3>
                  <p className="mt-2 text-[11.5px] font-extrabold uppercase italic tracking-[0.03em]" style={{ color: v.id === 'cherry' ? '#8E2540' : p.accentDeep }}>
                    {v.tagline}
                  </p>
                  <ul className="mt-4 space-y-1 text-[13.5px] text-ink-soft">
                    {v.notes.map((n) => (
                      <li key={n} className="flex items-center gap-2">
                        <span className="size-1 rounded-full bg-rose" /> {n}
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-5 grid grid-cols-3 border-y border-ink/10 py-3">
                    {v.specs.slice(0, 3).map((s) => (
                      <div key={s.label}>
                        <dt className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink-soft">{s.label}</dt>
                        <dd className="mt-1 text-[13px] font-semibold">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-auto flex gap-2 pt-5">
                    <button
                      type="button"
                      onClick={() => onInspect(i)}
                      className="lift inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-ink/15 text-[13px] font-semibold hover:bg-white"
                    >
                      <Rotate3d className="size-4" /> Inspect in 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        cart.add({
                          kind: 'preset',
                          name: v.name,
                          subtitle: `250 ml · Signature ${v.index}`,
                          unitPrice: v.price,
                          details: configDetails(DEFAULT_CONFIG),
                          swatch: v.illus,
                          varietyId: v.id,
                        })
                        notify(`${v.name} added`, { label: 'View bag', onClick: cart.open })
                      }}
                      className="lift inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-cream hover:bg-cherry"
                    >
                      <Plus className="size-4" /> Quick add
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
