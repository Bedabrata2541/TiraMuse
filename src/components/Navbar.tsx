import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Menu, ShoppingBag, X } from 'lucide-react'
import Logo from './Logo'
import { useCart } from '../context/CartContext'
import { SECTIONS, scrollToSection, type SectionId } from '../lib/sections'

interface Props {
  active: SectionId
}

export default function Navbar({ active }: Props) {
  const { count, open } = useCart()
  const [menuOpen, setMenuOpen] = useState(false)
  const linkRefs = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({})
  const listRef = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)

  useLayoutEffect(() => {
    const measure = () => {
      const el = linkRefs.current[active]
      const list = listRef.current
      if (!el || !list) return
      const a = el.getBoundingClientRect()
      const b = list.getBoundingClientRect()
      setPill({ left: a.left - b.left, width: a.width })
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (listRef.current) ro.observe(listRef.current)
    window.addEventListener('resize', measure)
    document.fonts?.ready.then(measure).catch(() => undefined)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [active])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const go = (id: SectionId) => {
    setMenuOpen(false)
    scrollToSection(id)
  }

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-3 md:px-6 md:pt-4">
      <nav
        aria-label="Primary"
        className="frost pointer-events-auto mx-auto flex h-14 max-w-[1440px] items-center justify-between rounded-full pl-4 pr-2 md:h-[60px] md:pl-5"
      >
        <button type="button" onClick={() => go('showcase')} className="flex items-center" aria-label="TiraMuse home">
          <Logo />
        </button>

        <div ref={listRef} className="relative hidden items-center lg:flex">
          {pill && (
            <span
              aria-hidden
              className="absolute top-1/2 h-9 -translate-y-1/2 rounded-full bg-ink transition-all duration-500 ease-luxe"
              style={{ left: pill.left, width: pill.width }}
            />
          )}
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              ref={(el) => {
                linkRefs.current[s.id] = el
              }}
              type="button"
              onClick={() => go(s.id)}
              aria-current={active === s.id ? 'true' : undefined}
              className={`relative z-10 rounded-full px-4 py-2 text-[14px] font-medium transition-colors duration-300 ${
                active === s.id ? 'text-cream' : 'text-ink-soft hover:bg-ink/[0.05] hover:text-ink'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 md:gap-2">
          <button
            type="button"
            onClick={open}
            aria-label={`Open bag, ${count} item${count === 1 ? '' : 's'}`}
            className="lift relative flex size-10 items-center justify-center rounded-full border border-ink/10 bg-white/50 text-ink hover:bg-white md:size-11"
          >
            <ShoppingBag className="size-[18px]" strokeWidth={1.8} />
            {count > 0 && (
              <span
                key={count}
                className="animate-pop tabular absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-deep px-1 text-[10px] font-bold text-white"
              >
                {count}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => go('build')}
            className="lift hidden h-11 items-center gap-2 rounded-full bg-ink pl-5 pr-4 text-[13px] font-semibold tracking-wide text-cream hover:bg-cherry sm:inline-flex"
          >
            Build a jar <ArrowRight className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => go('collection')}
            className="lift hidden h-11 items-center rounded-full bg-blush-300 px-5 text-[12px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-rose hover:text-white xl:inline-flex"
          >
            Order now
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="flex size-10 items-center justify-center rounded-full text-ink lg:hidden"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </nav>

      <div
        className={`frost pointer-events-auto mx-auto mt-2 max-w-[1440px] overflow-hidden rounded-[28px] transition-all duration-500 ease-luxe lg:hidden ${
          menuOpen ? 'max-h-96 opacity-100' : 'pointer-events-none max-h-0 border-transparent opacity-0'
        }`}
      >
        <div className="flex flex-col p-3">
          {SECTIONS.map((s, i) => (
            <button
              key={s.id}
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => go(s.id)}
              className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-left font-serif text-2xl ${
                active === s.id ? 'bg-ink text-cream' : 'text-ink hover:bg-white/60'
              }`}
            >
              {s.label}
              <span className="eyebrow opacity-60">0{i + 1}</span>
            </button>
          ))}
        </div>
      </div>
    </header>
  )
}
