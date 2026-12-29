import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TextureBank, mulberry32, type Rng, type TickMark } from './textures'
import type { GarnishKind, OrbitKind, SpongeVariant, SwirlStyle } from '../data/varieties'

const TAU = Math.PI * 2

/* =========================================================================
   Disposal helpers
   ========================================================================= */

export function disposeObject(root: THREE.Object3D, textures = false) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry?.dispose()
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    mats.forEach((m) => {
      if (!m) return
      if (textures) {
        Object.values(m).forEach((val) => {
          if (val instanceof THREE.Texture) val.dispose()
        })
      }
      m.dispose()
    })
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose()
  })
}

export function clearGroup(group: THREE.Object3D) {
  for (let i = group.children.length - 1; i >= 0; i--) {
    const c = group.children[i]
    group.remove(c)
    disposeObject(c)
  }
}

/* =========================================================================
   Vessels
   ========================================================================= */

export type VesselKind = 'tumbler' | 'jar'

export interface Vessel {
  kind: VesselKind
  outer: THREE.Vector2[]
  outerR: (y: number) => number
  innerR: (y: number) => number
  wall: number
  floorY: number
  height: number
  rimRadius: number
  maxR: number
  mlToY: (ml: number) => number
}

const PROFILES: Record<VesselKind, { ctrl: [number, number][]; wall: number; floorY: number; ml350: number }> = {
  tumbler: {
    ctrl: [
      [0.64, 0],
      [0.78, 0.07],
      [0.89, 0.26],
      [0.95, 0.58],
      [0.955, 0.9],
      [0.925, 1.24],
      [0.865, 1.6],
      [0.8, 1.95],
    ],
    wall: 0.032,
    floorY: 0.34,
    ml350: 1.62,
  },
  jar: {
    ctrl: [
      [0.7, 0],
      [0.765, 0.06],
      [0.78, 0.22],
      [0.78, 0.75],
      [0.78, 1.28],
      [0.765, 1.45],
      [0.7, 1.58],
      [0.625, 1.67],
      [0.605, 1.74],
      [0.605, 1.92],
    ],
    wall: 0.028,
    floorY: 0.2,
    ml350: 1.42,
  },
}

function lookup(pts: THREE.Vector2[]): (y: number) => number {
  return (y: number) => {
    if (y <= pts[0].y) return pts[0].x
    const last = pts[pts.length - 1]
    if (y >= last.y) return last.x
    let lo = 0
    let hi = pts.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (pts[mid].y <= y) lo = mid
      else hi = mid
    }
    const a = pts[lo]
    const b = pts[hi]
    const t = (y - a.y) / (b.y - a.y || 1)
    return a.x + (b.x - a.x) * t
  }
}

export function createVessel(kind: VesselKind): Vessel {
  const p = PROFILES[kind]
  const outer = new THREE.SplineCurve(p.ctrl.map(([r, y]) => new THREE.Vector2(r, y))).getSpacedPoints(110)
  for (let i = 1; i < outer.length; i++) {
    if (outer[i].y <= outer[i - 1].y) outer[i].y = outer[i - 1].y + 1e-4
  }
  const outerR = lookup(outer)
  const fil = 0.16
  const innerR = (y: number) => {
    if (y < p.floorY) return 0
    const base = outerR(y) - p.wall
    if (y < p.floorY + fil) {
      const t = (y - p.floorY) / fil
      return base * (0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))))
    }
    return base
  }
  const last = outer[outer.length - 1]
  return {
    kind,
    outer,
    outerR,
    innerR,
    wall: p.wall,
    floorY: p.floorY,
    height: last.y,
    rimRadius: last.x,
    maxR: Math.max(...outer.map((o) => o.x)),
    mlToY: (ml: number) => p.floorY + (ml / 350) * (p.ml350 - p.floorY),
  }
}

function glassProfile(v: Vessel): THREE.Vector2[] {
  const V = THREE.Vector2
  const pts: THREE.Vector2[] = [new V(0, 0)]
  const r0 = v.outer[0].x
  pts.push(new V(r0 - 0.07, 0), new V(r0 - 0.02, 0.006))
  v.outer.forEach((p) => pts.push(p.clone()))
  const top = v.outer[v.outer.length - 1]
  const w = v.wall
  pts.push(new V(top.x - w * 0.12, top.y + w * 0.32))
  pts.push(new V(top.x - w * 0.5, top.y + w * 0.48))
  pts.push(new V(top.x - w * 0.88, top.y + w * 0.32))
  const filTop = v.floorY + 0.16
  for (let i = 0; i <= 56; i++) {
    const y = top.y - (top.y - filTop) * (i / 56)
    pts.push(new V(v.innerR(y), y))
  }
  for (let i = 1; i <= 16; i++) {
    const y = filTop - (filTop - v.floorY) * (i / 16)
    pts.push(new V(v.innerR(y), y))
  }
  pts.push(new V(0, v.floorY))
  return pts
}

/* =========================================================================
   Crystal glass rig (no transmission: opacity + fresnel + specular streaks)
   ========================================================================= */

export interface GlassRig {
  group: THREE.Group
  setOpacity: (m: number) => void
  setRim: (color: THREE.ColorRepresentation) => void
  update: (camera: THREE.Camera) => void
}

const FRESNEL_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

const FRESNEL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
uniform float uIntensity;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(normalize(vN), V)), uPower);
  float a = clamp(f * uIntensity, 0.0, 1.0);
  gl_FragColor = vec4(uColor * a, a);
}
`

export function createGlass(
  bank: TextureBank,
  v: Vessel,
  opts: { graduations?: boolean; rim?: THREE.ColorRepresentation } = {},
): GlassRig {
  const group = new THREE.Group()
  group.name = 'glass'

  const geo = new THREE.LatheGeometry(glassProfile(v), 128)
  const front = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.22,
    roughness: 0.04,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.2,
    depthWrite: false,
    side: THREE.FrontSide,
  })
  const back = front.clone()
  back.side = THREE.BackSide
  back.opacity = 0.05
  const mBack = new THREE.Mesh(geo, back)
  mBack.renderOrder = 10
  const mFront = new THREE.Mesh(geo, front)
  mFront.renderOrder = 12

  // Thick, weighty glass base
  const basePts: THREE.Vector2[] = [new THREE.Vector2(0, 0.014)]
  for (let i = 0; i <= 10; i++) {
    const y = 0.014 + (v.floorY - 0.034) * (i / 10)
    basePts.push(new THREE.Vector2(Math.max(0.02, v.outerR(y) - 0.014 - (i === 0 ? 0.05 : 0)), y))
  }
  basePts.push(new THREE.Vector2(0, v.floorY - 0.02))
  const baseMat = new THREE.MeshPhysicalMaterial({
    color: '#F1FAF9',
    transparent: true,
    opacity: 0.3,
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.8,
    depthWrite: false,
  })
  const mBase = new THREE.Mesh(new THREE.LatheGeometry(basePts, 96), baseMat)
  mBase.renderOrder = 11

  // Bright specular lip ring
  const top = v.outer[v.outer.length - 1]
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.62,
    roughness: 0.02,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 3.4,
    depthWrite: false,
  })
  const lip = new THREE.Mesh(new THREE.TorusGeometry(top.x - v.wall * 0.5, v.wall * 0.62, 14, 160), lipMat)
  lip.rotation.x = Math.PI / 2
  lip.position.y = top.y + v.wall * 0.18
  lip.renderOrder = 13

  // Fresnel rim glow shell
  const fresMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(opts.rim ?? '#FFE3EA') },
      uPower: { value: 2.4 },
      uIntensity: { value: 0.8 },
    },
    vertexShader: FRESNEL_VERT,
    fragmentShader: FRESNEL_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const fres = new THREE.Mesh(new THREE.LatheGeometry(v.outer, 128), fresMat)
  fres.scale.setScalar(1.004)
  fres.renderOrder = 14

  // Camera-facing vertical specular streaks (follow the key/rim lights, not the glass)
  const streaks = new THREE.Group()
  const sy0 = v.height * 0.1
  const sy1 = v.height * 0.93
  const streakPts: THREE.Vector2[] = []
  for (let i = 0; i <= 40; i++) {
    const y = sy0 + (sy1 - sy0) * (i / 40)
    streakPts.push(new THREE.Vector2(v.outerR(y), y))
  }
  const sMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    alphaMap: bank.streak(),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const sMat2 = sMat.clone()
  sMat2.opacity = 0.5
  const s1 = new THREE.Mesh(new THREE.LatheGeometry(streakPts, 14, -0.86, 0.36), sMat)
  s1.scale.setScalar(1.007)
  const s2 = new THREE.Mesh(new THREE.LatheGeometry(streakPts, 8, 0.6, 0.09), sMat2)
  s2.scale.setScalar(1.007)
  const s3 = new THREE.Mesh(new THREE.LatheGeometry(streakPts, 8, -0.42, 0.06), sMat2)
  s3.scale.setScalar(1.007)
  s1.renderOrder = s2.renderOrder = s3.renderOrder = 15
  streaks.add(s1, s2, s3)

  group.add(mBack, mBase, mFront, lip, fres, streaks)

  let tickMat: THREE.MeshBasicMaterial | null = null
  if (opts.graduations) {
    const y0 = v.floorY
    const y1 = v.mlToY(350) + 0.08
    const marks: TickMark[] = []
    for (let ml = 25; ml <= 350; ml += 25) {
      const y = v.mlToY(ml)
      const label = ml % 100 === 0 || ml === 350 ? `${ml} ml` : undefined
      marks.push({ v: (y - y0) / (y1 - y0), label, major: ml % 50 === 0 })
    }
    const tickPts: THREE.Vector2[] = []
    for (let i = 0; i <= 30; i++) {
      const y = y0 + (y1 - y0) * (i / 30)
      tickPts.push(new THREE.Vector2(v.outerR(y), y))
    }
    tickMat = new THREE.MeshBasicMaterial({ map: bank.ticks(marks), transparent: true, depthWrite: false, opacity: 0.9 })
    const ticks = new THREE.Mesh(new THREE.LatheGeometry(tickPts, 24, 0.32, 0.62), tickMat)
    ticks.scale.setScalar(1.003)
    ticks.renderOrder = 13
    group.add(ticks)
  }

  const tmp = new THREE.Vector3()
  return {
    group,
    setOpacity(m: number) {
      front.opacity = 0.22 * m
      back.opacity = 0.05 * m
      baseMat.opacity = 0.3 * m
      lipMat.opacity = 0.62 * m
      fresMat.uniforms.uIntensity.value = 0.8 * m
      sMat.opacity = 0.34 * m
      sMat2.opacity = 0.5 * m
      if (tickMat) tickMat.opacity = 0.9 * m
    },
    setRim(color) {
      ;(fresMat.uniforms.uColor.value as THREE.Color).set(color)
    },
    update(camera) {
      tmp.copy(camera.position)
      group.worldToLocal(tmp)
      streaks.rotation.y = Math.atan2(tmp.x, tmp.z)
    },
  }
}

/* =========================================================================
   Conforming dessert layers
   ========================================================================= */

export type SurfaceFn = (theta: number, rho: number) => number
export type EdgeFn = (theta: number) => number
export type LayerKind = 'soak' | 'sponge' | 'cream' | 'swirl' | 'dust'

export interface LayerDef {
  id: string
  kind: LayerKind
  y0: number
  y1: number
  inset: number
  top?: SurfaceFn
  bottom?: EdgeFn
  /** Inward radial relief (>= 0) on the visible side wall, e.g. biscuit crevices. */
  side?: (theta: number, y: number) => number
}

const ZERO_S: SurfaceFn = () => 0
const ZERO_E: EdgeFn = () => 0

function phases(seed: number, n: number): number[] {
  const r = mulberry32(seed)
  return Array.from({ length: n }, () => r() * TAU)
}

export const Surf = {
  lumpy(amp: number, seed: number): SurfaceFn {
    const p = phases(seed, 3)
    return (th, rho) =>
      amp *
      ((0.5 * Math.sin(3 * th + p[0] + rho * 4) + 0.3 * Math.sin(7 * th + p[1] - rho * 6) + 0.2 * Math.sin(13 * th + p[2] + rho * 9)) *
        (0.35 + 0.65 * rho) +
        0.5 * (1 - rho * rho))
  },
  wave(amp: number, seed: number): EdgeFn {
    const p = phases(seed, 3)
    return (th) => amp * (0.6 * Math.sin(2 * th + p[0]) + 0.3 * Math.sin(5 * th + p[1]) + 0.1 * Math.sin(9 * th + p[2]))
  },
  waveTop(amp: number, seed: number): SurfaceFn {
    const w = Surf.wave(amp, seed)
    return (th, rho) => w(th) * (0.25 + 0.75 * rho)
  },
  dome(h: number, crest: number, seed: number): SurfaceFn {
    const p = phases(seed, 2)
    return (th, rho) => {
      const base = h * Math.pow(Math.max(0, 1 - rho * rho), 0.75)
      const c = crest * (Math.sin(5 * th + p[0]) * 0.5 + Math.sin(9 * th + p[1] + rho * 5) * 0.3) * Math.sin(Math.PI * Math.min(1, rho))
      return base + c
    }
  },
  flatDome(h: number): SurfaceFn {
    return (_th, rho) => h * (1 - rho * rho)
  },
  /** Crevices between soaked savoiardi pieces pressed against the glass. */
  chunks(amp: number, seed: number, fadeTop = Infinity): (theta: number, y: number) => number {
    const p = phases(seed, 3)
    return (th, y) => {
      const fade = 1 - Math.min(1, Math.max(0, (y - (fadeTop - 0.12)) / 0.12))
      if (fade <= 0) return 0
      const a = Math.abs(Math.sin(4 * th + p[0] + 0.6 * Math.sin(2 * th + y * 6)))
      const b = Math.abs(Math.sin(y * 15 + p[1] + 1.3 * Math.sin(3 * th + p[2])))
      const m = Math.min(a, b * 1.4)
      const crease = 1 - Math.min(1, m / 0.32)
      return fade * (amp * crease * crease + amp * 0.15 * (0.5 + 0.5 * Math.sin(9 * th + y * 20)))
    }
  },
  /** Gentle billowing of whipped cream against the glass. */
  soft(amp: number, seed: number): (theta: number, y: number) => number {
    const p = phases(seed, 2)
    return (th, y) => amp * (0.5 + 0.5 * Math.sin(3 * th + p[0] + y * 9) * Math.sin(5 * th + p[1] - y * 5))
  },
}

export function layerGeometry(v: Vessel, def: LayerDef, seg = 128, rings = 18, vseg = 24): THREE.BufferGeometry {
  const top = def.top ?? ZERO_S
  const bottom = def.bottom ?? ZERO_E
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const cols = seg + 1
  const side = def.side
  const radiusAt = (y: number, th = 0) => Math.max(0.02, v.innerR(y) - def.inset - (side ? side(th, y) : 0))

  const sideStart = 0
  for (let i = 0; i <= vseg; i++) {
    const t = i / vseg
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * TAU
      const yb = def.y0 + bottom(th)
      const yt = def.y1 + top(th, 1)
      const y = yb + (yt - yb) * t
      const r = radiusAt(y, th)
      pos.push(Math.sin(th) * r, y, Math.cos(th) * r)
      uv.push((j / seg) * 3, y * 1.6)
    }
  }
  for (let i = 0; i < vseg; i++) {
    for (let j = 0; j < seg; j++) {
      const a = sideStart + i * cols + j
      const b = a + 1
      const c = a + cols
      const d = c + 1
      idx.push(a, b, c, b, d, c)
    }
  }

  const topStart = pos.length / 3
  for (let k = 0; k <= rings; k++) {
    const rho = 1 - k / rings
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * TAU
      const R = radiusAt(def.y1 + top(th, 1), th)
      const r = R * rho
      const x = Math.sin(th) * r
      const z = Math.cos(th) * r
      pos.push(x, def.y1 + top(th, rho), z)
      uv.push(x * 0.9 + 0.5, z * 0.9 + 0.5)
    }
  }
  for (let k = 0; k < rings; k++) {
    for (let j = 0; j < seg; j++) {
      const a = topStart + k * cols + j
      const b = a + 1
      const c = a + cols
      const d = c + 1
      idx.push(a, b, c, b, d, c)
    }
  }

  const botStart = pos.length / 3
  for (let k = 0; k <= rings; k++) {
    const rho = 1 - k / rings
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * TAU
      const yb = def.y0 + bottom(th)
      const r = radiusAt(yb, th) * rho
      const x = Math.sin(th) * r
      const z = Math.cos(th) * r
      pos.push(x, yb, z)
      uv.push(x * 0.9 + 0.5, z * 0.9 + 0.5)
    }
  }
  for (let k = 0; k < rings; k++) {
    for (let j = 0; j < seg; j++) {
      const a = botStart + k * cols + j
      const b = a + 1
      const c = a + cols
      const d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()

  // Weld the theta seam normals so the 0/2PI join is invisible.
  const n = geo.getAttribute('normal') as THREE.BufferAttribute
  const tmp = new THREE.Vector3()
  const fix = (start: number, rows: number) => {
    for (let r = 0; r <= rows; r++) {
      const a = start + r * cols
      const b = a + seg
      tmp.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
      n.setXYZ(a, tmp.x, tmp.y, tmp.z)
      n.setXYZ(b, tmp.x, tmp.y, tmp.z)
    }
  }
  fix(sideStart, vseg)
  fix(topStart, rings)
  fix(botStart, rings)
  n.needsUpdate = true
  return geo
}

export interface LayerLook {
  color?: string
  tint?: string
  specks?: boolean
  sponge?: SpongeVariant
  swirlA?: string
  swirlB?: string
  swirlStyle?: SwirlStyle
}

export function layerMaterial(bank: TextureBank, kind: LayerKind, look: LayerLook): THREE.MeshStandardMaterial {
  switch (kind) {
    case 'sponge':
      return new THREE.MeshStandardMaterial({
        map: bank.crumb(look.sponge ?? 'classic'),
        bumpMap: bank.crumbBump(),
        bumpScale: 1.6,
        roughness: 0.86,
        color: look.tint ?? '#ffffff',
      })
    case 'soak':
      return new THREE.MeshPhysicalMaterial({
        color: look.color ?? '#2B140B',
        roughness: 0.22,
        clearcoat: 0.8,
        clearcoatRoughness: 0.2,
      })
    case 'cream':
      return new THREE.MeshStandardMaterial({
        map: bank.cream(look.specks ?? true),
        bumpMap: bank.creamBump(),
        bumpScale: 0.9,
        roughness: 0.58,
        color: look.color ?? '#F7F1E6',
      })
    case 'swirl':
      return new THREE.MeshPhysicalMaterial({
        map: bank.swirl(look.swirlA ?? '#A3173A', look.swirlB ?? '#F6D3DA', look.swirlStyle ?? 'ribbon'),
        roughness: 0.3,
        clearcoat: 0.6,
        clearcoatRoughness: 0.28,
      })
    case 'dust':
    default:
      return new THREE.MeshStandardMaterial({
        map: bank.powder(look.color ?? '#3E1E16'),
        bumpMap: bank.powderBump(),
        bumpScale: 2.4,
        roughness: 0.96,
        color: '#ffffff',
      })
  }
}

export interface LayerObject {
  def: LayerDef
  group: THREE.Group
  mesh: THREE.Mesh
  material: THREE.MeshStandardMaterial
}

export function buildLayer(v: Vessel, def: LayerDef, material: THREE.MeshStandardMaterial): LayerObject {
  const geo = layerGeometry(v, def)
  geo.translate(0, -def.y0, 0)
  const mesh = new THREE.Mesh(geo, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  const group = new THREE.Group()
  group.name = def.id
  group.position.y = def.y0
  group.add(mesh)
  return { def, group, mesh, material }
}

/** Returns a function mapping polar coords on a layer's top surface to a local point. */
export function surfacePlacer(v: Vessel, def: LayerDef): (theta: number, rho: number) => THREE.Vector3 {
  const top = def.top ?? ZERO_S
  return (th, rho) => {
    const R = Math.max(0.02, v.innerR(def.y1 + top(th, 1)) - def.inset)
    return new THREE.Vector3(Math.sin(th) * R * rho, def.y1 + top(th, rho), Math.cos(th) * R * rho)
  }
}

/* =========================================================================
   Ingredient geometry
   ========================================================================= */

function beanGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 24, 16)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i)
    let y = p.getY(i)
    const z = p.getZ(i)
    x *= 0.66
    y *= y > 0 ? 0.38 : 0.48
    if (y > 0) {
      const cx = 0.07 * Math.sin(z * 3)
      const gx = (x - cx) / 0.1
      y -= 0.22 * Math.exp(-gx * gx) * (1 - Math.pow(Math.abs(z), 6))
    }
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  g.scale(0.064, 0.064, 0.064)
  return g
}

function ribbonHelix(turns: number, radius: number, length: number, width: number, thick: number, steps = 90): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  const hw = width / 2
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = t * TAU * turns
    const r = radius * (0.82 + 0.3 * Math.sin(t * Math.PI))
    const nx = Math.cos(a)
    const nz = Math.sin(a)
    const yc = (t - 0.5) * length
    const ro = r + thick / 2
    const ri = r - thick / 2
    const oT = [nx * ro, yc + hw, nz * ro]
    const oB = [nx * ro, yc - hw, nz * ro]
    const iT = [nx * ri, yc + hw, nz * ri]
    const iB = [nx * ri, yc - hw, nz * ri]
    // 4 faces x 2 verts, duplicated for crisp edges
    pos.push(...oB, ...oT, ...iT, ...iB, ...oT, ...iT, ...iB, ...oB)
  }
  const stride = 8
  for (let i = 0; i < steps; i++) {
    for (let f = 0; f < 4; f++) {
      const a = i * stride + f * 2
      const b = a + 1
      const c = a + stride
      const d = b + stride
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function taperTube(geo: THREE.TubeGeometry, curve: THREE.Curve<THREE.Vector3>, tubular: number, radial: number, fn: (t: number) => number) {
  const p = geo.attributes.position as THREE.BufferAttribute
  const c = new THREE.Vector3()
  const v = new THREE.Vector3()
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular
    curve.getPointAt(t, c)
    const s = fn(t)
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(s).add(c)
      p.setXYZ(k, v.x, v.y, v.z)
    }
  }
  p.needsUpdate = true
  geo.computeVertexNormals()
}

function roundedChunk(hx: number, hy: number, hz: number, rng: Rng): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2, 4, 3, 3)
  const p = g.attributes.position as THREE.BufferAttribute
  const s = new THREE.Vector3(hx, hy, hz)
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divide(s)
    const sphere = v.clone().normalize()
    v.lerp(sphere, 0.42).multiply(s)
    v.multiplyScalar(1 + (rng() - 0.5) * 0.12)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/* =========================================================================
   Ingredient factory
   ========================================================================= */

const MAT = {
  bean: () => new THREE.MeshPhysicalMaterial({ color: '#3B1F13', roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.22 }),
  gold: () => new THREE.MeshStandardMaterial({ color: '#D9B25F', metalness: 1, roughness: 0.24 }),
  dark: () => new THREE.MeshPhysicalMaterial({ color: '#2A130C', roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
  white: () => new THREE.MeshPhysicalMaterial({ color: '#F3E9D2', roughness: 0.42, clearcoat: 0.3 }),
  brass: () => new THREE.MeshStandardMaterial({ color: '#C9A46A', metalness: 1, roughness: 0.3 }),
}

function savoiardiHalf(bank: TextureBank): THREE.Group {
  const group = new THREE.Group()
  const rad = 0.085
  const geo = new THREE.CapsuleGeometry(rad, 0.36, 8, 22)
  geo.rotateZ(Math.PI / 2)
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i)
    let y = p.getY(i)
    const z = p.getZ(i)
    if (x > 0) x = 0
    y *= 0.52
    if (y < -0.022) y = -0.022 + (y + 0.022) * 0.35
    p.setXYZ(i, x, y, z * 0.95)
  }
  geo.computeVertexNormals()
  const crust = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: bank.crust(), bumpMap: bank.crumbBump(), bumpScale: 0.7, roughness: 0.82 }),
  )
  crust.castShadow = true
  crust.receiveShadow = true
  const face = new THREE.CircleGeometry(1, 28)
  face.scale(rad * 0.95, rad * 0.46, 1)
  face.rotateY(Math.PI / 2)
  face.translate(0.0015, -0.004, 0)
  const cut = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: bank.crumb('classic'), color: '#FFF1D6', roughness: 0.92 }))
  group.add(crust, cut)
  group.position.x = 0.13
  const wrap = new THREE.Group()
  wrap.add(group)
  return wrap
}

function strawberry(bank: TextureBank, rng: Rng): THREE.Group {
  const g = new THREE.Group()
  const ctrl = [
    [0, -0.15],
    [0.035, -0.13],
    [0.075, -0.08],
    [0.11, -0.01],
    [0.125, 0.05],
    [0.112, 0.1],
    [0.075, 0.13],
    [0.03, 0.142],
    [0, 0.145],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const pts = new THREE.SplineCurve(ctrl).getPoints(30)
  pts[0].x = 0
  pts[pts.length - 1].x = 0
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 32),
    new THREE.MeshPhysicalMaterial({
      map: bank.strawberry(),
      bumpMap: bank.strawberryBump(),
      bumpScale: 1.4,
      roughness: 0.36,
      clearcoat: 0.75,
      clearcoatRoughness: 0.22,
    }),
  )
  body.castShadow = true
  g.add(body)
  const leafShape = new THREE.Shape()
  leafShape.moveTo(0, 0)
  leafShape.quadraticCurveTo(0.034, 0.045, 0, 0.1)
  leafShape.quadraticCurveTo(-0.034, 0.045, 0, 0)
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6)
  const leafMat = new THREE.MeshStandardMaterial({ color: '#5C8F2F', roughness: 0.55, side: THREE.DoubleSide })
  const n = 7
  for (let i = 0; i < n; i++) {
    const pivot = new THREE.Group()
    const leaf = new THREE.Mesh(i === 0 ? leafGeo : leafGeo.clone(), leafMat)
    leaf.rotation.x = -Math.PI / 2 + 0.25 + rng() * 0.2
    pivot.add(leaf)
    pivot.rotation.y = (i / n) * TAU + rng() * 0.3
    pivot.position.y = 0.138
    g.add(pivot)
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.07, 8), leafMat)
  stem.position.y = 0.17
  g.add(stem)
  return g
}

function raspberry(): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = []
  const N = 46
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 1.62
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const a = i * 2.39996
    const s = new THREE.SphereGeometry(0.027, 9, 7)
    s.translate(Math.cos(a) * r * 0.07, y * 0.08, Math.sin(a) * r * 0.07)
    geos.push(s)
  }
  const core = new THREE.SphereGeometry(0.066, 16, 12)
  core.scale(1, 1.12, 1)
  geos.push(core)
  const merged = mergeGeometries(geos) ?? core
  geos.forEach((g) => {
    if (g !== merged) g.dispose()
  })
  const mesh = new THREE.Mesh(
    merged,
    new THREE.MeshPhysicalMaterial({
      color: '#B3123F',
      roughness: 0.42,
      clearcoat: 0.55,
      clearcoatRoughness: 0.35,
      sheen: 0.6,
      sheenColor: new THREE.Color('#FF7A9A'),
    }),
  )
  mesh.castShadow = true
  return mesh
}

function cherry(): THREE.Group {
  const g = new THREE.Group()
  const pts = [
    [0, -0.098],
    [0.045, -0.094],
    [0.085, -0.066],
    [0.104, -0.015],
    [0.1, 0.035],
    [0.075, 0.072],
    [0.035, 0.086],
    [0.012, 0.074],
    [0, 0.066],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const smooth = new THREE.SplineCurve(pts).getPoints(28)
  smooth[0].x = 0
  smooth[smooth.length - 1].x = 0
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(smooth, 32),
    new THREE.MeshPhysicalMaterial({ color: '#5A0715', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06 }),
  )
  body.castShadow = true
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.066, 0),
    new THREE.Vector3(0.008, 0.14, 0),
    new THREE.Vector3(0.04, 0.22, 0.01),
    new THREE.Vector3(0.085, 0.28, 0.02),
  ])
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 20, 0.0065, 6),
    new THREE.MeshStandardMaterial({ color: '#5E5A22', roughness: 0.6 }),
  )
  g.add(body, stem)
  return g
}

function rosePetal(rng: Rng): THREE.Mesh {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.07, 0.03, 0.1, 0.14, 0.04, 0.2)
  s.bezierCurveTo(0.02, 0.215, -0.02, 0.215, -0.04, 0.2)
  s.bezierCurveTo(-0.1, 0.14, -0.07, 0.03, 0, 0)
  const geo = new THREE.ShapeGeometry(s, 16)
  const p = geo.attributes.position as THREE.BufferAttribute
  const curl = 1.4 + rng() * 1.2
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    p.setZ(i, curl * x * x + 0.9 * (y - 0.1) * (y - 0.1))
  }
  geo.translate(0, -0.1, 0)
  geo.computeVertexNormals()
  const shadeIdx = Math.floor(rng() * 3)
  const color = ['#F4A9BA', '#EE93A8', '#F7BFCB'][shadeIdx]
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide }))
}

function pistachio(rng: Rng): THREE.Mesh {
  const geo = new THREE.DodecahedronGeometry(0.032, 0)
  geo.scale(0.6 + rng() * 0.8, 0.5 + rng() * 0.6, 0.7 + rng() * 0.7)
  const color = rng() > 0.3 ? '#93B84A' : '#B8C77A'
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true }))
  m.castShadow = true
  return m
}

function chocoShard(rng: Rng): THREE.Mesh {
  const s = new THREE.Shape()
  const n = 4 + Math.floor(rng() * 2)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng() * 0.5
    const r = 0.05 + rng() * 0.05
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 })
  geo.center()
  const m = new THREE.Mesh(geo, MAT.dark())
  m.castShadow = true
  return m
}

function puff(bank: TextureBank, color: string, rng: Rng): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = []
  for (let i = 0; i < 16; i++) {
    const s = new THREE.SphereGeometry(0.02 + rng() * 0.035, 10, 8)
    s.translate((rng() - 0.5) * 0.14, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.14)
    geos.push(s)
  }
  const merged = mergeGeometries(geos) ?? geos[0]
  geos.forEach((g) => {
    if (g !== merged) g.dispose()
  })
  return new THREE.Mesh(
    merged,
    new THREE.MeshStandardMaterial({ map: bank.powder(color), bumpMap: bank.powderBump(), bumpScale: 2, roughness: 1 }),
  )
}

export function createSyrupArc(
  color: string,
  o: { radius: number; a0: number; a1: number; y0: number; y1: number; thickness: number },
): THREE.Group {
  const g = new THREE.Group()
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const a = o.a0 + (o.a1 - o.a0) * t
    const r = o.radius * (1 + 0.1 * Math.sin(t * Math.PI))
    const y = o.y0 + (o.y1 - o.y0) * t + 0.16 * Math.sin(t * Math.PI)
    pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r))
  }
  const curve = new THREE.CatmullRomCurve3(pts)
  const tubular = 160
  const radial = 14
  const geo = new THREE.TubeGeometry(curve, tubular, o.thickness, radial, false)
  taperTube(geo, curve, tubular, radial, (t) => (t < 0.12 ? 0.25 + (t / 0.12) * 0.75 : 1 - ((t - 0.12) / 0.88) * 0.82))
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.5,
  })
  const tube = new THREE.Mesh(geo, mat)
  tube.castShadow = true
  g.add(tube)
  const end = curve.getPointAt(1)
  const tangent = curve.getTangentAt(1)
  for (let i = 1; i <= 3; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(o.thickness * (0.5 - i * 0.1), 14, 10), mat)
    d.position.copy(end).addScaledVector(tangent, o.thickness * 2.4 * i)
    g.add(d)
  }
  return g
}

export function createSpoon(bank: TextureBank, rng: Rng): THREE.Group {
  const g = new THREE.Group()
  const brass = MAT.brass()
  const bowlGeo = new THREE.SphereGeometry(0.15, 36, 16, 0, TAU, Math.PI / 2, Math.PI / 2)
  bowlGeo.scale(1, 0.38, 1.38)
  const bowlMat = brass.clone()
  bowlMat.side = THREE.DoubleSide
  const bowl = new THREE.Mesh(bowlGeo, bowlMat)
  bowl.castShadow = true
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.19),
    new THREE.Vector3(0, 0.05, -0.4),
    new THREE.Vector3(0, 0.1, -0.62),
    new THREE.Vector3(0, 0.13, -0.82),
  ])
  const hGeo = new THREE.TubeGeometry(curve, 40, 0.016, 10, false)
  taperTube(hGeo, curve, 40, 10, (t) => 0.6 + t * 0.8)
  const handle = new THREE.Mesh(hGeo, brass)
  handle.castShadow = true
  g.add(bowl, handle)
  const beanGeo = beanGeometry()
  const beanMat = MAT.bean()
  for (let i = 0; i < 10; i++) {
    const a = rng() * TAU
    const d = Math.sqrt(rng())
    const b = new THREE.Mesh(beanGeo, beanMat)
    b.position.set(Math.cos(a) * d * 0.09, -0.012 + (1 - d) * 0.035 + (i > 6 ? 0.03 : 0), Math.sin(a) * d * 0.13)
    b.rotation.set(rng() * 0.8, rng() * TAU, rng() * 0.8)
    b.castShadow = true
    g.add(b)
  }
  void bank
  return g
}

export function createIngredient(bank: TextureBank, kind: OrbitKind, rng: Rng, syrup = '#3A1A10'): THREE.Object3D {
  switch (kind) {
    case 'coffeeBean': {
      const m = new THREE.Mesh(beanGeometry(), MAT.bean())
      m.castShadow = true
      return m
    }
    case 'goldBean': {
      const m = new THREE.Mesh(beanGeometry(), MAT.gold())
      m.castShadow = true
      return m
    }
    case 'chocoCurl': {
      const m = new THREE.Mesh(ribbonHelix(2.2, 0.045, 0.3, 0.085, 0.008), MAT.dark())
      m.castShadow = true
      return m
    }
    case 'whiteCurl': {
      const m = new THREE.Mesh(ribbonHelix(2.0, 0.045, 0.28, 0.08, 0.008), MAT.white())
      m.castShadow = true
      return m
    }
    case 'chocoShard':
      return chocoShard(rng)
    case 'biscuit':
      return savoiardiHalf(bank)
    case 'strawberry':
      return strawberry(bank, rng)
    case 'raspberry':
      return raspberry()
    case 'rosePetal':
      return rosePetal(rng)
    case 'pistachio':
      return pistachio(rng)
    case 'cherry':
      return cherry()
    case 'cocoaPuff':
      return puff(bank, '#4A2618', rng)
    case 'matchaPuff':
      return puff(bank, '#6E8F3E', rng)
    case 'spoon':
      return createSpoon(bank, rng)
    case 'syrupArc':
    default:
      return createSyrupArc(syrup, { radius: 0.4, a0: 0, a1: 2.4, y0: 0, y1: 0.3, thickness: 0.04 })
  }
}

/* =========================================================================
   Garnish crown
   ========================================================================= */

const GARNISH_SCALE: Partial<Record<GarnishKind, number>> = {
  coffeeBean: 1.1,
  goldBean: 1.25,
  chocoCurl: 0.95,
  whiteCurl: 0.95,
  biscuit: 0.62,
  strawberry: 0.95,
  raspberry: 0.95,
  rosePetal: 0.9,
  pistachio: 1.1,
  cherry: 1.15,
  chocoShard: 1.0,
}

const GARNISH_LIFT: Partial<Record<GarnishKind, number>> = {
  coffeeBean: 0.02,
  goldBean: 0.025,
  chocoCurl: 0.11,
  whiteCurl: 0.1,
  biscuit: 0.03,
  strawberry: 0.11,
  raspberry: 0.06,
  rosePetal: 0.02,
  pistachio: 0.015,
  cherry: 0.09,
  chocoShard: 0.04,
}

export interface GarnishPiece {
  object: THREE.Object3D
  rest: THREE.Vector3
}

export function buildGarnish(
  bank: TextureBank,
  kinds: GarnishKind[],
  place: (theta: number, rho: number) => THREE.Vector3,
  seed: number,
): { group: THREE.Group; pieces: GarnishPiece[] } {
  const group = new THREE.Group()
  group.name = 'garnish'
  const rng = mulberry32(seed)
  const pieces: GarnishPiece[] = []
  const ringCount = Math.max(1, kinds.length - 1)
  kinds.forEach((kind, i) => {
    const obj = createIngredient(bank, kind, rng)
    const s = GARNISH_SCALE[kind] ?? 1
    obj.scale.setScalar(s)
    const th = i === 0 ? 0.4 : ((i - 1) / ringCount) * TAU + rng() * 0.5 + 0.6
    const rho = i === 0 ? 0.06 : 0.34 + rng() * 0.26
    const p = place(th, rho)
    p.y += (GARNISH_LIFT[kind] ?? 0.03) * s
    obj.position.copy(p)
    if (kind === 'chocoCurl' || kind === 'whiteCurl') {
      obj.rotation.set(Math.PI / 2 - 0.25 + rng() * 0.3, rng() * TAU, rng() * 0.5)
      obj.position.y -= 0.06
    } else if (kind === 'biscuit') {
      obj.rotation.set(0.15, th + Math.PI / 2, -0.9)
      obj.position.y += 0.08
    } else if (kind === 'rosePetal') {
      obj.rotation.set(-Math.PI / 2 + rng() * 0.5, rng() * TAU, rng() * 0.5)
    } else if (kind === 'cherry' || kind === 'strawberry' || kind === 'raspberry') {
      obj.rotation.set((rng() - 0.5) * 0.4, rng() * TAU, (rng() - 0.5) * 0.4)
    } else {
      obj.rotation.set((rng() - 0.5) * 0.9, rng() * TAU, (rng() - 0.5) * 0.9)
    }
    group.add(obj)
    pieces.push({ object: obj, rest: obj.position.clone() })
  })
  return { group, pieces }
}

/* =========================================================================
   Terrazzo pedestal, shadow catcher, table props
   ========================================================================= */

function roundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -d / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + d - r)
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d)
  s.lineTo(x + r, y + d)
  s.quadraticCurveTo(x, y + d, x, y + d - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

function roundedRectPath(w: number, d: number, r: number): THREE.Path {
  const s = new THREE.Path()
  const x = -w / 2
  const y = -d / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + d - r)
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d)
  s.lineTo(x + r, y + d)
  s.quadraticCurveTo(x, y + d, x, y + d - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

function triplanarUV(geo: THREE.BufferGeometry, size: number) {
  if (!geo.getAttribute('normal')) geo.computeVertexNormals()
  const p = geo.attributes.position as THREE.BufferAttribute
  const n = geo.attributes.normal as THREE.BufferAttribute
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    let u: number
    let v: number
    if (ay >= ax && ay >= az) {
      u = x / size + 0.5
      v = z / size + 0.5
    } else if (ax >= az) {
      u = z / size + 0.5
      v = y / size + 0.5
    } else {
      u = x / size + 0.5
      v = y / size + 0.5
    }
    uv[i * 2] = u
    uv[i * 2 + 1] = v
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

export function createPedestal(bank: TextureBank, size = 2.5, height = 0.18): THREE.Mesh {
  const bevel = 0.045
  const shape = roundedRectShape(size - bevel * 2, size - bevel * 2, 0.5)
  const depth = height - bevel * 2
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 6,
    curveSegments: 28,
  })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, -(depth + bevel), 0)
  geo.computeVertexNormals()
  triplanarUV(geo, size * 1.05)
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: bank.terrazzo(), bumpMap: bank.terrazzoBump(), bumpScale: 0.5, roughness: 0.72 }),
  )
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.name = 'pedestal'
  return mesh
}

export function createShadowCatcher(size = 16, opacity = 0.2, color = '#5A2030'): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(size, size)
  geo.rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(geo, new THREE.ShadowMaterial({ opacity, color: new THREE.Color(color) }))
  m.receiveShadow = true
  return m
}

/** Soft baked contact shadow (ambient occlusion blob) that grounds objects. */
export function createContactShadow(bank: TextureBank, width: number, depth = width, opacity = 0.32, color = '#3A1018'): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth)
  geo.rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color,
      alphaMap: bank.blob(),
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
  m.renderOrder = 2
  return m
}

export function createTableProps(bank: TextureBank, seed = 4): THREE.Group {
  const g = new THREE.Group()
  const rng = mulberry32(seed)
  const b1 = savoiardiHalf(bank)
  b1.position.set(-0.86, 0.042, 0.62)
  b1.rotation.y = 0.55
  const b2 = savoiardiHalf(bank)
  b2.position.set(0.95, 0.042, -0.6)
  b2.rotation.y = 2.6
  const spoon = createSpoon(bank, rng)
  spoon.position.set(0.82, 0.058, 0.62)
  spoon.rotation.y = 2.25
  g.add(b1, b2, spoon)
  const beanGeo = beanGeometry()
  const beanMat = MAT.bean()
  const spots: [number, number][] = [
    [-0.95, -0.35],
    [-0.74, -0.78],
    [0.2, 0.92],
    [-0.3, 0.98],
    [1.02, 0.12],
    [0.55, -0.98],
  ]
  spots.forEach(([x, z]) => {
    const b = new THREE.Mesh(beanGeo, beanMat)
    b.position.set(x, 0.026, z)
    b.rotation.set(rng() > 0.6 ? Math.PI : 0, rng() * TAU, 0)
    b.castShadow = true
    g.add(b)
  })
  return g
}

/* =========================================================================
   Minimal gift box with hinged lid and pleated parchment liner
   ========================================================================= */

export interface GiftBox {
  group: THREE.Group
  lid: THREE.Group
  setLid: (open: number) => void
  floor: number
}

export function createGiftBox(bank: TextureBank, w = 2.3, h = 0.92): GiftBox {
  const group = new THREE.Group()
  group.name = 'giftbox'
  const blush = new THREE.MeshStandardMaterial({ map: bank.linen('#F2C3CE'), roughness: 0.62 })
  const ivory = new THREE.MeshStandardMaterial({ map: bank.linen('#FBF3EA'), roughness: 0.7 })
  const ribbon = new THREE.MeshPhysicalMaterial({ color: '#B54F69', roughness: 0.32, sheen: 0.8, sheenColor: new THREE.Color('#FFC2D1') })

  const wallShape = roundedRectShape(w, w, 0.2)
  wallShape.holes.push(roundedRectPath(w - 0.1, w - 0.1, 0.16))
  const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: h, bevelEnabled: false, curveSegments: 20 })
  wallGeo.rotateX(-Math.PI / 2)
  const walls = new THREE.Mesh(wallGeo, [ivory, blush])
  walls.castShadow = true
  walls.receiveShadow = true

  const floorGeo = new THREE.ExtrudeGeometry(roundedRectShape(w - 0.02, w - 0.02, 0.19), { depth: 0.05, bevelEnabled: false, curveSegments: 20 })
  floorGeo.rotateX(-Math.PI / 2)
  const floor = new THREE.Mesh(floorGeo, ivory)
  floor.receiveShadow = true

  // Satin ribbon bands on four faces
  const bandGeo = new THREE.BoxGeometry(0.16, h + 0.004, 0.01)
  const bands = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(bandGeo, ribbon)
    const a = (i / 4) * TAU
    b.position.set(Math.sin(a) * (w / 2 + 0.006), h / 2, Math.cos(a) * (w / 2 + 0.006))
    b.rotation.y = a
    bands.add(b)
  }

  // Pleated parchment cup liner
  const liner = new THREE.CylinderGeometry(1.02, 0.8, 0.6, 128, 1, true)
  const lp = liner.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i)
    const z = lp.getZ(i)
    const a = Math.atan2(x, z)
    const k = 1 + 0.035 * Math.sin(a * 32)
    lp.setX(i, x * k)
    lp.setZ(i, z * k)
  }
  liner.computeVertexNormals()
  liner.translate(0, 0.35, 0)
  const linerMesh = new THREE.Mesh(liner, new THREE.MeshStandardMaterial({ map: bank.parchment(), roughness: 0.8, side: THREE.DoubleSide }))
  linerMesh.receiveShadow = true

  // Hinged lid
  const lid = new THREE.Group()
  lid.position.set(0, h, -w / 2)
  const lidGeo = new THREE.ExtrudeGeometry(roundedRectShape(w + 0.06, w + 0.06, 0.22), {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 3,
    curveSegments: 20,
  })
  lidGeo.rotateX(-Math.PI / 2)
  const lidMesh = new THREE.Mesh(lidGeo, [blush, blush])
  lidMesh.position.set(0, 0, w / 2)
  lidMesh.castShadow = true
  const lidBand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, w + 0.08), ribbon)
  lidBand.position.set(0, 0.12, w / 2)
  const bow = new THREE.Group()
  const loopGeo = new THREE.TorusGeometry(0.13, 0.035, 10, 32)
  loopGeo.scale(1, 0.55, 1)
  const l1 = new THREE.Mesh(loopGeo, ribbon)
  l1.rotation.set(Math.PI / 2, 0, 0.5)
  l1.position.set(-0.12, 0.15, 0)
  const l2 = new THREE.Mesh(loopGeo, ribbon)
  l2.rotation.set(Math.PI / 2, 0, -0.5)
  l2.position.set(0.12, 0.15, 0)
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), ribbon)
  knot.position.y = 0.15
  knot.scale.set(1, 0.7, 1)
  bow.add(l1, l2, knot)
  bow.position.set(0, 0, w / 2)
  lid.add(lidMesh, lidBand, bow)

  group.add(walls, floor, bands, linerMesh, lid)
  return {
    group,
    lid,
    floor: 0.05,
    setLid(open: number) {
      lid.rotation.x = -open * 1.95
    },
  }
}

/* =========================================================================
   Orbiting ingredients
   ========================================================================= */

export interface OrbitItem {
  object: THREE.Object3D
  base: THREE.Vector3
  phase: number
  bob: number
  spin: THREE.Vector3
  scale: number
}

export interface OrbitRing {
  group: THREE.Group
  items: OrbitItem[]
  update: (t: number, dt: number, fade: number, still: boolean) => void
}

const ORBIT_SLOTS: [number, number, number][] = [
  [-1.2, 2.45, -0.4],
  [1.7, 2.4, -0.3],
  [-1.18, 1.25, 1.0],
  [1.95, 1.25, 0.6],
  [-1.05, 0.05, 1.15],
  [1.4, 0.05, 1.05],
  [-0.85, 2.65, -1.0],
  [1.05, 2.55, 0.7],
  [2.3, 1.95, -1.3],
  [-1.5, 1.9, -2.3],
  [0.25, 2.7, -1.5],
]

const ORBIT_SCALE: Partial<Record<OrbitKind, number>> = {
  coffeeBean: 1.9,
  goldBean: 1.9,
  chocoCurl: 1.35,
  whiteCurl: 1.35,
  biscuit: 1.05,
  strawberry: 1.35,
  raspberry: 1.6,
  rosePetal: 1.6,
  pistachio: 2.4,
  cherry: 1.55,
  chocoShard: 1.8,
  cocoaPuff: 1.5,
  matchaPuff: 1.5,
  spoon: 0.85,
}

export function createOrbitRing(bank: TextureBank, kinds: OrbitKind[], syrup: string, seed: number): OrbitRing {
  const group = new THREE.Group()
  group.name = 'orbit'
  const rng = mulberry32(seed)
  const items: OrbitItem[] = []
  let slot = 0
  kinds.forEach((kind) => {
    if (kind === 'syrupArc') {
      const arc = createSyrupArc(syrup, { radius: 1.28, a0: -2.2, a1: 0.9, y0: 2.05, y1: 2.35, thickness: 0.055 })
      arc.rotation.z = -0.12
      group.add(arc)
      items.push({ object: arc, base: new THREE.Vector3(0, 0, 0), phase: rng() * TAU, bob: 0.03, spin: new THREE.Vector3(0, 0, 0), scale: 1 })
      return
    }
    const pos = ORBIT_SLOTS[slot % ORBIT_SLOTS.length]
    slot++
    const obj = createIngredient(bank, kind, rng, syrup)
    const s = ORBIT_SCALE[kind] ?? 1.3
    obj.scale.setScalar(s)
    obj.rotation.set(rng() * TAU, rng() * TAU, rng() * TAU)
    if (kind === 'spoon') obj.rotation.set(0.5, 0.8, -0.35)
    const base = new THREE.Vector3(pos[0], pos[1], pos[2])
    obj.position.copy(base)
    group.add(obj)
    items.push({
      object: obj,
      base,
      phase: rng() * TAU,
      bob: 0.06 + rng() * 0.08,
      spin: kind === 'spoon' ? new THREE.Vector3(0, 0.1, 0) : new THREE.Vector3((rng() - 0.5) * 0.6, (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.4),
      scale: s,
    })
  })
  return {
    group,
    items,
    update(t, dt, fade, still) {
      items.forEach((it) => {
        const f = Math.max(0.0001, fade)
        if (it.spin.lengthSq() === 0) {
          it.object.scale.setScalar(f)
          it.object.position.y = still ? 0 : Math.sin(t * 0.7 + it.phase) * it.bob
          return
        }
        it.object.scale.setScalar(it.scale * f)
        it.object.position.set(it.base.x, it.base.y + (still ? 0 : Math.sin(t * 0.8 + it.phase) * it.bob), it.base.z)
        if (!still) {
          it.object.rotation.x += it.spin.x * dt
          it.object.rotation.y += it.spin.y * dt
          it.object.rotation.z += it.spin.z * dt
        }
      })
    },
  }
}

export { roundedChunk }

/* =========================================================================
   Story tools: espresso cup, piping bag, cocoa sieve
   ========================================================================= */

/** Returns the cup and the local position of its pouring lip. */
export function createEspressoCup(): { group: THREE.Group; lip: THREE.Vector3 } {
  const g = new THREE.Group()
  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#FBF6F1', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 })
  const outer = [
    [0.0, 0.0],
    [0.16, 0.0],
    [0.2, 0.03],
    [0.23, 0.12],
    [0.25, 0.26],
    [0.255, 0.3],
    [0.24, 0.305],
    [0.225, 0.29],
    [0.21, 0.14],
    [0.18, 0.06],
    [0.0, 0.05],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const cup = new THREE.Mesh(new THREE.LatheGeometry(outer, 48), ceramic)
  cup.castShadow = true
  const coffee = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 40),
    new THREE.MeshPhysicalMaterial({ color: '#2A1209', roughness: 0.15, clearcoat: 1 }),
  )
  coffee.rotation.x = -Math.PI / 2
  coffee.position.y = 0.24
  const crema = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.218, 40), new THREE.MeshStandardMaterial({ color: '#B07A48', roughness: 0.6 }))
  crema.rotation.x = -Math.PI / 2
  crema.position.y = 0.241
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 12, 32, Math.PI * 1.3), ceramic)
  handle.position.set(0.255, 0.17, 0)
  handle.rotation.z = -Math.PI * 0.65
  g.add(cup, coffee, crema, handle)
  return { group: g, lip: new THREE.Vector3(-0.255, 0.3, 0) }
}

/** Pastry piping bag with a steel nozzle; tip at local origin pointing down. */
export function createPipingBag(): THREE.Group {
  const g = new THREE.Group()
  const film = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    roughness: 0.35,
    transmission: 0,
    transparent: true,
    opacity: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const filling = new THREE.MeshStandardMaterial({ color: '#F7F1E6', roughness: 0.6 })
  const cone = new THREE.CylinderGeometry(0.3, 0.05, 0.95, 40, 8, true)
  const cp = cone.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < cp.count; i++) {
    const y = cp.getY(i)
    const k = 1 + 0.08 * Math.sin(y * 9) * (0.5 - y)
    cp.setX(i, cp.getX(i) * k)
    cp.setZ(i, cp.getZ(i) * k)
  }
  cone.computeVertexNormals()
  cone.translate(0, 0.475 + 0.09, 0)
  const bag = new THREE.Mesh(cone, film)
  bag.renderOrder = 16
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.045, 0.78, 32), filling)
  inner.position.y = 0.39 + 0.13
  const twist = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.05, 10, 24), film)
  twist.rotation.x = Math.PI / 2
  twist.position.y = 1.06
  // open star tip so the piped ribbon's ridges read as coming from the nozzle
  const nozzleGeo = new THREE.CylinderGeometry(0.06, 0.042, 0.13, 48, 1, true)
  const np = nozzleGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < np.count; i++) {
    const x = np.getX(i)
    const z = np.getZ(i)
    const k = 1 + 0.12 * Math.cos(8 * Math.atan2(x, z))
    np.setX(i, x * k)
    np.setZ(i, z * k)
  }
  nozzleGeo.computeVertexNormals()
  const nozzle = new THREE.Mesh(
    nozzleGeo,
    new THREE.MeshStandardMaterial({ color: '#D7D9DC', metalness: 1, roughness: 0.2, side: THREE.DoubleSide }),
  )
  nozzle.position.y = 0.065
  bag.castShadow = false
  inner.castShadow = true
  g.add(inner, bag, twist, nozzle)
  return g
}

/** Fine brass sieve; mesh centre at local origin. */
export function createSieve(bank: TextureBank): THREE.Group {
  const g = new THREE.Group()
  const brass = new THREE.MeshStandardMaterial({ color: '#C9A46A', metalness: 1, roughness: 0.28 })
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 12, 64), brass)
  rim.rotation.x = Math.PI / 2
  const bowlGeo = new THREE.SphereGeometry(0.46, 40, 12, 0, TAU, Math.PI / 2, Math.PI / 2.6)
  bowlGeo.scale(1, 0.55, 1)
  const mesh = new THREE.Mesh(
    bowlGeo,
    new THREE.MeshStandardMaterial({
      color: '#B8B2A6',
      metalness: 0.9,
      roughness: 0.4,
      alphaMap: bank.sieveMesh(),
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    }),
  )
  const cocoa = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 32, 10, 0, TAU, Math.PI / 2, Math.PI / 2.8),
    new THREE.MeshStandardMaterial({ map: bank.powder('#3E1E16'), roughness: 1 }),
  )
  cocoa.scale.set(1, 0.45, 1)
  cocoa.position.y = 0.04
  cocoa.rotation.x = Math.PI
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.85, 12), brass)
  handle.rotation.z = Math.PI / 2
  handle.position.x = 0.46 + 0.42
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 8, 20), brass)
  hook.position.set(-0.5, 0, 0)
  g.add(rim, mesh, cocoa, handle, hook)
  return g
}
