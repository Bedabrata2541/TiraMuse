import * as THREE from 'three'
import gsap from 'gsap'
import type { SceneController, Stage } from '../stage'
import {
  Surf,
  buildGarnish,
  buildLayer,
  createGlass,
  createPedestal,
  createContactShadow,
  createShadowCatcher,
  createVessel,
  disposeObject,
  layerMaterial,
  roundedChunk,
  surfacePlacer,
  type GlassRig,
  type LayerDef,
  type LayerObject,
} from '../models'
import { mulberry32 } from '../textures'
import { LiquidRope, Particles } from '../effects'
import {
  BUILDER_STEPS,
  type BuilderStepId,
  type BuiltStep,
  type GarnishKind,
  type SpongeVariant,
} from '../../data/varieties'

export interface BuilderAnchor {
  stepId: BuilderStepId
  x: number
  y: number
}

export interface BuilderAnchors {
  layers: BuilderAnchor[]
  jarTopY: number
  jarCenterX: number
}

interface Entry {
  step: BuiltStep
  objects: THREE.Object3D[]
  mid: number
  cursorBefore: number
  revert?: () => void
}

const CROWNS: Record<string, GarnishKind[]> = {
  beans: ['coffeeBean', 'coffeeBean', 'coffeeBean', 'coffeeBean', 'coffeeBean', 'goldBean'],
  curls: ['chocoCurl', 'chocoCurl', 'chocoShard', 'chocoShard'],
  berries: ['strawberry', 'raspberry', 'raspberry', 'raspberry', 'raspberry'],
  petals: ['rosePetal', 'rosePetal', 'rosePetal', 'pistachio', 'pistachio', 'pistachio', 'pistachio', 'rosePetal'],
}

function choice(stepId: BuilderStepId, id: string) {
  return BUILDER_STEPS.find((s) => s.id === stepId)?.choices.find((c) => c.id === id)
}

export class BuilderScene implements SceneController {
  onAnchors?: (a: BuilderAnchors) => void

  private stage: Stage
  private vessel = createVessel('jar')
  private glass: GlassRig
  private contents = new THREE.Group()
  private entries: Entry[] = []
  private stream: LiquidRope
  private piping = false
  private pipeT = 0
  private particles = new Particles(520)
  private spongeMat: THREE.MeshStandardMaterial | null = null
  private dustDef: LayerDef | null = null
  private creamColor = '#F7F1E6'
  private cursor: number
  private tweens = new Set<gsap.core.Animation>()
  private pending = new Set<() => void>()
  private baseTarget = new THREE.Vector3(0, 0.92, 0)
  private baseDistance = 6.2
  private tmp = new THREE.Vector3()
  private right = new THREE.Vector3()
  private onDbl: () => void
  private seed = 1

  constructor(stage: Stage) {
    this.stage = stage
    const bank = stage.bank
    bank.warm(['#3E1E16', '#B83B5E', '#5C7C38'])
    this.cursor = this.vessel.floorY
    this.glass = createGlass(bank, this.vessel, { graduations: true, rim: '#FFE6EC' })
    const pedestal = createPedestal(bank, 2.15, 0.17)
    const catcher = createShadowCatcher(18, 0.17)
    catcher.position.y = -0.17
    this.stream = new LiquidRope(bank)
    const contact = createContactShadow(bank, 1.9, 1.9, 0.3)
    contact.position.y = 0.003
    const floor = createContactShadow(bank, 3.4, 3.4, 0.2)
    floor.position.y = -0.168
    stage.scene.add(pedestal, catcher, contact, floor, this.glass.group, this.contents, this.stream.group, this.particles.mesh)
    this.onDbl = () => this.resetCamera()
    stage.canvas.addEventListener('dblclick', this.onDbl)
  }

  /* ---------- helpers ---------- */

  private track<T extends gsap.core.Animation>(t: T): T {
    this.tweens.add(t)
    const prev = t.eventCallback('onComplete') as (() => void) | null | undefined
    t.eventCallback('onComplete', () => {
      this.tweens.delete(t)
      prev?.()
    })
    return t
  }

  private wait(sec: number, animate: boolean): Promise<void> {
    if (!animate) return Promise.resolve()
    return new Promise((resolve) => {
      const done = () => {
        this.pending.delete(done)
        resolve()
      }
      this.pending.add(done)
      this.track(gsap.delayedCall(sec, done))
    })
  }

  private grow(obj: THREE.Object3D, duration: number, ease: string, animate: boolean, delay = 0, onUpdate?: () => void) {
    if (!animate) {
      obj.scale.y = 1
      onUpdate?.()
      return
    }
    obj.scale.y = 0.001
    this.track(gsap.to(obj.scale, { y: 1, duration, ease, delay, onUpdate }))
  }

  private addLayer(def: LayerDef, mat: THREE.MeshStandardMaterial): LayerObject {
    const layer = buildLayer(this.vessel, def, mat)
    this.contents.add(layer.group)
    return layer
  }

  /* ---------- public API ---------- */

  addStep(step: BuiltStep, animate = !this.stage.reducedMotion): Promise<void> {
    const bank = this.stage.bank
    const fl = this.vessel.floorY
    const entry: Entry = { step, objects: [], mid: this.cursor, cursorBefore: this.cursor }
    this.entries.push(entry)
    const rng = mulberry32(++this.seed * 7)
    const ch = choice(step.stepId, step.choiceId)

    switch (step.stepId) {
      case 'base': {
        const variant = (['classic', 'cocoa', 'matcha'].includes(step.choiceId) ? step.choiceId : 'classic') as SpongeVariant
        const mat = layerMaterial(bank, 'sponge', { sponge: variant, tint: '#ffffff' })
        this.spongeMat = mat
        const def: LayerDef = { id: 'base', kind: 'sponge', y0: fl, y1: fl + 0.38, inset: 0.016, top: Surf.lumpy(0.05, 3), side: Surf.chunks(0.03, 4, fl + 0.28) }
        const layer = this.addLayer(def, mat)
        entry.objects.push(layer.group)
        this.grow(layer.group, 0.9, 'back.out(1.3)', animate, 0.3)
        const place = surfacePlacer(this.vessel, def)
        const chunks = new THREE.Group()
        this.contents.add(chunks)
        entry.objects.push(chunks)
        for (let i = 0; i < 8; i++) {
          const geo = roundedChunk(0.085 + rng() * 0.03, 0.05 + rng() * 0.02, 0.06 + rng() * 0.02, rng)
          const chunk = new THREE.Mesh(geo, mat)
          chunk.castShadow = true
          const th = (i / 8) * Math.PI * 2 + rng() * 0.4
          const rest = place(th, 0.28 + rng() * 0.32)
          rest.y -= 0.01
          chunk.position.copy(rest)
          chunk.rotation.set(rng() * 0.6, rng() * Math.PI, rng() * 0.6)
          chunks.add(chunk)
          if (animate) {
            const endY = chunk.position.y
            chunk.position.y = endY + 2.6 + i * 0.12
            this.track(gsap.to(chunk.position, { y: endY, duration: 0.95, ease: 'bounce.out', delay: i * 0.06 }))
            this.track(gsap.from(chunk.rotation, { x: rng() * 3, z: rng() * 3, duration: 0.95, ease: 'power2.out', delay: i * 0.06 }))
          }
        }
        this.cursor = def.y1
        entry.mid = (def.y0 + def.y1) / 2
        if (animate) {
          this.track(
            gsap.delayedCall(0.85, () =>
              this.particles.burst({
                colors: ['#E8B970', '#D9A35E', '#F3D9A8'],
                count: 46,
                origin: new THREE.Vector3(0, def.y1 + 0.05, 0),
                speed: 0.9,
                up: 1.1,
                floorY: def.y1,
                size: 0.016,
              }),
            ),
          )
        }
        return this.wait(1.45, animate)
      }

      case 'soak': {
        const color = ch?.color ?? '#3A1D10'
        const tint = new THREE.Color(ch?.accent ?? '#8A5A44')
        const def: LayerDef = { id: 'soak', kind: 'soak', y0: fl, y1: fl + 0.065, inset: 0.01 }
        const layer = this.addLayer(def, layerMaterial(bank, 'soak', { color: `#${new THREE.Color(color).multiplyScalar(0.7).getHexString()}` }))
        entry.objects.push(layer.group)
        entry.mid = fl + 0.05
        this.grow(layer.group, 1.5, 'power2.out', animate, 0.4)
        const mat = this.spongeMat
        if (mat) {
          if (animate) this.track(gsap.to(mat.color, { r: tint.r, g: tint.g, b: tint.b, duration: 1.8, ease: 'power1.inOut', delay: 0.3 }))
          else mat.color.copy(tint)
          entry.revert = () => mat.color.set('#ffffff')
        }
        if (animate) {
          this.stream.start({
            color,
            kind: 'liquid',
            radius: 0.03,
            landY: this.cursor + 0.03,
            source: new THREE.Vector3(0.05, 4.2, 0),
            velocity: new THREE.Vector3(0, -1.4, 0),
          })
          this.track(gsap.delayedCall(1.7, () => this.stream.stop()))
        }
        return this.wait(2.15, animate)
      }

      case 'cream': {
        const color = ch?.color ?? '#F7F1E6'
        this.creamColor = color
        const def: LayerDef = {
          id: 'cream',
          kind: 'cream',
          y0: this.cursor - 0.05,
          y1: this.cursor + 0.46,
          inset: 0.012,
          bottom: Surf.wave(0.035, 5),
          top: Surf.flatDome(0.035),
          side: Surf.soft(0.007, 6),
        }
        const layer = this.addLayer(def, layerMaterial(bank, 'cream', { color, specks: step.choiceId === 'vanilla' }))
        entry.objects.push(layer.group)
        entry.mid = (def.y0 + def.y1) / 2
        this.cursor = def.y1
        if (animate) {
          this.piping = true
          this.pipeT = 0
          this.stream.start({
            color,
            kind: 'cream',
            radius: 0.05,
            landY: def.y0 + 0.02,
            source: new THREE.Vector3(0.2, 3.6, 0),
            velocity: new THREE.Vector3(0, -0.8, 0),
          })
        }
        this.grow(layer.group, 1.9, 'power1.inOut', animate, 0.25, () => {
          this.stream.landY = def.y0 + (def.y1 - def.y0) * layer.group.scale.y + 0.01
        })
        if (animate)
          this.track(
            gsap.delayedCall(2.05, () => {
              this.stream.stop()
              this.piping = false
            }),
          )
        return this.wait(2.45, animate)
      }

      case 'swirl': {
        if (step.choiceId === 'skip' || !ch) return this.wait(0.2, animate)
        const def: LayerDef = {
          id: 'swirl',
          kind: 'swirl',
          y0: this.cursor - 0.04,
          y1: this.cursor + 0.16,
          inset: 0.009,
          bottom: Surf.wave(0.04, 7),
          top: Surf.waveTop(0.045, 9),
        }
        const layer = this.addLayer(
          def,
          layerMaterial(bank, 'swirl', { swirlA: ch.color, swirlB: this.creamColor, swirlStyle: step.choiceId === 'matcha' ? 'marble' : 'ribbon' }),
        )
        entry.objects.push(layer.group)
        entry.mid = (def.y0 + def.y1) / 2
        this.cursor = def.y1
        if (animate)
          this.stream.start({
            color: ch.color,
            kind: 'liquid',
            radius: 0.028,
            landY: def.y0 + 0.02,
            source: new THREE.Vector3(-0.05, 4.2, 0),
            velocity: new THREE.Vector3(0, -1.4, 0),
          })
        this.grow(layer.group, 1.4, 'power2.inOut', animate, 0.3, () => {
          this.stream.landY = def.y0 + (def.y1 - def.y0) * layer.group.scale.y + 0.01
        })
        if (animate) this.track(gsap.delayedCall(1.6, () => this.stream.stop()))
        return this.wait(2.0, animate)
      }

      case 'dust': {
        const color = ch?.color ?? '#3E1E16'
        const def: LayerDef = {
          id: 'dust',
          kind: 'dust',
          y0: this.cursor - 0.04,
          y1: this.cursor + 0.07,
          inset: 0.007,
          bottom: Surf.wave(0.015, 11),
          top: Surf.dome(0.11, 0.02, 13),
        }
        this.dustDef = def
        const layer = this.addLayer(def, layerMaterial(bank, 'dust', { color }))
        entry.objects.push(layer.group)
        entry.mid = (def.y0 + def.y1) / 2 + 0.03
        this.cursor = def.y1 + 0.11
        this.grow(layer.group, 1.6, 'power2.out', animate, 0.35)
        if (animate) {
          const c = new THREE.Color(color)
          const light = `#${c.clone().offsetHSL(0, 0, 0.1).getHexString()}`
          const dark = `#${c.clone().offsetHSL(0, 0, -0.06).getHexString()}`
          this.particles.startRain({
            colors: [color, light, dark],
            rate: 260,
            radius: 0.55,
            fromY: 3.3,
            landY: () => def.y1 + 0.11 * layer.group.scale.y,
            containerR: 0.7,
          })
          this.track(gsap.delayedCall(1.7, () => this.particles.stopRain()))
        }
        return this.wait(2.2, animate)
      }

      case 'crown':
      default: {
        const kinds = CROWNS[step.choiceId] ?? CROWNS.beans
        const def: LayerDef = this.dustDef ?? { id: 'flat', kind: 'dust', y0: this.cursor - 0.1, y1: this.cursor, inset: 0.01 }
        const { group, pieces } = buildGarnish(bank, kinds, surfacePlacer(this.vessel, def), 23 + this.seed)
        this.contents.add(group)
        entry.objects.push(group)
        entry.mid = def.y1 + 0.16
        if (animate) {
          pieces.forEach((p, i) => {
            p.object.position.y = p.rest.y + 1.8 + i * 0.12
            this.track(gsap.to(p.object.position, { y: p.rest.y, duration: 0.9, ease: 'bounce.out', delay: 0.1 + i * 0.09 }))
          })
        }
        return this.wait(1.1 + pieces.length * 0.09, animate)
      }
    }
  }

  removeLast() {
    const entry = this.entries.pop()
    if (!entry) return
    this.stream.stop()
    this.particles.stopRain()
    entry.revert?.()
    if (entry.step.stepId === 'base') this.spongeMat = null
    if (entry.step.stepId === 'dust') this.dustDef = null
    this.cursor = entry.cursorBefore
    entry.objects.forEach((o) => {
      gsap.killTweensOf(o.scale)
      if (this.stage.reducedMotion) {
        this.contents.remove(o)
        disposeObject(o)
        return
      }
      this.track(
        gsap.to(o.scale, {
          x: 0.001,
          y: 0.001,
          z: 0.001,
          duration: 0.35,
          ease: 'power2.in',
          onComplete: () => {
            this.contents.remove(o)
            disposeObject(o)
          },
        }),
      )
    })
  }

  reset() {
    this.tweens.forEach((t) => t.kill())
    this.tweens.clear()
    this.pending.forEach((fn) => fn())
    this.pending.clear()
    this.entries = []
    for (let i = this.contents.children.length - 1; i >= 0; i--) {
      const c = this.contents.children[i]
      gsap.killTweensOf(c.scale)
      this.contents.remove(c)
      disposeObject(c)
    }
    this.spongeMat = null
    this.dustDef = null
    this.creamColor = '#F7F1E6'
    this.cursor = this.vessel.floorY
    this.stream.stop()
    this.piping = false
    this.particles.clear()
  }

  sync(steps: BuiltStep[]) {
    this.reset()
    steps.forEach((s) => void this.addStep(s, false))
  }

  resetCamera() {
    const dest = this.baseTarget.clone().add(new THREE.Vector3(0, 0.42, 6).setLength(this.baseDistance))
    if (this.stage.reducedMotion) {
      this.stage.camera.position.copy(dest)
      return
    }
    gsap.to(this.stage.camera.position, { x: dest.x, y: dest.y, z: dest.z, duration: 1, ease: 'power3.inOut' })
  }

  resize(w: number, h: number) {
    const aspect = w / h
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.stage.camera.fov / 2))
    this.baseDistance = Math.max(6.2, 1.3 / (tanHalf * aspect), 1.85 / tanHalf)
    this.baseTarget.set(0, aspect < 0.8 ? 0.42 : aspect < 1.2 ? 0.7 : 0.86, 0)
    const cam = this.stage.camera
    const controls = this.stage.controls
    const dir = cam.position.clone().sub(controls?.target ?? this.baseTarget)
    if (dir.lengthSq() < 0.01) dir.set(0, 0.42, 6)
    cam.position.copy(this.baseTarget).add(dir.setLength(this.baseDistance))
    if (controls) {
      controls.target.copy(this.baseTarget)
      controls.minDistance = this.baseDistance * 0.6
      controls.maxDistance = this.baseDistance * 1.5
    }
  }

  update(dt: number, t: number) {
    if (this.piping) {
      // nozzle circles inward so the mascarpone lands in a tightening spiral
      this.pipeT += dt
      const r = Math.max(0.04, 0.24 - this.pipeT * 0.09)
      this.stream.source.set(Math.cos(this.pipeT * 3.2) * r, 3.6, Math.sin(this.pipeT * 3.2) * r)
    }
    this.stream.update(dt, t)
    this.particles.update(dt)
    this.glass.update(this.stage.camera)
    this.emitAnchors()
  }

  private emitAnchors() {
    if (!this.onAnchors) return
    const cam = this.stage.camera
    cam.updateMatrixWorld()
    this.right.setFromMatrixColumn(cam.matrixWorld, 0).normalize()
    const w = this.stage.width
    const h = this.stage.height
    const layers: BuilderAnchor[] = []
    this.entries.forEach((e) => {
      if (e.objects.length === 0) return
      this.tmp.set(0, e.mid, 0).addScaledVector(this.right, this.vessel.outerR(e.mid) + 0.04)
      this.tmp.project(cam)
      layers.push({ stepId: e.step.stepId, x: (this.tmp.x * 0.5 + 0.5) * w, y: (-this.tmp.y * 0.5 + 0.5) * h })
    })
    this.tmp.set(0, this.vessel.height + 0.2, 0).project(cam)
    const jarTopY = (-this.tmp.y * 0.5 + 0.5) * h
    const jarCenterX = (this.tmp.x * 0.5 + 0.5) * w
    this.onAnchors({ layers, jarTopY, jarCenterX })
  }

  dispose() {
    this.reset()
    gsap.killTweensOf(this.stage.camera.position)
    this.stage.canvas.removeEventListener('dblclick', this.onDbl)
    this.stream.dispose()
  }
}
