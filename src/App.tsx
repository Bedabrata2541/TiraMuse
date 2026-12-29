import { useCallback, useEffect, useState } from 'react'
import Navbar from './components/Navbar'
import HeroStage from './components/HeroStage'
import StoryScroll from './components/StoryScroll'
import BuilderStudio from './components/BuilderStudio'
import CollectionGrid from './components/CollectionGrid'
import CartDrawer from './components/CartDrawer'
import Footer from './components/Footer'
import LoadingVeil from './components/LoadingVeil'
import { CartProvider } from './context/CartContext'
import { ToastProvider } from './context/ToastContext'
import { scrollToSection, sectionAtViewportCenter, type SectionId } from './lib/sections'
import { initSmoothScroll } from './lib/smoothScroll'

export default function App() {
  const [variety, setVariety] = useState(0)
  const [active, setActive] = useState<SectionId>('showcase')
  const [heroReady, setHeroReady] = useState(false)

  const markReady = useCallback(() => setHeroReady(true), [])

  // Never trap visitors behind the veil, even if WebGL is slow to compile.
  useEffect(() => {
    const t = window.setTimeout(markReady, 7000)
    return () => window.clearTimeout(t)
  }, [markReady])

  useEffect(() => initSmoothScroll(), [])

  // Active nav item follows whichever section sits under the viewport centre.
  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const id = sectionAtViewportCenter()
      if (id) setActive((prev) => (prev === id ? prev : id))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  const inspect = useCallback((i: number) => {
    setVariety(i)
    scrollToSection('showcase')
  }, [])

  return (
    <ToastProvider>
      <CartProvider>
        <LoadingVeil ready={heroReady} />
        <Navbar active={active} />
        <main>
          <HeroStage index={variety} onIndexChange={setVariety} onReady={markReady} />
          <StoryScroll />
          <BuilderStudio />
          <CollectionGrid onInspect={inspect} />
        </main>
        <Footer />
        <CartDrawer />
      </CartProvider>
    </ToastProvider>
  )
}
