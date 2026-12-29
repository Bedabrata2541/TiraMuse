import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CircleCheck, LoaderCircle, X } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { formatINR } from '../lib/format'

interface Props {
  open: boolean
  onClose: () => void
  delivery: number
}

type Fields = { name: string; phone: string; pincode: string; address: string }
const EMPTY: Fields = { name: '', phone: '', pincode: '', address: '' }

function validate(f: Fields): Partial<Record<keyof Fields, string>> {
  const e: Partial<Record<keyof Fields, string>> = {}
  if (f.name.trim().length < 2) e.name = 'Please share your name.'
  if (!/^[6-9]\d{9}$/.test(f.phone.replace(/\s|-/g, ''))) e.phone = 'Enter a valid 10-digit mobile number.'
  if (!/^\d{6}$/.test(f.pincode.trim())) e.pincode = 'Pincode should be 6 digits.'
  if (f.address.trim().length < 8) e.address = 'Add a little more detail so we can find you.'
  return e
}

export default function CheckoutModal({ open, onClose, delivery }: Props) {
  const { items, subtotal, clear, close: closeBag } = useCart()
  const [fields, setFields] = useState<Fields>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({})
  const [stage, setStage] = useState<'form' | 'processing' | 'done'>('form')
  const [orderNo, setOrderNo] = useState('')
  const firstRef = useRef<HTMLInputElement>(null)
  const total = subtotal + delivery

  useEffect(() => {
    if (!open) return
    setStage('form')
    setErrors({})
    const t = window.setTimeout(() => firstRef.current?.focus(), 60)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stage !== 'processing' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs = validate(fields)
    setErrors(errs)
    if (Object.keys(errs).length) return
    setStage('processing')
    window.setTimeout(() => {
      setOrderNo(`TM-${Math.floor(100000 + Math.random() * 899999)}`)
      setStage('done')
      clear()
    }, 1400)
  }

  const finish = () => {
    setFields(EMPTY)
    onClose()
    closeBag()
  }

  const field = (key: keyof Fields, label: string, props: Record<string, string | number> = {}) => (
    <label className="block">
      <span className="eyebrow text-ink-soft">{label}</span>
      <input
        ref={key === 'name' ? firstRef : undefined}
        value={fields[key]}
        onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
        aria-invalid={!!errors[key]}
        className={`mt-1.5 h-12 w-full rounded-2xl border bg-white/80 px-4 text-[15px] outline-none transition-colors focus:border-ink ${
          errors[key] ? 'border-rose-deep' : 'border-ink/12'
        }`}
        {...props}
      />
      {errors[key] && <span className="mt-1 block text-[12px] text-rose-deep">{errors[key]}</span>}
    </label>
  )

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Checkout">
      <button type="button" aria-label="Close checkout" className="absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={stage === 'processing' ? undefined : stage === 'done' ? finish : onClose} />
      <div data-lenis-prevent className="animate-fade-up relative max-h-[92svh] w-full max-w-[520px] overflow-y-auto rounded-t-[30px] bg-[#FDF5F7] p-6 shadow-2xl sm:rounded-[30px] sm:p-8">
        {stage !== 'done' ? (
          <>
            <div className="flex items-start justify-between">
              <div>
                <p className="eyebrow text-ink-soft">Checkout · simulated</p>
                <h2 className="mt-1 font-serif text-[36px] leading-none">Almost yours.</h2>
              </div>
              <button type="button" onClick={onClose} disabled={stage === 'processing'} aria-label="Close" className="flex size-10 items-center justify-center rounded-full bg-ink/5">
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={submit} noValidate className="mt-6 space-y-4">
              {field('name', 'Full name', { autoComplete: 'name' })}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.4fr_1fr]">
                {field('phone', 'Mobile', { inputMode: 'numeric', autoComplete: 'tel', placeholder: '98xxxxxxxx' })}
                {field('pincode', 'Pincode', { inputMode: 'numeric', autoComplete: 'postal-code', maxLength: 6 })}
              </div>
              {field('address', 'Delivery address', { autoComplete: 'street-address' })}
              <div className="space-y-1.5 rounded-2xl bg-white/70 p-4 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-ink-soft">
                    {items.reduce((s, i) => s + i.qty, 0)} jar{items.reduce((s, i) => s + i.qty, 0) === 1 ? '' : 's'}
                  </span>
                  <span className="tabular">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-soft">Cold-pack delivery</span>
                  <span className="tabular">{delivery === 0 ? 'Complimentary' : formatINR(delivery)}</span>
                </div>
                <div className="flex justify-between border-t border-ink/10 pt-2 font-semibold">
                  <span>Total</span>
                  <span className="tabular">{formatINR(total)}</span>
                </div>
              </div>
              <button
                type="submit"
                disabled={stage === 'processing'}
                className="lift flex h-13 w-full items-center justify-center gap-2 rounded-full bg-ink py-4 text-[14px] font-semibold text-cream hover:bg-cherry disabled:opacity-80"
              >
                {stage === 'processing' ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" /> Placing order…
                  </>
                ) : (
                  <>Place order · {formatINR(total)}</>
                )}
              </button>
              <p className="text-center text-[12px] text-ink-soft">This is a demo checkout. No payment will be taken.</p>
            </form>
          </>
        ) : (
          <div className="py-4 text-center">
            <CircleCheck className="mx-auto size-12 text-rose-deep" strokeWidth={1.4} />
            <p className="eyebrow mt-4 text-ink-soft">Order {orderNo}</p>
            <h2 className="mt-2 font-serif text-[42px] leading-none">Grazie, {fields.name.split(' ')[0] || 'friend'}.</h2>
            <p className="mx-auto mt-4 max-w-[340px] text-[15px] leading-relaxed text-ink-soft">
              Your jars are being layered now and will leave the atelier cold-packed within the hour.
            </p>
            <button type="button" onClick={finish} className="lift mt-7 inline-flex h-12 items-center rounded-full bg-ink px-8 text-[14px] font-semibold text-cream">
              Back to the atelier
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
