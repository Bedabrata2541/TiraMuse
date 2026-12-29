import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { VarietyId } from '../data/varieties'

export interface Swatch {
  sponge: string
  cream: string
  swirl: string | null
  dust: string
  garnish: string
}

export interface CartItem {
  id: string
  kind: 'preset' | 'custom'
  name: string
  subtitle: string
  unitPrice: number
  qty: number
  details: string[]
  swatch: Swatch
  varietyId?: VarietyId
}

export type NewCartItem = Omit<CartItem, 'id' | 'qty'> & { qty?: number }

interface CartCtx {
  items: CartItem[]
  count: number
  subtotal: number
  isOpen: boolean
  open: () => void
  close: () => void
  add: (item: NewCartItem) => void
  setQty: (id: string, qty: number) => void
  remove: (id: string) => void
  clear: () => void
}

const STORAGE_KEY = 'tiramuse.bag.v1'
const Ctx = createContext<CartCtx | null>(null)

function isCartItem(x: unknown): x is CartItem {
  if (!x || typeof x !== 'object') return false
  const o = x as Record<string, unknown>
  return (
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    typeof o.unitPrice === 'number' &&
    typeof o.qty === 'number' &&
    Array.isArray(o.details) &&
    !!o.swatch &&
    typeof o.swatch === 'object'
  )
}

function load(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isCartItem) : []
  } catch {
    return []
  }
}

function signature(i: Pick<CartItem, 'name' | 'details' | 'unitPrice'>): string {
  return `${i.name}|${i.unitPrice}|${i.details.join('·')}`
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load)
  const [isOpen, setOpen] = useState(false)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      /* storage may be unavailable (private mode); cart still works in memory */
    }
  }, [items])

  const add = useCallback((item: NewCartItem) => {
    setItems((prev) => {
      const sig = signature(item)
      const hit = prev.find((p) => signature(p) === sig)
      const qty = Math.max(1, item.qty ?? 1)
      if (hit) return prev.map((p) => (p === hit ? { ...p, qty: Math.min(20, p.qty + qty) } : p))
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
      return [...prev, { ...item, id, qty }]
    })
  }, [])

  const setQty = useCallback((id: string, qty: number) => {
    setItems((prev) => (qty <= 0 ? prev.filter((p) => p.id !== id) : prev.map((p) => (p.id === id ? { ...p, qty: Math.min(20, qty) } : p))))
  }, [])

  const remove = useCallback((id: string) => setItems((prev) => prev.filter((p) => p.id !== id)), [])
  const clear = useCallback(() => setItems([]), [])
  const open = useCallback(() => setOpen(true), [])
  const close = useCallback(() => setOpen(false), [])

  const value = useMemo<CartCtx>(() => {
    const count = items.reduce((s, i) => s + i.qty, 0)
    const subtotal = items.reduce((s, i) => s + i.qty * i.unitPrice, 0)
    return { items, count, subtotal, isOpen, open, close, add, setQty, remove, clear }
  }, [items, isOpen, open, close, add, setQty, remove, clear])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useCart(): CartCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
