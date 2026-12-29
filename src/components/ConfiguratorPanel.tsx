import { Check, Minus, Plus, X } from 'lucide-react'
import {
  CREAM_OPTIONS,
  FINISH_OPTIONS,
  SIZE_OPTIONS,
  SOAK_OPTIONS,
  SWEET_OPTIONS,
  type HeroConfig,
  type Option,
  type Variety,
} from '../data/varieties'
import { formatDelta, formatINR } from '../lib/format'

interface Props {
  variety: Variety
  config: HeroConfig
  onChange: (c: HeroConfig) => void
  open: boolean
  onClose: () => void
  qty: number
  onQty: (q: number) => void
  price: number
  onAdd: () => void
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onSelect,
  variety,
}: {
  label: string
  options: Option<T>[]
  value: T
  onSelect: (v: T) => void
  variety: Variety
}) {
  const p = variety.palette
  return (
    <fieldset className="mt-4 first:mt-0">
      <legend className="eyebrow mb-2 opacity-70">{label}</legend>
      <div className="grid grid-cols-3 gap-1 rounded-2xl p-1" style={{ background: p.dark ? 'rgba(255,255,255,0.07)' : 'rgba(42,20,23,0.05)' }}>
        {options.map((o) => {
          const on = o.id === value
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(o.id)}
              className="lift flex min-h-[52px] flex-col items-center justify-center rounded-xl px-1.5 py-2 text-center text-[13px] font-semibold leading-tight"
              style={
                on
                  ? { background: p.chipActiveBg, color: p.chipActiveInk, boxShadow: '0 10px 24px rgba(42,20,23,0.18)' }
                  : { color: p.ink }
              }
            >
              {o.label}
              {o.delta > 0 && <span className="tabular mt-0.5 font-mono text-[10px] font-medium opacity-70">{formatDelta(o.delta)}</span>}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export default function ConfiguratorPanel({ variety, config, onChange, open, onClose, qty, onQty, price, onAdd }: Props) {
  const p = variety.palette
  const caption = CREAM_OPTIONS.find((c) => c.id === config.cream)?.caption
  const toggleFinish = (id: (typeof FINISH_OPTIONS)[number]['id']) => {
    const has = config.finish.includes(id)
    onChange({ ...config, finish: has ? config.finish.filter((f) => f !== id) : [...config.finish, id] })
  }

  return (
    <aside
      aria-label="Build yours configurator"
      aria-hidden={!open}
      inert={!open}
      className={`pointer-events-auto absolute z-40 flex flex-col overflow-hidden transition-[transform,opacity] duration-700 ease-luxe
        inset-x-0 bottom-0 max-h-[80svh] rounded-t-[30px]
        lg:inset-x-auto lg:bottom-6 lg:right-5 lg:top-[92px] lg:max-h-none lg:w-[372px] lg:rounded-[30px] xl:right-8
        ${open ? 'translate-y-0 opacity-100 lg:translate-x-0' : 'translate-y-full opacity-0 lg:translate-x-[110%] lg:translate-y-0'}`}
      style={{
        background: p.panelBg,
        border: `1px solid ${p.panelBorder}`,
        WebkitBackdropFilter: 'blur(20px) saturate(1.15)',
        backdropFilter: 'blur(20px) saturate(1.15)',
        boxShadow: '0 24px 60px rgba(72, 24, 34, 0.18)',
        color: p.ink,
      }}
    >
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
        <div>
          <p className="font-sans text-[19px] font-extrabold uppercase tracking-tight">Build yours</p>
          <p className="eyebrow mt-1 opacity-60">Live in 3D</p>
        </div>
        <div className="flex items-start gap-3">
          <p className="pt-0.5 text-right font-serif text-[22px] italic leading-tight">{variety.name}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close configurator"
            className="lift flex size-9 shrink-0 items-center justify-center rounded-full"
            style={{ background: p.dark ? 'rgba(255,255,255,0.1)' : 'rgba(42,20,23,0.06)' }}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div data-lenis-prevent className="no-scrollbar flex-1 overflow-y-auto px-5 pb-4">
        <Segmented label="Size" options={SIZE_OPTIONS} value={config.size} onSelect={(size) => onChange({ ...config, size })} variety={variety} />
        <Segmented label="Soak" options={SOAK_OPTIONS} value={config.soak} onSelect={(soak) => onChange({ ...config, soak })} variety={variety} />
        <Segmented label="Cream" options={CREAM_OPTIONS} value={config.cream} onSelect={(cream) => onChange({ ...config, cream })} variety={variety} />
        <p key={config.cream} className="animate-fade-up mt-2 text-[12.5px] italic opacity-75">
          {caption}
        </p>
        <Segmented
          label="Sweetness"
          options={SWEET_OPTIONS}
          value={config.sweetness}
          onSelect={(sweetness) => onChange({ ...config, sweetness })}
          variety={variety}
        />
        <fieldset className="mt-5">
          <legend className="eyebrow mb-1.5 opacity-70">Finish</legend>
          <ul>
            {FINISH_OPTIONS.map((f) => {
              const on = config.finish.includes(f.id)
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggleFinish(f.id)}
                    className="group flex w-full items-center gap-3 rounded-xl py-2 text-left text-[14px] font-medium"
                  >
                    <span
                      className="flex size-[18px] shrink-0 items-center justify-center rounded-md border transition-colors duration-300"
                      style={{
                        borderColor: on ? p.chipActiveBg : p.dark ? 'rgba(255,255,255,0.4)' : 'rgba(42,20,23,0.3)',
                        background: on ? p.chipActiveBg : 'transparent',
                        color: p.chipActiveInk,
                      }}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 transition-transform duration-300 group-hover:translate-x-0.5">{f.label}</span>
                    <span className="tabular font-mono text-[11px] opacity-70">{formatDelta(f.delta)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </fieldset>
      </div>

      <div className="flex items-center gap-3 border-t px-5 py-4" style={{ borderColor: p.hairline }}>
        <div className="flex h-12 items-center rounded-full border" style={{ borderColor: p.hairline }}>
          <button type="button" aria-label="Decrease quantity" onClick={() => onQty(Math.max(1, qty - 1))} className="flex h-full w-10 items-center justify-center">
            <Minus className="size-3.5" />
          </button>
          <span className="tabular w-5 text-center font-mono text-sm font-semibold" aria-live="polite">
            {qty}
          </span>
          <button type="button" aria-label="Increase quantity" onClick={() => onQty(Math.min(20, qty + 1))} className="flex h-full w-10 items-center justify-center">
            <Plus className="size-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="lift flex h-12 flex-1 items-center justify-between rounded-full pl-5 pr-5 text-[12px] font-bold uppercase tracking-[0.14em] hover:shadow-[0_14px_30px_rgba(42,20,23,0.25)]"
          style={{ background: p.chipActiveBg, color: p.chipActiveInk }}
        >
          Add to bag
          <span className="tabular font-sans text-[15px] tracking-normal">{formatINR(price * qty)}</span>
        </button>
      </div>
    </aside>
  )
}
