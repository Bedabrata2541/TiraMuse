import * as THREE from 'three'
import { TextureBank, mulberry32 } from './textures'

/* =========================================================================
   Critically-damped-ish spring used for explode view and settling motion
   ========================================================================= */

export class Spring {
  value: number
  velocity = 0
  target: number

  constructor(
    initial = 0,
    private stiffness = 120,
    private damping = 17,
  ) {
    this.value = initial
    this.target = initial
  }

  update(dt: number): number {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      const a = (this.target - this.value) * this.stiffness - this.velocity * this.damping
      this.velocity += a * h
      this.value += this.velocity * h
    }
    return this.value
  }

  snap(v: number) {
    this.value = v
    this.target = v
    this.velocity = 0
  }
}

/* =========================================================================
   Liquid rope: a physically shaped pour (gravity arc, continuity taper,
   rounded falling tip, clean break-off, ridged piped cream that coils)
   ========================================================================= */

export interface RopeStart {
  color: THREE.ColorRepresentation
  landY: number
  radius: number
  kind: 'liquid' | 'cream'
  source?: THREE.Vector3
  velocity?: THREE.Vector3
  gravity?: number
}

const FALL_RINGS = 96
const COIL_RINGS = 30
const RADIAL = 22

export class LiquidRope {
  readonly group = new THREE.Group()
  readonly source = new THREE.Vector3(0, 4.4, 0)
  readonly velocity = new THREE.Vector3(0, -1, 0)
  landY = 0
  gravity = 7

  private mesh: THREE.Mesh
  private geo: THREE.BufferGeometry
  private liquidMat: THREE.MeshPhysicalMaterial
  private creamMat: THREE.MeshPhysicalMaterial
  private flowMap: THREE.Texture
  private ripples: THREE.Mesh[] = []
  private kind: 'liquid' | 'cream' = 'liquid'
  private radius = 0.03
  private head = 0
  private tail = 0
  private active = false
  private shown = false
  private coilAmt = 0
  private lagged = new THREE.Vector3()
  private lagInit = false
  private centers: THREE.Vector3[] = []
  private radii = new Float32Array(FALL_RINGS + COIL_RINGS)
  private twist = new Float32Array(FALL_RINGS + COIL_RINGS)
  private flat = new Float32Array(FALL_RINGS + COIL_RINGS)
  private T = new THREE.Vector3()
  private N = new THREE.Vector3()
  private B = new THREE.Vector3()
  private tmp = new THREE.Vector3()

  constructor(bank: TextureBank) {
    const rings = FALL_RINGS + COIL_RINGS
    for (let i = 0; i < rings; i++) this.centers.push(new THREE.Vector3())
    const verts = rings * (RADIAL + 1)
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const uv = new Float32Array(verts * 2)
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j <= RADIAL; j++) {
        const k = i * (RADIAL + 1) + j
        uv[k * 2] = j / RADIAL
        uv[k * 2 + 1] = i / rings
      }
    }
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    const idx: number[] = []
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const a = i * (RADIAL + 1) + j
        const b = a + 1
        const c = a + RADIAL + 1
        const d = c + 1
        idx.push(a, c, b, b, c, d)
      }
    }
    this.geo.setIndex(idx)

    this.flowMap = bank.stream().clone()
    this.flowMap.needsUpdate = true
    this.flowMap.wrapS = THREE.RepeatWrapping
    this.flowMap.wrapT = THREE.RepeatWrapping
    this.flowMap.repeat.set(1, 6)
    this.liquidMat = new THREE.MeshPhysicalMaterial({
      color: '#2A1208',
      map: this.flowMap,
      roughness: 0.06,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.7,
      side: THREE.DoubleSide,
    })
    this.creamMat = new THREE.MeshPhysicalMaterial({
      color: '#F6EFE2',
      map: bank.cream(false),
      bumpMap: bank.creamBump(),
      bumpScale: 0.6,
      roughness: 0.5,
      sheen: 0.5,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color('#FFFFFF'),
      side: THREE.DoubleSide,
    })
    this.mesh = new THREE.Mesh(this.geo, this.liquidMat)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.group.add(this.mesh)

    const ringGeo = new THREE.RingGeometry(0.82, 1, 48)
    ringGeo.rotateX(-Math.PI / 2)
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }))
      r.renderOrder = 5
      this.ripples.push(r)
      this.group.add(r)
    }
    this.group.visible = false
  }

  get isRunning() {
    return this.shown
  }

  start(o: RopeStart) {
    this.kind = o.kind
    this.radius = o.radius
    this.landY = o.landY
    if (o.source) this.source.copy(o.source)
    if (o.velocity) this.velocity.copy(o.velocity)
    this.gravity = o.gravity ?? (o.kind === 'cream' ? 4.2 : 7)
    const mat = o.kind === 'cream' ? this.creamMat : this.liquidMat
    mat.color.set(o.color)
    this.mesh.material = mat
    const rc = new THREE.Color(o.color).lerp(new THREE.Color('#ffffff'), 0.45)
    this.ripples.forEach((r) => (r.material as THREE.MeshBasicMaterial).color.copy(rc))
    if (!this.shown || !this.active) {
      this.head = 0
      this.tail = 0
      this.coilAmt = 0
      this.lagInit = false
    }
    this.active = true
    this.shown = true
    this.group.visible = true
  }

  stop() {
    this.active = false
  }

  private landTime(): number {
    const vy = this.velocity.y
    const h = Math.max(0.001, this.source.y - this.landY)
    return (vy + Math.sqrt(vy * vy + 2 * this.gravity * h)) / this.gravity
  }

  private point(tau: number, out: THREE.Vector3, lag: THREE.Vector3, tauLand: number) {
    out.copy(this.source).addScaledVector(this.velocity, tau)
    out.y -= 0.5 * this.gravity * tau * tau
    const u = Math.min(1, tau / tauLand)
    out.addScaledVector(lag, Math.pow(u, 1.6))
    return out
  }

  update(dt: number, t: number) {
    if (!this.shown) return
    const tauLand = this.landTime()
    if (!this.lagInit) {
      this.lagged.copy(this.source)
      this.lagInit = true
    }
    // cream trails behind a moving nozzle like a real piped ribbon
    const lagK = this.kind === 'cream' ? 2.2 : 6
    this.lagged.lerp(this.source, 1 - Math.exp(-lagK * dt))
    const lag = this.tmp.copy(this.lagged).sub(this.source)
    const lagV = lag.clone()

    if (this.active) {
      this.head = Math.min(tauLand, this.head + dt)
    } else {
      this.head = Math.min(tauLand, this.head + dt)
      this.tail += dt
    }
    const landed = this.head >= tauLand - 1e-4
    const coilTarget = this.kind === 'cream' && landed && this.tail < tauLand ? 1 : 0
    this.coilAmt = damp(this.coilAmt, coilTarget, 5, dt)
    if (!this.active && this.tail >= tauLand && this.coilAmt < 0.02) {
      this.shown = false
      this.group.visible = false
      return
    }

    const a = Math.min(this.tail, tauLand)
    const b = Math.max(a + 1e-4, this.head)
    const vRef = Math.max(1.4, this.velocity.length())
    const exp = this.kind === 'cream' ? 0.16 : 0.38
    const wob = this.kind === 'cream' ? 0.008 : 0.005
    const tipLen = 0.07

    // coil start on the landing surface, rotating as the nozzle circles
    const coilR = this.radius * 1.9
    const phase = t * 3.4
    const landPt = this.point(tauLand, new THREE.Vector3(), lagV, tauLand)
    const coilStart = new THREE.Vector3(landPt.x + Math.cos(phase) * coilR, this.landY + this.radius * 0.7, landPt.z + Math.sin(phase) * coilR)

    for (let i = 0; i < FALL_RINGS; i++) {
      const f = i / (FALL_RINGS - 1)
      const tau = a + (b - a) * f
      const c = this.point(tau, this.centers[i], lagV, tauLand)
      const u = tau / tauLand
      // travelling wobble grows as the rope falls
      c.x += Math.sin(tau * 22 - t * 11) * wob * u
      c.z += Math.cos(tau * 17 - t * 8) * wob * u
      if (this.kind === 'cream' && this.coilAmt > 0.01) {
        const w = Math.pow(u, 6) * this.coilAmt
        c.lerp(coilStart, w)
      }
      const speed = Math.sqrt(this.velocity.x ** 2 + this.velocity.z ** 2 + (this.velocity.y - this.gravity * tau) ** 2)
      let r = this.radius * Math.pow(vRef / Math.max(vRef, speed), exp)
      if (!landed || !this.active) {
        const dh = (b - tau) / tipLen
        if (!landed) r *= 0.2 + 0.8 * Math.sqrt(Math.min(1, Math.max(0, dh)))
      }
      if (this.tail > 0) {
        const dtl = (tau - a) / tipLen
        r *= 0.15 + 0.85 * Math.sqrt(Math.min(1, Math.max(0, dtl)))
      }
      this.radii[i] = r
      this.twist[i] = tau * 9
      this.flat[i] = this.kind === 'liquid' && this.tail === 0 ? Math.max(0, 1 - tau / 0.09) * 0.9 : 0
    }
    for (let k = 0; k < COIL_RINGS; k++) {
      const i = FALL_RINGS + k
      const q = k / (COIL_RINGS - 1)
      const ang = phase + q * Math.PI * 2.2 * this.coilAmt
      const R = coilR * (1 - q * 0.35)
      this.centers[i].set(
        landPt.x + Math.cos(ang) * R,
        this.landY + this.radius * 0.7 - q * this.radius * 0.4,
        landPt.z + Math.sin(ang) * R,
      )
      const end = Math.min(1, (1 - q) / 0.25)
      this.radii[i] = this.kind === 'cream' ? this.radius * this.coilAmt * (0.25 + 0.75 * Math.sqrt(end)) : 0
      this.twist[i] = this.twist[FALL_RINGS - 1] + q * 6
      this.flat[i] = 0
    }

    // parallel-transport frames + ring vertices
    const pos = this.geo.attributes.position as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    const rings = FALL_RINGS + COIL_RINGS
    const ridges = this.kind === 'cream' ? 8 : 0
    for (let i = 0; i < rings; i++) {
      const p0 = this.centers[Math.max(0, i - 1)]
      const p1 = this.centers[Math.min(rings - 1, i + 1)]
      this.T.subVectors(p1, p0)
      if (this.T.lengthSq() < 1e-10) this.T.set(0, -1, 0)
      this.T.normalize()
      if (i === 0) {
        const ref = Math.abs(this.T.x) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)
        this.N.crossVectors(ref, this.T).normalize()
      } else {
        this.N.addScaledVector(this.T, -this.N.dot(this.T))
        if (this.N.lengthSq() < 1e-8) this.N.set(1, 0, 0)
        this.N.normalize()
      }
      this.B.crossVectors(this.T, this.N)
      const c = this.centers[i]
      const r = this.radii[i]
      const fl = this.flat[i]
      for (let j = 0; j <= RADIAL; j++) {
        const th = (j / RADIAL) * Math.PI * 2
        const rr = r * (1 + (ridges ? 0.16 * Math.cos(ridges * th + this.twist[i]) : 0))
        const cx = Math.cos(th) * rr * (1 - fl * 0.35)
        const sy = Math.sin(th) * rr * (1 + fl)
        const k = (i * (RADIAL + 1) + j) * 3
        arr[k] = c.x + this.N.x * cx + this.B.x * sy
        arr[k + 1] = c.y + this.N.y * cx + this.B.y * sy
        arr[k + 2] = c.z + this.N.z * cx + this.B.z * sy
      }
    }
    pos.needsUpdate = true
    this.geo.computeVertexNormals()
    if (this.kind === 'liquid') this.flowMap.offset.y += dt * 3

    const showRipple = this.kind === 'liquid' && landed && this.tail < tauLand
    this.ripples.forEach((rp, i) => {
      const m = rp.material as THREE.MeshBasicMaterial
      if (!showRipple) {
        m.opacity = damp(m.opacity, 0, 8, dt)
        return
      }
      const ph = (t * 1.3 + i * 0.5) % 1
      const s = this.radius * (1.6 + ph * 5)
      rp.scale.set(s, 1, s)
      rp.position.set(landPt.x, this.landY + 0.004, landPt.z)
      m.opacity = (1 - ph) * 0.32
    })
  }

  dispose() {
    this.flowMap.dispose()
    this.liquidMat.dispose()
    this.creamMat.dispose()
  }
}

/* =========================================================================
   InstancedMesh particles: dust rain, crumb bursts
   ========================================================================= */

export interface RainOptions {
  colors: string[]
  rate: number
  radius: number
  fromY: number
  landY: () => number
  containerR: number
}

export interface BurstOptions {
  colors: string[]
  count: number
  origin: THREE.Vector3
  speed: number
  up?: number
  floorY?: number
  size?: number
}

export class Particles {
  readonly mesh: THREE.InstancedMesh
  private count: number
  private px: Float32Array
  private py: Float32Array
  private pz: Float32Array
  private vx: Float32Array
  private vy: Float32Array
  private vz: Float32Array
  private life: Float32Array
  private size: Float32Array
  private settled: Uint8Array
  private floor: Float32Array
  private rx: Float32Array
  private cursor = 0
  private rain: RainOptions | null = null
  private emitAcc = 0
  private rng = mulberry32(9)
  private dummy = new THREE.Object3D()
  private color = new THREE.Color()
  private alive = 0

  constructor(count = 600) {
    this.count = count
    const geo = new THREE.IcosahedronGeometry(1, 0)
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, color: '#ffffff' })
    this.mesh = new THREE.InstancedMesh(geo, mat, count)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.px = new Float32Array(count)
    this.py = new Float32Array(count)
    this.pz = new Float32Array(count)
    this.vx = new Float32Array(count)
    this.vy = new Float32Array(count)
    this.vz = new Float32Array(count)
    this.life = new Float32Array(count)
    this.size = new Float32Array(count)
    this.settled = new Uint8Array(count)
    this.floor = new Float32Array(count)
    this.rx = new Float32Array(count)
    this.dummy.scale.setScalar(0)
    this.dummy.updateMatrix()
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix)
      this.mesh.setColorAt(i, this.color.set('#ffffff'))
    }
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: string, size: number, floor: number, life: number) {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.count
    this.px[i] = x
    this.py[i] = y
    this.pz[i] = z
    this.vx[i] = vx
    this.vy[i] = vy
    this.vz[i] = vz
    this.life[i] = life
    this.size[i] = size
    this.settled[i] = 0
    this.floor[i] = floor
    this.rx[i] = this.rng() * Math.PI * 2
    this.mesh.setColorAt(i, this.color.set(color))
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  startRain(o: RainOptions) {
    this.rain = o
  }

  stopRain() {
    this.rain = null
  }

  burst(o: BurstOptions) {
    for (let k = 0; k < o.count; k++) {
      const a = this.rng() * Math.PI * 2
      const s = o.speed * (0.35 + this.rng() * 0.75)
      const c = o.colors[Math.floor(this.rng() * o.colors.length)]
      this.spawn(
        o.origin.x + (this.rng() - 0.5) * 0.2,
        o.origin.y,
        o.origin.z + (this.rng() - 0.5) * 0.2,
        Math.cos(a) * s,
        (o.up ?? 1.6) * (0.5 + this.rng()),
        Math.sin(a) * s,
        c,
        (o.size ?? 0.022) * (0.5 + this.rng()),
        o.floorY ?? 0,
        2.4 + this.rng(),
      )
    }
  }

  update(dt: number) {
    if (this.rain) {
      const r = this.rain
      this.emitAcc += dt * r.rate
      const land = r.landY()
      while (this.emitAcc >= 1) {
        this.emitAcc -= 1
        const a = this.rng() * Math.PI * 2
        const d = Math.sqrt(this.rng()) * r.radius
        const c = r.colors[Math.floor(this.rng() * r.colors.length)]
        this.spawn(Math.cos(a) * d, r.fromY + this.rng() * 0.6, Math.sin(a) * d, 0, -1.2 - this.rng(), 0, c, 0.012 + this.rng() * 0.018, land, 3)
      }
    }
    let alive = 0
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      if (!this.settled[i]) {
        this.vy[i] -= 6.5 * dt
        this.vx[i] *= 1 - 1.4 * dt
        this.vz[i] *= 1 - 1.4 * dt
        this.px[i] += this.vx[i] * dt
        this.py[i] += this.vy[i] * dt
        this.pz[i] += this.vz[i] * dt
        this.rx[i] += dt * 4
        if (this.py[i] <= this.floor[i]) {
          this.py[i] = this.floor[i]
          this.settled[i] = 1
          this.life[i] = Math.min(this.life[i], 0.7)
        }
      }
      const fade = this.settled[i] ? Math.max(0, this.life[i] / 0.7) : Math.min(1, this.life[i] * 2)
      const s = this.size[i] * fade
      this.dummy.position.set(this.px[i], this.py[i], this.pz[i])
      this.dummy.rotation.set(this.rx[i], this.rx[i] * 0.7, 0)
      this.dummy.scale.setScalar(Math.max(0, s))
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(i, this.dummy.matrix)
      if (this.life[i] <= 0) {
        this.dummy.scale.setScalar(0)
        this.dummy.updateMatrix()
        this.mesh.setMatrixAt(i, this.dummy.matrix)
      }
      alive++
    }
    if (alive > 0 || this.alive > 0) this.mesh.instanceMatrix.needsUpdate = true
    this.alive = alive
  }

  clear() {
    this.rain = null
    this.life.fill(0)
    this.dummy.scale.setScalar(0)
    this.dummy.updateMatrix()
    for (let i = 0; i < this.count; i++) this.mesh.setMatrixAt(i, this.dummy.matrix)
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/* =========================================================================
   Small math helpers shared by scenes
   ========================================================================= */

export function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt))
}
