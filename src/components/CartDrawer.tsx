import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Minus, Plus, Snowflake, Trash, X } from 'lucide-react'
import JarIllustration from './JarIllustration'
import CheckoutModal from './CheckoutModal'
import { useCart } from '../context/CartContext'
import { FREE_DELIVERY_THRESHOLD } from '../data/varieties'
import { formatINR } from '../lib/format'
import { garnishKindFor, scrollToSection } from '../lib/sections'
import { lockScroll } from '../lib/smoothScroll'

const DELIVERY_FEE = 49

export default function CartDrawer() {
  const { items, isOpen, close, setQty, remove, subtotal, count } = useCart()
  const [checkout, setCheckout] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const delivery = subtotal >= FREE_DELIVERY_THRESHOLD || subtotal === 0 ? 0 : DELIVERY_FEE
  const toFree = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal)

  useEffect(() => {
    if (!isOpen) return
    const t = window.setTimeout(() => closeRef.current?.focus(), 80)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !checkout) close()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    lockScroll(true)
    return () => {
      lockScroll(false)
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [isOpen, close, checkout])

  return (
    <>
      <div className={`fixed inset-0 z-[70] ${isOpen ? '' : 'pointer-events-none'}`} aria-hidden={!isOpen}>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close bag"
          onClick={close}
          className={`absolute inset-0 bg-ink/30 backdrop-blur-[3px] transition-opacity duration-500 ${isOpen ? 'opacity-100' : 'opacity-0'}`}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Your bag"
          inert={!isOpen}
          className={`absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col bg-[#FDF5F7] shadow-[-30px_0_80px_rgba(42,20,23,0.2)] transition-transform duration-700 ease-luxe ${
            isOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between border-b border-ink/10 px-6 py-5">
            <div>
              <p className="eyebrow text-ink-soft">TiraMuse atelier</p>
              <h2 className="font-serif text-[32px] leading-none">
                Your bag <span className="tabular font-sans text-[15px] text-ink-soft">({count})</span>
              </h2>
            </div>
            <button ref={closeRef} type="button" onClick={close} aria-label="Close bag" className="lift flex size-10 items-center justify-center rounded-full bg-ink/5 hover:bg-ink/10">
              <X className="size-4" />
            </button>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <JarIllustration sponge="#E9C9CF" cream="#F8EEF0" swirl={null} dust="#E5A9B8" garnish="#D9859A" className="h-36 w-auto opacity-80" />
              <p className="mt-6 font-serif text-[28px] leading-tight">Your bag is waiting to be layered.</p>
              <p className="mt-2 text-[14px] text-ink-soft">Pick a signature jar or build one spoonful at a time.</p>
              <button
                type="button"
                onClick={() => {
                  close()
                  window.setTimeout(() => scrollToSection('collection'), 150)
                }}
                className="lift mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[14px] font-semibold text-cream"
              >
                Explore the collection <ArrowRight className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <ul data-lenis-prevent className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
                {items.map((it) => (
                  <li key={it.id} className="flex gap-4 rounded-[22px] bg-white/70 p-3.5">
                    <div className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-blush-50 to-blush-200">
                      <JarIllustration {...it.swatch} garnishKind={garnishKindFor(it.varietyId ?? '')} className="h-16 w-auto" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-serif text-[20px] leading-tight">{it.name}</p>
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">{it.kind === 'custom' ? 'Custom built' : it.subtitle}</p>
                        </div>
                        <button type="button" onClick={() => remove(it.id)} aria-label={`Remove ${it.name}`} className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink">
                          <Trash className="size-3.5" />
                        </button>
                      </div>
                      <ul className="mt-1.5 space-y-0.5 text-[12px] leading-snug text-ink-soft">
                        {it.details.map((d) => (
                          <li key={d}>· {d}</li>
                        ))}
                      </ul>
                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="flex h-9 items-center rounded-full border border-ink/12 bg-white">
                          <button type="button" aria-label="Decrease" onClick={() => setQty(it.id, it.qty - 1)} className="flex h-full w-9 items-center justify-center">
                            <Minus className="size-3" />
                          </button>
                          <span className="tabular w-5 text-center text-[13px] font-semibold">{it.qty}</span>
                          <button type="button" aria-label="Increase" onClick={() => setQty(it.id, it.qty + 1)} className="flex h-full w-9 items-center justify-center">
                            <Plus className="size-3" />
                          </button>
                        </div>
                        <span className="tabular text-[15px] font-bold">{formatINR(it.unitPrice * it.qty)}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="border-t border-ink/10 px-6 pb-6 pt-4">
                <div className="flex items-center gap-2 text-[12.5px] text-ink-soft">
                  <Snowflake className="size-4 text-rose-deep" />
                  {toFree > 0 ? (
                    <span>
                      Add <strong className="tabular text-ink">{formatINR(toFree)}</strong> more for complimentary cold-pack delivery.
                    </span>
                  ) : (
                    <span>Complimentary cold-pack delivery unlocked.</span>
                  )}
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink/8">
                  <div className="h-full rounded-full bg-rose-deep transition-all duration-700 ease-luxe" style={{ width: `${Math.min(100, (subtotal / FREE_DELIVERY_THRESHOLD) * 100)}%` }} />
                </div>
                <div className="mt-4 space-y-1 text-[14px]">
                  <div className="flex justify-between">
                    <span className="text-ink-soft">Subtotal</span>
                    <span className="tabular">{formatINR(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-soft">Delivery</span>
                    <span className="tabular">{delivery === 0 ? 'Complimentary' : formatINR(delivery)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckout(true)}
                  className="lift mt-4 flex h-13 w-full items-center justify-between rounded-full bg-ink px-6 py-4 text-[14px] font-semibold text-cream hover:bg-cherry"
                >
                  Checkout <span className="tabular">{formatINR(subtotal + delivery)}</span>
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
      <CheckoutModal open={checkout} onClose={() => setCheckout(false)} delivery={delivery} />
    </>
  )
}
