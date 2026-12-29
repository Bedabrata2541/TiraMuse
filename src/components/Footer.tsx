import { useState, type FormEvent } from 'react'
import { ArrowRight, Clock, MapPin } from 'lucide-react'
import Logo from './Logo'
import { useToast } from '../context/ToastContext'
import { SECTIONS, scrollToSection } from '../lib/sections'

export default function Footer() {
  const { notify } = useToast()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [subscribed, setSubscribed] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('That email looks a little under-whipped. Try again?')
      return
    }
    setError('')
    setSubscribed(true)
    setEmail('')
    notify('Subscribed. First letter lands Sunday.')
  }

  return (
    <footer className="relative overflow-hidden bg-ink px-4 pb-10 pt-20 text-cream sm:px-8">
      <div
        className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(217,133,154,0.45), transparent 70%)' }}
        aria-hidden
      />
      <div className="relative mx-auto max-w-[1440px]">
        <div className="grid gap-14 lg:grid-cols-[1.3fr_1fr_1fr_1.4fr]">
          <div>
            <Logo tone="light" />
            <p className="mt-5 max-w-[320px] text-[14.5px] leading-relaxed text-cream/70">
              A handcrafted layered tiramisu atelier. Espresso, mascarpone and patience, layered by hand in Mumbai since 2021.
            </p>
          </div>
          <div>
            <p className="eyebrow text-blush-300">Atelier</p>
            <ul className="mt-4 space-y-2.5">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => scrollToSection(s.id)} className="font-serif text-[22px] text-cream/90 transition-colors hover:text-blush-300">
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="eyebrow text-blush-300">Visit</p>
            <p className="mt-4 flex gap-2.5 text-[14px] leading-relaxed text-cream/75">
              <MapPin className="mt-0.5 size-4 shrink-0 text-blush-300" /> 14 Chapel Road, Bandra West, Mumbai 400050
            </p>
            <p className="mt-3 flex gap-2.5 text-[14px] leading-relaxed text-cream/75">
              <Clock className="mt-0.5 size-4 shrink-0 text-blush-300" /> Tue – Sun · 11:00 – 22:00
            </p>
          </div>
          <div>
            <p className="eyebrow text-blush-300">The layered letter</p>
            <p className="mt-4 font-serif text-[26px] leading-tight">New jars, seasonal soaks and atelier-only drops. Once a month.</p>
            {subscribed ? (
              <p className="animate-fade-up mt-5 rounded-2xl border border-blush-300/30 bg-white/5 px-4 py-3 text-[14px] text-blush-100">
                You are on the list. Grazie mille.
              </p>
            ) : (
              <form onSubmit={submit} noValidate className="mt-5">
                <label htmlFor="newsletter" className="sr-only">
                  Email address
                </label>
                <div className={`flex h-13 items-center rounded-full border bg-white/5 py-1.5 pl-5 pr-1.5 ${error ? 'border-rose' : 'border-cream/20'}`}>
                  <input
                    id="newsletter"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (error) setError('')
                    }}
                    placeholder="you@example.com"
                    aria-invalid={!!error}
                    aria-describedby={error ? 'newsletter-error' : undefined}
                    className="min-w-0 flex-1 bg-transparent text-[15px] text-cream placeholder:text-cream/40 focus:outline-none"
                  />
                  <button type="submit" className="lift inline-flex h-10 items-center gap-1.5 rounded-full bg-blush-300 px-4 text-[13px] font-semibold text-ink hover:bg-blush-100">
                    Subscribe <ArrowRight className="size-3.5" />
                  </button>
                </div>
                {error && (
                  <p id="newsletter-error" className="mt-2 pl-5 text-[12.5px] text-rose">
                    {error}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
        <div className="mt-20 select-none font-display text-[clamp(4rem,17vw,16rem)] leading-[0.8] tracking-tight text-cream/[0.06]" aria-hidden>
          TIRAMUSE
        </div>
        <div className="mt-6 flex flex-col justify-between gap-3 border-t border-cream/10 pt-6 text-[12.5px] text-cream/50 sm:flex-row">
          <p>© 2026 TiraMuse Atelier. All prices in INR, inclusive of GST.</p>
          <p className="font-mono uppercase tracking-[0.16em]">Layered by hand · Chilled at 4°C</p>
        </div>
      </div>
    </footer>
  )
}
