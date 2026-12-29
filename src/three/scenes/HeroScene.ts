import * as THREE from 'three'
import gsap from 'gsap'
import type { SceneController, Stage } from '../stage'
import {
  Surf,
  buildGarnish,
  buildLayer,
  clearGroup,
  createGiftBox,
  createGlass,
  createOrbitRing,
  createPedestal,
  createContactShadow,
  createShadowCatcher,
  createTableProps,
  createVessel,
  disposeObject,
  layerMaterial,
  surfacePlacer,
  type GiftBox,
  type GlassRig,
  type LayerDef,
  type LayerObject,
  type OrbitRing,
} from '../models'
import { Spring, damp } from '../effects'
import {
  SOAK_OPTIONS,
  type GarnishKind,
  type HeroConfig,
  type Variety,
} from '../../data/varieties'

export interface CalloutPoint {
  id: string
  label: string
  detail: string
  x: number
  y: number
  side: 'left' | 'right'
}

const LAYER_LABELS: Record<string, string> = {
  soak: 'Soak',
  savoiardi: 'Savoiardi',
  mascarpone: 'Mascarpone',
  swirl: 'Swirl ribbon',
  dust: 'Dust dome',
  garnish: 'Top garnish',
}

const EXPLODE_ORDER = ['soak', 'savoiardi', 'mascarpone', 'swirl', 'dust', 'garnish']

function mixHex(a: string, b: string, t: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`
}

function shadeHex(hex: string, l: number): string {
  const c = new THREE.Color(hex)
  c.offsetHSL(0, 0, l)
  return `#${c.getHexString()}`
}

export class HeroScene implements SceneController {
  onCallouts?: (points: CalloutPoint[], strength: number) => void

  private stage: Stage
  private vessel = createVessel('tumbler')
  private root = new THREE.Group()
  private dessert = new THREE.Group()
  private contents = new THREE.Group()
  private glass: GlassRig
  private pedestal: THREE.Mesh
  private props: THREE.Group
  private gift: GiftBox
  private orbit: OrbitRing | null = null
  private layers: LayerObject[] = []
  private garnish: THREE.Group | null = null
  private springs = new Map<string, Spring>()
  private glassFade = new Spring(1, 90, 16)
  private targetShift = new Spring(0, 70, 15)
  private sizeScale = new Spring(1, 110, 14)
  private giftReveal = new Spring(0, 90, 13)
  private orbitFade = { v: 1 }
  private explode = false
  private calloutMode: 'alternate' | 'right' = 'right'
  private variety: Variety
  private config: HeroConfig
  private pointer = new THREE.Vector2()
  private smoothPointer = new THREE.Vector2()
  private baseTarget = new THREE.Vector3(0, 0.9, 0)
  private baseDir = new THREE.Vector3(0, 0.42, 6.4)
  private baseDistance = 6.4
  private swapTl: gsap.core.Timeline | null = null
  private tmp = new THREE.Vector3()
  private right = new THREE.Vector3()
  private onPointer: (e: PointerEvent) => void
  private floorShadow: THREE.Mesh
  private dragging = false
  private turntable = 0
  private spin = 0
  private spinSpeed = 0
  private hovering = false
  private raycaster = new THREE.Raycaster()
  private ndc = new THREE.Vector2()
  private onDragStart = () => {
    this.dragging = true
  }
  private onDragEnd = () => {
    this.dragging = false
  }
  private onDbl: () => void

  constructor(stage: Stage, variety: Variety, config: HeroConfig) {
    this.stage = stage
    this.variety = variety
    this.config = config
    stage.bank.warm(['#3E1E16', '#B83B5E', '#5C7C38', '#3A1418'])

    this.glass = createGlass(stage.bank, this.vessel, { rim: variety.palette.rim })
    this.pedestal = createPedestal(stage.bank, 2.5)
    this.props = createTableProps(stage.bank)
    this.gift = createGiftBox(stage.bank)
    this.gift.group.visible = false
    this.gift.group.scale.setScalar(0.001)
    this.gift.setLid(1)

    const contact = createContactShadow(stage.bank, 2.25, 2.25, 0.36)
    contact.position.y = 0.003
    this.dessert.add(contact, this.glass.group, this.contents)
    this.root.add(this.pedestal, this.props, this.gift.group, this.dessert)
    const catcher = createShadowCatcher(16, 0.14)
    catcher.position.y = -0.42
    this.floorShadow = createContactShadow(stage.bank, 4.4, 4.4, 0.24)
    this.floorShadow.position.y = -0.419
    stage.scene.add(this.root, catcher, this.floorShadow)
    stage.controls?.addEventListener('start', this.onDragStart)
    stage.controls?.addEventListener('end', this.onDragEnd)

    EXPLODE_ORDER.forEach((id) => this.springs.set(id, new Spring(0, 95, 15)))
    this.buildContents()
    this.buildOrbit()
    this.applyRim(variety.palette.rim, false)

    this.onPointer = (e: PointerEvent) => {
      this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
      this.hovering = this.hitTest(e.clientX, e.clientY)
    }
    stage.canvas.addEventListener('pointerleave', this.onLeave)
    this.onDbl = () => this.resetCamera()
    window.addEventListener('pointermove', this.onPointer, { passive: true })
    stage.canvas.addEventListener('dblclick', this.onDbl)
  }

  private onLeave = () => {
    this.hovering = false
  }

  /** True when the cursor is over the jar, its coaster or its props. */
  private hitTest(x: number, y: number): boolean {
    const rect = this.stage.canvas.getBoundingClientRect()
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return false
    this.ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.ndc, this.stage.camera)
    return this.raycaster.intersectObjects([this.glass.group, this.contents, this.pedestal], true).length > 0
  }

  /* ---------- recipe -> geometry ---------- */

  private layerDefs(): { def: LayerDef; look: Parameters<typeof layerMaterial>[2] }[] {
    const v = this.vessel
    const r = this.variety.recipe
    const c = this.config
    const fl = v.floorY
    const creamTop = 1.36 + (c.cream === 'cloudy' ? 0.07 : c.cream === 'dense' ? -0.05 : 0)
    const soakTint = mixHex(r.soakTint, SOAK_OPTIONS.find((o) => o.id === c.soak)?.tint ?? r.soakTint, 0.55)
    const sweetL = c.sweetness === 'less' ? -0.035 : c.sweetness === 'extra' ? 0.04 : 0
    const creamColor = c.cream === 'cloudy' ? mixHex(r.cream, '#FFFFFF', 0.4) : c.cream === 'dense' ? mixHex(r.cream, '#F1DFC0', 0.35) : r.cream
    const crest = c.finish.includes('crest')
    const swirlH = r.swirlStyle === 'veil' ? 0.045 : 0.08
    const swirlMid = fl + 0.36 + (creamTop - fl - 0.36) * 0.55
    return [
      { def: { id: 'soak', kind: 'soak', y0: fl, y1: fl + 0.075, inset: 0.009 }, look: { color: r.soakPool } },
      {
        def: { id: 'savoiardi', kind: 'sponge', y0: fl, y1: fl + 0.42, inset: 0.014, top: Surf.lumpy(0.05, 3), side: Surf.chunks(0.035, 4, fl + 0.31) },
        look: { sponge: r.sponge, tint: soakTint },
      },
      {
        def: {
          id: 'mascarpone',
          kind: 'cream',
          y0: fl + 0.37,
          y1: creamTop,
          inset: 0.011,
          bottom: Surf.wave(0.04, 5),
          top: Surf.flatDome(0.03),
          side: Surf.soft(0.008, 6),
        },
        look: { color: creamColor, specks: r.creamSpecks },
      },
      {
        def: {
          id: 'swirl',
          kind: 'swirl',
          y0: swirlMid - swirlH,
          y1: swirlMid + swirlH,
          inset: 0.007,
          bottom: Surf.wave(0.05, 7),
          top: Surf.waveTop(0.05, 9),
        },
        look: { swirlA: r.swirlA, swirlB: r.swirlB, swirlStyle: r.swirlStyle },
      },
      {
        def: {
          id: 'dust',
          kind: 'dust',
          y0: creamTop - 0.05,
          y1: creamTop + 0.1,
          inset: 0.008,
          bottom: Surf.wave(0.015, 11),
          top: Surf.dome(crest ? 0.2 : 0.12, crest ? 0.05 : 0.022, 13),
        },
        look: { color: shadeHex(r.dust, sweetL) },
      },
    ]
  }

  private garnishKinds(): GarnishKind[] {
    const out = [...this.variety.recipe.garnish]
    const f = this.config.finish
    if (f.includes('curls')) out.push('chocoCurl', 'chocoCurl')
    if (f.includes('goldBean')) out.splice(1, 0, 'goldBean')
    if (f.includes('berries')) out.push('raspberry', 'strawberry', 'raspberry')
    return out
  }

  private buildContents() {
    clearGroup(this.contents)
    this.layers = []
    const defs = this.layerDefs()
    defs.forEach(({ def, look }) => {
      const layer = buildLayer(this.vessel, def, layerMaterial(this.stage.bank, def.kind, look))
      this.layers.push(layer)
      this.contents.add(layer.group)
    })
    const dustDef = defs[defs.length - 1].def
    const { group } = buildGarnish(this.stage.bank, this.garnishKinds(), surfacePlacer(this.vessel, dustDef), 17)
    this.garnish = group
    this.contents.add(group)
  }

  private buildOrbit() {
    if (this.orbit) {
      this.root.remove(this.orbit.group)
      disposeObject(this.orbit.group)
    }
    const r = this.variety.recipe
    this.orbit = createOrbitRing(this.stage.bank, r.orbit, r.syrup, 31)
    this.root.add(this.orbit.group)
  }

  private applyRim(color: string, animate: boolean) {
    this.glass.setRim(color)
    const target = new THREE.Color(color)
    const rim = this.stage.lights.rim
    if (!animate || this.stage.reducedMotion) {
      rim.color.copy(target)
      return
    }
    gsap.to(rim.color, { r: target.r, g: target.g, b: target.b, duration: 0.9, ease: 'power2.out' })
  }

  /* ---------- public API ---------- */

  setVariety(v: Variety) {
    if (v.id === this.variety.id) return
    this.variety = v
    this.applyRim(v.palette.rim, true)
    this.stage.lights.hemi.intensity = v.palette.dark ? 0.95 : 1.15
    if (this.stage.reducedMotion) {
      this.buildContents()
      this.buildOrbit()
      return
    }
    this.swapTl?.kill()
    const tl = gsap.timeline()
    this.swapTl = tl
    const spin = this.dessert.rotation.y + Math.PI * 2
    tl.to(this.dessert.scale, { x: 0.78, y: 0.78, z: 0.78, duration: 0.34, ease: 'power2.in' }, 0)
    tl.to(this.dessert.rotation, { y: spin, duration: 1.1, ease: 'power3.inOut' }, 0)
    tl.to(this.orbitFade, { v: 0, duration: 0.3, ease: 'power2.in' }, 0)
    tl.add(() => {
      this.buildContents()
      this.buildOrbit()
    }, 0.34)
    const s = this.sizeScale.target
    tl.to(this.dessert.scale, { x: s, y: s, z: s, duration: 0.7, ease: 'back.out(1.7)' }, 0.38)
    tl.to(this.orbitFade, { v: 1, duration: 0.8, ease: 'power3.out' }, 0.5)
  }

  setConfig(c: HeroConfig) {
    const prev = this.config
    this.config = c
    this.sizeScale.target = c.size === '350' ? 1.1 : 1
    this.giftReveal.target = c.size === 'gift' ? 1 : 0
    const needsRebuild =
      prev.soak !== c.soak ||
      prev.cream !== c.cream ||
      prev.sweetness !== c.sweetness ||
      prev.finish.join() !== c.finish.join()
    if (needsRebuild) this.buildContents()
  }

  setExplode(on: boolean) {
    this.explode = on
  }

  setCalloutMode(mode: 'alternate' | 'right') {
    this.calloutMode = mode
  }

  resetCamera() {
    const cam = this.stage.camera
    const controls = this.stage.controls
    const dest = this.baseTarget.clone().add(this.baseDir.clone().setLength(this.baseDistance))
    if (this.stage.reducedMotion) {
      cam.position.copy(dest)
      controls?.target.copy(this.baseTarget)
      return
    }
    gsap.to(cam.position, { x: dest.x, y: dest.y, z: dest.z, duration: 1.1, ease: 'power3.inOut' })
  }

  resize(w: number, h: number) {
    const aspect = w / h
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.stage.camera.fov / 2))
    const needHalfW = 1.45
    const needHalfH = 1.95
    this.baseDistance = Math.max(6.2, needHalfW / (tanHalf * aspect), needHalfH / tanHalf)
    // On narrow screens lift the dessert so UI below never covers it.
    this.baseTarget.set(0, aspect < 0.8 ? 0.62 : aspect < 1.2 ? 0.84 : 0.9, 0)
    const cam = this.stage.camera
    const controls = this.stage.controls
    const dir = cam.position.clone().sub(controls?.target ?? this.baseTarget)
    if (dir.lengthSq() < 0.01) dir.copy(this.baseDir)
    cam.position.copy(this.baseTarget).add(dir.setLength(this.baseDistance))
    if (controls) {
      controls.target.copy(this.baseTarget)
      controls.minDistance = this.baseDistance * 0.55
      controls.maxDistance = this.baseDistance * 1.6
    }
  }

  update(dt: number, t: number) {
    const still = this.stage.reducedMotion
    // pointer parallax + breathing float
    this.smoothPointer.x = damp(this.smoothPointer.x, this.pointer.x, 3, dt)
    this.smoothPointer.y = damp(this.smoothPointer.y, this.pointer.y, 3, dt)
    // Slow showcase rotation of the whole composition (jar, coaster, props, floating
    // ingredients). Requested explicitly, so it also runs with reduced motion; it eases
    // to a stop while the cursor is over the jar, while dragging, or in explode view.
    const idle = !this.hovering && !this.dragging && !this.explode
    this.spinSpeed = damp(this.spinSpeed, idle ? 0.16 : 0, 2.5, dt)
    this.spin += this.spinSpeed * dt
    this.root.rotation.y = this.spin + (still ? 0 : this.smoothPointer.x * 0.16)
    this.turntable = damp(this.turntable, idle ? 0.1 : 0, 2, dt)
    this.contents.rotation.y += this.turntable * dt
    if (!still) {
      this.root.rotation.x = this.smoothPointer.y * 0.05
      this.root.position.y = Math.sin(t * 1.05) * 0.045
      // floor shadow breathes with the float for a grounded, levitating feel
      const k = 1 - this.root.position.y * 1.6
      this.floorShadow.scale.setScalar(k)
      ;(this.floorShadow.material as THREE.MeshBasicMaterial).opacity = 0.24 * k
    }


    // size + gift
    const s = this.sizeScale.update(dt)
    const g = this.giftReveal.update(dt)
    if (!this.swapTl || !this.swapTl.isActive()) this.dessert.scale.setScalar(s)
    this.gift.group.visible = g > 0.01
    this.gift.group.scale.setScalar(Math.max(0.001, g))
    this.gift.setLid(0.55 + 0.45 * g)
    this.dessert.position.y = g * this.gift.floor
    this.props.visible = g < 0.5

    // explode springs
    const spacing = 0.19
    EXPLODE_ORDER.forEach((id, i) => {
      const sp = this.springs.get(id)
      if (!sp) return
      sp.target = this.explode ? i * spacing + (id === 'garnish' ? 0.12 : 0) : 0
      const off = sp.update(dt)
      if (id === 'garnish') {
        if (this.garnish) this.garnish.position.y = off
      } else {
        const layer = this.layers.find((l) => l.def.id === id)
        if (layer) layer.group.position.y = layer.def.y0 + off
      }
    })
    this.glassFade.target = this.explode ? 0.45 : 1
    this.glass.setOpacity(this.glassFade.update(dt))
    this.targetShift.target = this.explode ? 0.62 : 0
    const shift = this.targetShift.update(dt)
    const controls = this.stage.controls
    if (controls) controls.target.set(this.baseTarget.x, this.baseTarget.y + shift, this.baseTarget.z)

    // orbiting ingredients
    if (this.orbit) {
      this.orbit.group.rotation.y += dt * 0.06 * (this.spinSpeed / 0.16)
      this.orbit.update(t, dt, this.orbitFade.v * (1 - g * 0.35), still)
    }

    this.glass.update(this.stage.camera)
    this.emitCallouts()
  }

  private emitCallouts() {
    if (!this.onCallouts) return
    const strength = this.springs.get('garnish')?.value ?? 0
    const k = Math.min(1, strength / (5 * 0.19))
    if (k < 0.02) {
      this.onCallouts([], 0)
      return
    }
    const cam = this.stage.camera
    this.right.setFromMatrixColumn(cam.matrixWorld, 0).normalize()
    const pts: CalloutPoint[] = []
    const w = this.stage.width
    const h = this.stage.height
    const recipe = this.variety.recipe
    const details: Record<string, string> = {
      soak: SOAK_OPTIONS.find((o) => o.id === this.config.soak)?.label ?? 'Espresso',
      savoiardi: `${recipe.sponge === 'classic' ? 'Golden' : recipe.sponge === 'cocoa' ? 'Cocoa' : 'Matcha'} sponge`,
      mascarpone: this.config.cream === 'cloudy' ? 'Cloudy whip' : this.config.cream === 'dense' ? 'Dense set' : 'Velvet whip',
      swirl: recipe.swirlStyle === 'veil' ? 'Espresso veil' : recipe.swirlStyle === 'marble' ? 'Matcha marble' : 'Fruit ribbon',
      dust: this.config.finish.includes('crest') ? 'Extra crest' : 'Velvet cap',
      garnish: this.variety.ingredients[0],
    }
    EXPLODE_ORDER.forEach((id, i) => {
      let y: number
      let r: number
      if (id === 'garnish') {
        if (!this.garnish) return
        const dust = this.layers.find((l) => l.def.id === 'dust')
        y = (dust ? dust.def.y1 + 0.18 : 1.6) + (this.springs.get(id)?.value ?? 0)
        r = 0.45
      } else {
        const layer = this.layers.find((l) => l.def.id === id)
        if (!layer) return
        const mid = (layer.def.y0 + layer.def.y1) / 2
        y = mid + (this.springs.get(id)?.value ?? 0)
        r = this.vessel.innerR(mid)
      }
      const side: 'left' | 'right' = this.calloutMode === 'right' || i % 2 === 0 ? 'right' : 'left'
      this.tmp.set(0, y, 0)
      this.dessert.localToWorld(this.tmp)
      this.tmp.addScaledVector(this.right, (side === 'right' ? 1 : -1) * (r + 0.12))
      this.tmp.project(cam)
      pts.push({
        id,
        label: LAYER_LABELS[id],
        detail: details[id],
        x: (this.tmp.x * 0.5 + 0.5) * w,
        y: (-this.tmp.y * 0.5 + 0.5) * h,
        side,
      })
    })
    this.onCallouts(pts, k)
  }

  dispose() {
    this.swapTl?.kill()
    gsap.killTweensOf(this.stage.camera.position)
    gsap.killTweensOf(this.stage.lights.rim.color)
    window.removeEventListener('pointermove', this.onPointer)
    this.stage.canvas.removeEventListener('dblclick', this.onDbl)
    this.stage.canvas.removeEventListener('pointerleave', this.onLeave)
    this.stage.controls?.removeEventListener('start', this.onDragStart)
    this.stage.controls?.removeEventListener('end', this.onDragEnd)
  }
}
