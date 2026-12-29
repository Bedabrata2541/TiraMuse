import { getLenis } from './smoothScroll'

export type SectionId = 'showcase' | 'story' | 'build' | 'collection'

export const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'showcase', label: 'Showcase' },
  { id: 'story', label: 'Story' },
  { id: 'build', label: 'Build Yours' },
  { id: 'collection', label: 'Collection' },
]

export function scrollToSection(id: SectionId) {
  const el = document.getElementById(id)
  if (!el) return
  const lenis = getLenis()
  if (lenis) {
    lenis.scrollTo(el, { duration: 1.5, easing: (t: number) => 1 - Math.pow(1 - t, 4) })
    return
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: reduced ? 'auto' : 'smooth' })
}

export function garnishKindFor(id: string): 'round' | 'bean' | 'leaf' {
  if (id === 'velvet') return 'bean'
  if (id === 'matcha') return 'leaf'
  return 'round'
}

/** The section whose box contains the viewport's vertical midpoint. */
export function sectionAtViewportCenter(): SectionId | null {
  const mid = window.innerHeight * 0.5
  for (const s of SECTIONS) {
    const el = document.getElementById(s.id)
    if (!el) continue
    const r = el.getBoundingClientRect()
    if (r.top <= mid && r.bottom > mid) return s.id
  }
  return null
}
