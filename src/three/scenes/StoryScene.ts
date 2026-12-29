import * as THREE from 'three'
import type { SceneController, Stage } from '../stage'
import {
  Surf,
  buildGarnish,
  buildLayer,
  createContactShadow,
  createEspressoCup,
  createGiftBox,
  createGlass,
  createOrbitRing,
  createPedestal,
  createPipingBag,
  createShadowCatcher,
  createSieve,
  createVessel,
  layerMaterial,
  surfacePlacer,
  type GiftBox,
  type GlassRig,
  type LayerObject,
  type OrbitRing,
} from '../models'
import { LiquidRope, Particles, damp, smooth } from '../effects'

/* Camera rides one continuous spline through the four chapters (c = 0..4). */
const CAM_POS = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(1.7, 2.0, 6.5),
    new THREE.Vector3(0.3, 2.15, 6.7),
    new THREE.Vector3(-1.5, 2.35, 6.3),
    new THREE.Vector3(0.7, 3.45, 6.1),
    new THREE.Vector3(0.3, 2.3, 8.3),
  ],
  false,
  'centripetal',
)
const CAM_TARGET = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 1.4, 0),
    new THREE.Vector3(0, 1.45, 0),
    new THREE.Vector3(0, 1.5, 0),
    new THREE.Vector3(0, 1.4, 0),
    new THREE.Vector3(0, 1.0, 0),
  ],
  false,
  'centripetal',
)

const SPONGE_DRY = new THREE.Color('#ffffff')
const SPONGE_WET = new THREE.Color('#8A5A44')
const POUR_TILT = 1.3
const LIP_Y = 2.58
const LIP_X = 0.14
const TIP_Y = 2.5
const SIEVE_Y = 2.75

export class StoryScene implements SceneController {
  private stage: Stage
  private vessel = createVessel('tumbler')
  private root = new THREE.Group()
  private dessert = new THREE.Group()
  private glass: GlassRig
  private gift: GiftBox
  private soak: LayerObject
  private sponge: LayerObject
  private cream: LayerObject
  private veil: LayerObject
  private dust: LayerObject
  private garnish: THREE.Group
  private orbit: OrbitRing
  private cup: { group: THREE.Group; lip: THREE.Vector3 }
  private bag: THREE.Group
  private sieve: THREE.Group
  private espresso: LiquidRope
  private mascarpone: LiquidRope
  private lipPos = new THREE.Vector3(LIP_X, LIP_Y, 0)
  private particles = new Particles(900)
  private target = 0
  private p = 0
  private lastC = 0
  private aspect = 1.6
  private pointer = new THREE.Vector2()
  private smoothPointer = new THREE.Vector2()
  private onPointer: (e: PointerEvent) => void
  private camPos = new THREE.Vector3()
  private camTarget = new THREE.Vector3()
  private tmp = new THREE.Vector3()
  private highlight = 0
  private espOn = false
  private creamOn = false
  private rainOn = false

  constructor(stage: Stage) {
    this.stage = stage
    const bank = stage.bank
    bank.warm(['#3E1E16'])
    const v = this.vessel
    const fl = v.floorY

    this.glass = createGlass(bank, v, { rim: '#FFE3EA' })
    const pedestal = createPedestal(bank, 2.5)
    this.gift = createGiftBox(bank)
    this.gift.group.position.x = 4
    this.gift.group.visible = false

    this.soak = buildLayer(v, { id: 'soak', kind: 'soak', y0: fl, y1: fl + 0.075, inset: 0.034 }, layerMaterial(bank, 'soak', { color: '#2B140B' }))
    this.sponge = buildLayer(
      v,
      { id: 'savoiardi', kind: 'sponge', y0: fl, y1: fl + 0.42, inset: 0.044, top: Surf.lumpy(0.03, 3) },
      layerMaterial(bank, 'sponge', { sponge: 'classic', tint: '#ffffff' }),
    )
    this.cream = buildLayer(
      v,
      {
        id: 'mascarpone',
        kind: 'cream',
        y0: fl + 0.37,
        y1: 1.36,
        inset: 0.04,
        bottom: Surf.wave(0.02, 5),
        top: Surf.flatDome(0.03),
      },
      layerMaterial(bank, 'cream', { color: '#F7F1E6', specks: true }),
    )
    this.veil = buildLayer(
      v,
      { id: 'swirl', kind: 'swirl', y0: 1.08, y1: 1.15, inset: 0.016, bottom: Surf.wave(0.05, 7), top: Surf.waveTop(0.05, 9) },
      layerMaterial(bank, 'swirl', { swirlA: '#5A3022', swirlB: '#F4EBDD', swirlStyle: 'veil' }),
    )
    const dustDef = { id: 'dust', kind: 'dust' as const, y0: 1.31, y1: 1.46, inset: 0.036, bottom: Surf.wave(0.015, 11), top: Surf.dome(0.13, 0.018, 13) }
    this.dust = buildLayer(v, dustDef, layerMaterial(bank, 'dust', { color: '#3E1E16' }))
    this.garnish = buildGarnish(bank, ['chocoCurl', 'coffeeBean', 'coffeeBean', 'coffeeBean', 'biscuit'], surfacePlacer(v, dustDef), 17).group

    const contact = createContactShadow(bank, 2.3, 2.3, 0.34)
    contact.position.y = 0.003
    this.dessert.add(contact, this.glass.group, this.soak.group, this.sponge.group, this.cream.group, this.veil.group, this.dust.group, this.garnish)
    this.orbit = createOrbitRing(bank, ['coffeeBean', 'chocoCurl', 'biscuit', 'coffeeBean', 'chocoCurl', 'coffeeBean'], '#3A1A10', 51)

    this.cup = createEspressoCup()
    this.cup.group.scale.setScalar(1.15)
    this.bag = createPipingBag()
    this.sieve = createSieve(bank)
    this.cup.group.visible = this.bag.visible = this.sieve.visible = false

    this.espresso = new LiquidRope(bank)
    this.mascarpone = new LiquidRope(bank)
    const floor = createContactShadow(bank, 4.2, 4.2, 0.22)
    floor.position.y = -0.199
    this.root.add(
      pedestal,
      this.gift.group,
      this.dessert,
      this.orbit.group,
      this.cup.group,
      this.bag,
      this.sieve,
      this.espresso.group,
      this.mascarpone.group,
      this.particles.mesh,
    )
    const catcher = createShadowCatcher(16, 0.16)
    catcher.position.y = -0.2
    stage.scene.add(this.root, catcher, floor)

    this.onPointer = (e: PointerEvent) => {
      this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', this.onPointer, { passive: true })
    this.applyState(0, 0, 0)
  }

  setProgress(p: number) {
    this.target = Math.min(1, Math.max(0, p))
  }

  resize(w: number, h: number) {
    this.aspect = w / h
  }

  /** Enter/exit envelope for a tool: 0 = offstage, 1 = in position. */
  private envelope(c: number, a: number, b: number, e: number, f: number) {
    return smooth(a, b, c) * (1 - smooth(e, f, c))
  }

  private placeCup(c: number, t: number) {
    const env = this.envelope(c, 0.0, 0.16, 0.86, 1.0)
    const cup = this.cup.group
    cup.visible = env > 0.002
    if (!cup.visible) return 0
    const tilt = POUR_TILT * smooth(0.08, 0.22, c) * (1 - smooth(0.8, 0.92, c))
    cup.rotation.set(0, 0, tilt)
    // keep the pouring lip directly above the glass centre
    this.tmp.copy(this.cup.lip).multiplyScalar(cup.scale.x).applyEuler(cup.rotation)
    const away = 1 - env
    const bob = this.stage.reducedMotion ? 0 : Math.sin(t * 1.4) * 0.008
    cup.position.set(LIP_X - this.tmp.x + away * 2.4, LIP_Y - this.tmp.y + away * 1.2 + bob, -this.tmp.z)
    this.lipPos.set(LIP_X + away * 2.4, LIP_Y + away * 1.2 + bob, 0)
    return tilt / POUR_TILT
  }

  private placeBag(c: number, t: number, creamG: number) {
    const env = this.envelope(c, 1.0, 1.12, 1.87, 1.95)
    this.bag.visible = env > 0.002 && c < 1.95
    if (!this.bag.visible) return
    // tip traces a tightening spiral while piping
    const spiral = 0.26 * (1 - creamG * 0.85)
    const a = t * 3.2
    const x = Math.cos(a) * spiral
    const z = Math.sin(a) * spiral
    // enters and leaves straight up, out of frame, so it never reads as spilled cream
    this.bag.position.set(x, TIP_Y + (1 - env) * 3, z)
    this.bag.rotation.set(z * 0.5, 0, -x * 0.5)
    this.mascarpone.source.set(this.bag.position.x, this.bag.position.y - 0.005, this.bag.position.z)
  }

  private placeSieve(c: number, t: number) {
    const env = this.envelope(c, 2.0, 2.12, 2.84, 3.0)
    this.sieve.visible = env > 0.002
    if (!this.sieve.visible) return false
    const shaking = smooth(2.08, 2.14, c) * (1 - smooth(2.78, 2.84, c))
    const still = this.stage.reducedMotion
    this.sieve.position.set(
      (still ? 0 : Math.sin(t * 24) * 0.025 * shaking) + (1 - env) * 2.4,
      SIEVE_Y + (1 - env) * 1.2,
      still ? 0 : Math.cos(t * 19) * 0.012 * shaking,
    )
    this.sieve.rotation.set(0.12, -0.5, (still ? 0 : Math.sin(t * 24) * 0.04 * shaking) + (1 - env) * 0.4)
    return shaking > 0.5
  }

  private applyState(c: number, dt: number, t: number) {
    const fl = this.vessel.floorY
    const reduced = this.stage.reducedMotion

    // Chapter 1: espresso from a tilted cup soaks the dry savoiardi
    const pour = this.placeCup(c, t)
    const soakG = smooth(0.18, 0.84, c)
    this.soak.group.scale.y = Math.max(0.001, soakG)
    this.sponge.material.color.copy(SPONGE_DRY).lerp(SPONGE_WET, soakG)

    // Chapter 2: piping bag spirals mascarpone into the glass
    const creamG = smooth(1.12, 1.86, c)
    this.placeBag(c, t, creamG)
    this.cream.group.visible = creamG > 0.003
    this.cream.group.scale.y = Math.max(0.001, creamG)
    const veilG = smooth(1.55, 1.9, c)
    // the thin veil read as blotches through the glass; keep the cream clean
    this.veil.group.visible = false
    this.veil.group.scale.set(1, Math.max(0.001, veilG), 1)

    // Chapter 3: a shaken sieve rains cacao into a velvet dome
    const sifting = this.placeSieve(c, t)
    const dustG = smooth(2.14, 2.8, c)
    this.dust.group.visible = dustG > 0.003
    this.dust.group.scale.y = Math.max(0.001, dustG)
    const garnishG = smooth(2.82, 3.02, c)
    this.garnish.visible = garnishG > 0.003
    this.garnish.scale.setScalar(Math.max(0.001, garnishG))
    this.garnish.position.y = (1 - garnishG) * 0.45

    const hl = smooth(2.0, 2.3, c) * (1 - smooth(2.75, 3.0, c))
    this.highlight = damp(this.highlight, hl, 4, dt || 1)
    // no self-illumination: lit cream must stay visibly behind the glass wall

    // Chapter 4: the finished glass glides into the keepsake box
    const slide = smooth(3.0, 3.38, c)
    const settle = smooth(3.4, 3.88, c)
    const lift = smooth(3.0, 3.32, c) * (1 - settle)
    this.gift.group.visible = slide > 0.002
    this.gift.group.position.x = (1 - slide) * 4.2
    this.gift.setLid(slide)
    this.dessert.position.y = lift * 1.05 + settle * this.gift.floor
    this.dessert.position.x = 0
    const orbitG = smooth(3.45, 3.95, c)
    this.orbit.group.visible = orbitG > 0.003
    this.orbit.update(t, dt, orbitG, reduced)
    if (!reduced) this.orbit.group.rotation.y += dt * 0.06

    // Streams follow their tools
    const wantEsp = pour > 0.75 && c < 0.88
    if (wantEsp !== this.espOn) {
      this.espOn = wantEsp
      if (wantEsp)
        this.espresso.start({
          color: '#2A1208',
          kind: 'liquid',
          radius: 0.03,
          landY: fl + 0.42,
          source: this.lipPos,
          velocity: new THREE.Vector3(-0.32, -0.12, 0),
        })
      else this.espresso.stop()
    }
    if (wantEsp) {
      this.espresso.landY = fl + 0.42
      this.espresso.source.copy(this.lipPos)
    }
    const wantCream = c > 1.12 && c < 1.86
    const creamTop = Math.max(fl + 0.42, this.cream.def.y0 + (this.cream.def.y1 - this.cream.def.y0) * creamG)
    if (wantCream !== this.creamOn) {
      this.creamOn = wantCream
      if (wantCream)
        this.mascarpone.start({
          color: '#F6EFE2',
          kind: 'cream',
          radius: 0.046,
          landY: creamTop,
          source: new THREE.Vector3(this.bag.position.x, this.bag.position.y - 0.005, this.bag.position.z),
          velocity: new THREE.Vector3(0, -0.55, 0),
        })
      else this.mascarpone.stop()
    }
    if (wantCream) this.mascarpone.landY = creamTop

    if (sifting !== this.rainOn) {
      this.rainOn = sifting
      if (sifting) {
        this.particles.startRain({
          colors: ['#3E1E16', '#4A2618', '#5A3022', '#33170F'],
          rate: reduced ? 70 : 340,
          radius: 0.36,
          fromY: SIEVE_Y - 0.18,
          landY: () => this.dust.def.y1 + 0.1 * this.dust.group.scale.y,
          containerR: 0.8,
        })
      } else this.particles.stopRain()
    }
    if (this.lastC < 2.4 && c >= 2.4 && !reduced) {
      this.particles.burst({
        colors: ['#3E1E16', '#5A3022', '#6B3A26'],
        count: 120,
        origin: new THREE.Vector3(0, this.dust.def.y1 + 0.1, 0),
        speed: 1.1,
        up: 0.9,
        floorY: this.dust.def.y1 + 0.02,
        size: 0.014,
      })
    }
    this.lastC = c
  }

  private cameraFor(c: number) {
    const u = Math.min(1, Math.max(0, c / 4))
    CAM_POS.getPoint(u, this.camPos)
    CAM_TARGET.getPoint(u, this.camTarget)
    const pull = this.aspect < 1 ? Math.min(2.2, 1.0 / this.aspect) : 1
    const dir = this.tmp.copy(this.camPos).sub(this.camTarget).multiplyScalar(pull)
    const xShift = this.aspect >= 1.05 ? -0.95 * Math.min(1.4, this.aspect / 1.6) : 0
    const yShift = this.aspect < 1 ? -0.35 : 0
    this.camTarget.x += xShift
    this.camTarget.y += yShift
    this.camPos.copy(this.camTarget).add(dir)
    this.camPos.x += this.smoothPointer.x * 0.22
    this.camPos.y -= this.smoothPointer.y * 0.12
  }

  update(dt: number, t: number) {
    this.p = this.stage.reducedMotion ? this.target : damp(this.p, this.target, 4, dt)
    const c = this.p * 4
    this.smoothPointer.x = damp(this.smoothPointer.x, this.pointer.x, 2, dt)
    this.smoothPointer.y = damp(this.smoothPointer.y, this.pointer.y, 2, dt)
    this.applyState(c, dt, t)
    this.espresso.update(dt, t)
    this.mascarpone.update(dt, t)
    this.particles.update(dt)

    this.cameraFor(c)
    const cam = this.stage.camera
    cam.position.copy(this.camPos)
    cam.lookAt(this.camTarget)

    const dark = smooth(2.0, 2.3, c) * (1 - smooth(2.75, 3.05, c))
    this.stage.lights.rim.color.setRGB(1, 0.89 - dark * 0.18, 0.92 - dark * 0.15)
    this.stage.lights.rim.intensity = 2.1 + dark * 1.6
    this.glass.setRim(dark > 0.5 ? '#F4B6C4' : '#FFE3EA')
    this.glass.update(cam)
  }

  dispose() {
    window.removeEventListener('pointermove', this.onPointer)
    this.espresso.dispose()
    this.mascarpone.dispose()
  }
}
