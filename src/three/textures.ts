import * as THREE from 'three'
import type { SpongeVariant, SwirlStyle } from '../data/varieties'

/* Procedural PBR textures, drawn on offscreen canvases.
   Canvases are cached at module level (shared across WebGL contexts);
   each TextureBank owns the GPU-side CanvasTextures of a single renderer. */

export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const canvasCache = new Map<string, HTMLCanvasElement>()

function memo(
  key: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement {
  const hit = canvasCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) throw new Error('2D canvas context unavailable')
  draw(g, w, h)
  canvasCache.set(key, c)
  return c
}

/* ---------- tileable value noise ---------- */

function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

function valueNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const x0 = ((xi % period) + period) % period
  const y0 = ((yi % period) + period) % period
  const x1 = (x0 + 1) % period
  const y1 = (y0 + 1) % period
  const a = hash2(x0, y0, seed)
  const b = hash2(x1, y0, seed)
  const c = hash2(x0, y1, seed)
  const d = hash2(x1, y1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x: number, y: number, period: number, octaves: number, seed: number): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let f = 1
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * f, y * f, period * f, seed + o * 17)
    norm += amp
    amp *= 0.5
    f *= 2
  }
  return sum / norm
}

function noiseCanvas(size: number, cells: number, octaves: number, seed: number, contrast = 1): HTMLCanvasElement {
  return memo(`noise:${size}:${cells}:${octaves}:${seed}:${contrast}`, size, size, (g, w, h) => {
    const img = g.createImageData(w, h)
    const d = img.data
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbm((x / w) * cells, (y / h) * cells, cells, octaves, seed)
        const v = Math.max(0, Math.min(1, 0.5 + (n - 0.5) * contrast)) * 255
        const i = (y * w + x) * 4
        d[i] = d[i + 1] = d[i + 2] = v
        d[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
}

function wrapDraw(w: number, h: number, x: number, y: number, r: number, fn: (x: number, y: number) => void) {
  fn(x, y)
  if (x < r) fn(x + w, y)
  if (x > w - r) fn(x - w, y)
  if (y < r) fn(x, y + h)
  if (y > h - r) fn(x, y - h)
}

function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex)
  c.offsetHSL(0, 0, amount)
  return `#${c.getHexString()}`
}

/* ---------- savoiardi crumb ---------- */

const SPONGE_COLORS: Record<SpongeVariant, [string, string]> = {
  classic: ['#E8B970', '#C3843F'],
  cocoa: ['#94603E', '#5E3520'],
  matcha: ['#B7C47E', '#7D9046'],
}

function drawPores(g: CanvasRenderingContext2D, w: number, h: number, albedo: boolean) {
  const rng = mulberry32(77)
  for (let i = 0; i < 1700; i++) {
    const x = rng() * w
    const y = rng() * h
    const r = 0.8 + rng() * rng() * 5.2
    const sx = 0.75 + rng() * 0.6
    const rot = rng() * Math.PI
    const a = 0.25 + rng() * 0.45
    wrapDraw(w, h, x, y, r * 2, (px, py) => {
      g.fillStyle = albedo ? `rgba(62, 32, 14, ${a})` : `rgba(20, 20, 20, ${0.5 + a * 0.5})`
      g.beginPath()
      g.ellipse(px, py, r * sx, r, rot, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = albedo ? 'rgba(255, 238, 205, 0.32)' : 'rgba(235, 235, 235, 0.6)'
      g.beginPath()
      g.ellipse(px - r * 0.45, py - r * 0.45, r * 0.42, r * 0.3, rot, 0, Math.PI * 2)
      g.fill()
    })
  }
}

function crumbCanvas(variant: SpongeVariant) {
  return memo(`crumb:${variant}`, 512, 512, (g, w, h) => {
    const [base, toast] = SPONGE_COLORS[variant]
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'multiply'
    g.globalAlpha = 0.5
    g.drawImage(noiseCanvas(512, 8, 4, 11, 1.7), 0, 0)
    g.globalCompositeOperation = 'source-over'
    const rng = mulberry32(5)
    for (let i = 0; i < 70; i++) {
      const x = rng() * w
      const y = rng() * h
      const r = 14 + rng() * 46
      wrapDraw(w, h, x, y, r, (px, py) => {
        const grad = g.createRadialGradient(px, py, 0, px, py, r)
        grad.addColorStop(0, toast)
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        g.globalAlpha = 0.28
        g.fillStyle = grad
        g.fillRect(px - r, py - r, r * 2, r * 2)
      })
    }
    g.globalAlpha = 1
    drawPores(g, w, h, true)
    const r2 = mulberry32(91)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(255, 236, 196, ${0.25 + r2() * 0.4})`
      g.fillRect(r2() * w, r2() * h, 0.8 + r2() * 1.4, 0.8 + r2() * 1.4)
    }
  })
}

function crumbBumpCanvas() {
  return memo('crumbBump', 512, 512, (g, w, h) => {
    g.fillStyle = '#9c9c9c'
    g.fillRect(0, 0, w, h)
    g.globalAlpha = 0.6
    g.globalCompositeOperation = 'overlay'
    g.drawImage(noiseCanvas(512, 16, 3, 23, 1.8), 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    drawPores(g, w, h, false)
  })
}

function crustCanvas() {
  return memo('crust', 256, 256, (g, w, h) => {
    g.fillStyle = '#D99B52'
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'multiply'
    g.globalAlpha = 0.45
    g.drawImage(noiseCanvas(256, 6, 4, 31, 1.6), 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    const rng = mulberry32(13)
    for (let i = 0; i < 760; i++) {
      const x = rng() * w
      const y = rng() * h
      const r = 0.6 + rng() * 1.6
      g.fillStyle = 'rgba(120, 70, 30, 0.35)'
      g.fillRect(x + 0.6, y + 0.6, r * 1.4, r * 1.4)
      g.fillStyle = `rgba(255, 250, 238, ${0.65 + rng() * 0.35})`
      g.fillRect(x, y, r * 1.4, r * 1.4)
    }
  })
}

/* ---------- mascarpone ---------- */

function creamCanvas(specks: boolean) {
  return memo(`cream:${specks}`, 512, 512, (g, w, h) => {
    g.fillStyle = '#FFFDF8'
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'multiply'
    g.globalAlpha = 0.12
    g.drawImage(noiseCanvas(512, 4, 4, 41, 1.6), 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    g.strokeStyle = 'rgba(150, 120, 90, 0.05)'
    g.lineWidth = 6
    const pr = mulberry32(44)
    for (let i = 0; i < 14; i++) {
      const y0 = pr() * h
      g.beginPath()
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + Math.sin((x / w) * Math.PI * 2 * (1 + (i % 3)) + i) * 10
        if (x === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
    if (specks) {
      const rng = mulberry32(19)
      for (let i = 0; i < 900; i++) {
        const x = rng() * w
        const y = rng() * h
        const r = 0.45 + rng() * 1.1
        g.fillStyle = `rgba(42, 24, 14, ${0.45 + rng() * 0.4})`
        g.beginPath()
        g.ellipse(x, y, r, r * (0.6 + rng() * 0.6), rng() * Math.PI, 0, Math.PI * 2)
        g.fill()
      }
    }
  })
}

function creamBumpCanvas() {
  return noiseCanvas(256, 5, 3, 53, 1.3)
}

/* ---------- swirl ribbon / marble ---------- */

function swirlCanvas(a: string, b: string, style: SwirlStyle) {
  return memo(`swirl:${a}:${b}:${style}`, 384, 256, (g, w, h) => {
    // Domain-warped marble: organic compote ribbons folded through cream.
    const ca = new THREE.Color(a)
    const cb = new THREE.Color(b)
    const dark = ca.clone().multiplyScalar(0.62)
    const img = g.createImageData(w, h)
    const d = img.data
    const seed = style === 'veil' ? 3 : style === 'ribbon' ? 8 : 21
    const lo = style === 'veil' ? 0.55 : style === 'ribbon' ? 0.12 : -0.15
    const hi = style === 'veil' ? 0.85 : style === 'ribbon' ? 0.42 : 0.6
    const freq = style === 'veil' ? 4 : 5
    const tmp = new THREE.Color()
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w
        const v = y / h
        const q = fbm(u * 4, v * 2.6, 4, 4, seed)
        const r = fbm(u * 4 + 1.7, v * 2.6 + 9.2, 4, 4, seed + 5)
        const band = Math.sin((v * freq + q * 3.4 + r * 1.6) * Math.PI)
        const t = Math.min(1, Math.max(0, (band - lo) / (hi - lo)))
        const tt = t * t * (3 - 2 * t)
        const depth = Math.min(1, Math.max(0, (band - hi) / 0.5))
        tmp.copy(ca).lerp(dark, depth * 0.7 + (r - 0.5) * 0.3)
        tmp.lerp(cb, 1 - tt)
        // fine creamy grain
        const grain = (hash2(x, y, 7) - 0.5) * 0.04
        const i = (y * w + x) * 4
        d[i] = Math.max(0, Math.min(255, (tmp.r + grain) * 255))
        d[i + 1] = Math.max(0, Math.min(255, (tmp.g + grain) * 255))
        d[i + 2] = Math.max(0, Math.min(255, (tmp.b + grain) * 255))
        d[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
}

/* ---------- powders ---------- */

function powderCanvas(color: string) {
  return memo(`powder:${color}`, 256, 256, (g, w, h) => {
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'overlay'
    g.globalAlpha = 0.32
    g.drawImage(noiseCanvas(256, 8, 4, 61, 1.5), 0, 0)
    g.globalAlpha = 0.22
    g.drawImage(noiseCanvas(256, 48, 2, 62, 1.6), 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    const rng = mulberry32(29)
    const light = shade(color, 0.08)
    const dark = shade(color, -0.08)
    for (let i = 0; i < 700; i++) {
      g.fillStyle = rng() > 0.5 ? light : dark
      g.globalAlpha = 0.2 + rng() * 0.3
      g.fillRect(rng() * w, rng() * h, 1 + rng(), 1 + rng())
    }
    g.globalAlpha = 1
  })
}

function powderBumpCanvas() {
  return noiseCanvas(256, 32, 3, 67, 1.4)
}

function blobCanvas() {
  return memo('blob', 128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.45, 'rgba(255,255,255,0.55)')
    grad.addColorStop(0.75, 'rgba(255,255,255,0.15)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
  })
}

function meshCanvas() {
  return memo('sieveMesh', 256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.strokeStyle = 'rgba(255,255,255,1)'
    g.lineWidth = 1.4
    for (let i = 0; i <= w; i += 6) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i, h)
      g.stroke()
      g.beginPath()
      g.moveTo(0, i)
      g.lineTo(w, i)
      g.stroke()
    }
  })
}

/* ---------- terrazzo ---------- */

const TERRAZZO_CHIPS: [string, number][] = [
  ['#D98C9A', 4],
  ['#E7A9B3', 4],
  ['#C9785E', 2],
  ['#FBF3EA', 4],
  ['#FFFFFF', 2],
  ['#A4475C', 2],
  ['#8E3B4C', 1],
  ['#CDB3B0', 2],
]

function drawChips(g: CanvasRenderingContext2D, w: number, h: number, bump: boolean) {
  const rng = mulberry32(101)
  const total = TERRAZZO_CHIPS.reduce((s, c) => s + c[1], 0)
  for (let i = 0; i < 1400; i++) {
    let pick = rng() * total
    let color = TERRAZZO_CHIPS[0][0]
    for (const [c, wgt] of TERRAZZO_CHIPS) {
      pick -= wgt
      if (pick <= 0) {
        color = c
        break
      }
    }
    const x = rng() * w
    const y = rng() * h
    const r = 2 + rng() * rng() * 16
    const sides = 4 + Math.floor(rng() * 4)
    const rot = rng() * Math.PI
    const jitter: number[] = []
    for (let s = 0; s < sides; s++) jitter.push(0.6 + rng() * 0.5)
    wrapDraw(w, h, x, y, r * 1.2, (px, py) => {
      g.fillStyle = bump ? (color === '#FFFFFF' || color === '#FBF3EA' ? '#c8c8c8' : '#b4b4b4') : color
      g.beginPath()
      for (let s = 0; s < sides; s++) {
        const a = rot + (s / sides) * Math.PI * 2
        const rr = r * jitter[s]
        const vx = px + Math.cos(a) * rr
        const vy = py + Math.sin(a) * rr
        if (s === 0) g.moveTo(vx, vy)
        else g.lineTo(vx, vy)
      }
      g.closePath()
      g.fill()
    })
  }
}

function terrazzoCanvas() {
  return memo('terrazzo', 1024, 1024, (g, w, h) => {
    g.fillStyle = '#F0DBD9'
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'multiply'
    g.globalAlpha = 0.12
    g.drawImage(noiseCanvas(512, 12, 4, 71, 1.6), 0, 0, w, h)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    drawChips(g, w, h, false)
  })
}

function terrazzoBumpCanvas() {
  return memo('terrazzoBump', 1024, 1024, (g, w, h) => {
    g.fillStyle = '#808080'
    g.fillRect(0, 0, w, h)
    drawChips(g, w, h, true)
  })
}

/* ---------- fruit ---------- */

function strawberryCanvas(bump: boolean) {
  return memo(`strawberry:${bump}`, 256, 256, (g, w, h) => {
    if (bump) {
      g.fillStyle = '#909090'
      g.fillRect(0, 0, w, h)
    } else {
      const grad = g.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#F7C9B0')
      grad.addColorStop(0.12, '#EE4B52')
      grad.addColorStop(0.55, '#D2152F')
      grad.addColorStop(1, '#B30E27')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
    }
    const rows = 12
    const cols = 14
    for (let r = 1; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = ((c + (r % 2) * 0.5) / cols) * w
        const y = (r / rows) * h
        wrapDraw(w, h, x, y, 8, (px, py) => {
          g.fillStyle = bump ? '#3a3a3a' : 'rgba(110, 0, 12, 0.45)'
          g.beginPath()
          g.ellipse(px, py, 4.2, 5.4, 0, 0, Math.PI * 2)
          g.fill()
          if (!bump) {
            g.fillStyle = '#F2D06B'
            g.beginPath()
            g.ellipse(px, py, 1.7, 2.6, 0, 0, Math.PI * 2)
            g.fill()
          }
        })
      }
    }
  })
}

/* ---------- glass + liquids ---------- */

function streakCanvas() {
  return memo('streak', 64, 256, (g, w, h) => {
    const img = g.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const vy = Math.pow(Math.sin((y / (h - 1)) * Math.PI), 1.4)
      for (let x = 0; x < w; x++) {
        const dx = (x / (w - 1) - 0.5) / 0.24
        const a = Math.exp(-dx * dx) * vy * 255
        const i = (y * w + x) * 4
        img.data[i] = img.data[i + 1] = img.data[i + 2] = a
        img.data[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
}

function streamCanvas() {
  return memo('stream', 64, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, w, h)
    const rng = mulberry32(55)
    for (let i = 0; i < 26; i++) {
      const x = rng() * w
      const lw = 1 + rng() * 5
      const v = 190 + Math.floor(rng() * 60)
      g.strokeStyle = `rgba(${v},${v},${v},0.8)`
      g.lineWidth = lw
      g.beginPath()
      for (let y = 0; y <= h; y += 8) {
        const px = x + Math.sin((y / h) * Math.PI * 4 + i) * 2.5
        if (y === 0) g.moveTo(px, y)
        else g.lineTo(px, y)
      }
      g.stroke()
    }
    g.fillStyle = 'rgba(255,255,255,0.55)'
    g.fillRect(w * 0.18, 0, w * 0.1, h)
  })
}

export interface TickMark {
  v: number
  label?: string
  major?: boolean
}

function ticksCanvas(marks: TickMark[]) {
  const key = `ticks:${marks.map((m) => `${m.v.toFixed(3)}${m.label ?? ''}`).join('|')}`
  return memo(key, 256, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.font = '600 30px ui-monospace, SFMono-Regular, Menlo, monospace'
    g.textBaseline = 'middle'
    marks.forEach((m) => {
      const y = (1 - m.v) * h
      const len = m.label ? 92 : m.major ? 62 : 38
      g.fillStyle = 'rgba(98, 59, 64, 0.35)'
      g.fillRect(20, y + 2, len, m.label ? 4 : 3)
      g.fillStyle = 'rgba(255, 255, 255, 0.95)'
      g.fillRect(18, y, len, m.label ? 4 : 3)
      if (m.label) {
        g.fillStyle = 'rgba(98, 59, 64, 0.35)'
        g.fillText(m.label, 124, y + 2)
        g.fillStyle = 'rgba(255, 255, 255, 0.95)'
        g.fillText(m.label, 122, y)
      }
    })
  })
}

function parchmentCanvas() {
  return memo('parchment', 512, 128, (g, w, h) => {
    g.fillStyle = '#F7EDDC'
    g.fillRect(0, 0, w, h)
    const pleats = 32
    for (let i = 0; i < pleats; i++) {
      const x0 = (i / pleats) * w
      const pw = w / pleats
      const grad = g.createLinearGradient(x0, 0, x0 + pw, 0)
      grad.addColorStop(0, 'rgba(120, 80, 40, 0.12)')
      grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.4)')
      grad.addColorStop(1, 'rgba(120, 80, 40, 0.08)')
      g.fillStyle = grad
      g.fillRect(x0, 0, pw, h)
    }
  })
}

function linenCanvas(color: string) {
  return memo(`linen:${color}`, 256, 256, (g, w, h) => {
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
    g.globalAlpha = 0.05
    g.fillStyle = '#000'
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1)
    g.fillStyle = '#fff'
    for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h)
    g.globalAlpha = 0.12
    g.globalCompositeOperation = 'overlay'
    g.drawImage(noiseCanvas(256, 16, 3, 83, 1.5), 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
  })
}

/* ---------- per-renderer texture bank ---------- */

export class TextureBank {
  private textures = new Map<string, THREE.Texture>()

  constructor(private anisotropy = 4) {}

  private make(key: string, source: () => HTMLCanvasElement, color: boolean, wrap = true): THREE.Texture {
    const hit = this.textures.get(key)
    if (hit) return hit
    const t = new THREE.CanvasTexture(source())
    if (color) t.colorSpace = THREE.SRGBColorSpace
    if (wrap) {
      t.wrapS = THREE.RepeatWrapping
      t.wrapT = THREE.RepeatWrapping
    }
    t.anisotropy = this.anisotropy
    t.needsUpdate = true
    this.textures.set(key, t)
    return t
  }

  crumb(v: SpongeVariant) {
    return this.make(`crumb:${v}`, () => crumbCanvas(v), true)
  }
  crumbBump() {
    return this.make('crumbBump', crumbBumpCanvas, false)
  }
  crust() {
    return this.make('crust', crustCanvas, true)
  }
  cream(specks: boolean) {
    return this.make(`cream:${specks}`, () => creamCanvas(specks), true)
  }
  creamBump() {
    return this.make('creamBump', creamBumpCanvas, false)
  }
  swirl(a: string, b: string, style: SwirlStyle) {
    return this.make(`swirl:${a}:${b}:${style}`, () => swirlCanvas(a, b, style), true)
  }
  powder(color: string) {
    return this.make(`powder:${color}`, () => powderCanvas(color), true)
  }
  powderBump() {
    return this.make('powderBump', powderBumpCanvas, false)
  }
  terrazzo() {
    return this.make('terrazzo', terrazzoCanvas, true)
  }
  terrazzoBump() {
    return this.make('terrazzoBump', terrazzoBumpCanvas, false)
  }
  strawberry() {
    return this.make('strawberry', () => strawberryCanvas(false), true)
  }
  strawberryBump() {
    return this.make('strawberryBump', () => strawberryCanvas(true), false)
  }
  streak() {
    return this.make('streak', streakCanvas, false, false)
  }
  stream() {
    return this.make('stream', streamCanvas, true)
  }
  ticks(marks: TickMark[]) {
    const key = `ticks:${marks.map((m) => `${m.v.toFixed(3)}${m.label ?? ''}`).join('|')}`
    return this.make(key, () => ticksCanvas(marks), true, false)
  }
  blob() {
    return this.make('blob', blobCanvas, false, false)
  }
  sieveMesh() {
    return this.make('sieveMesh', meshCanvas, false)
  }
  parchment() {
    return this.make('parchment', parchmentCanvas, true)
  }
  linen(color: string) {
    return this.make(`linen:${color}`, () => linenCanvas(color), true)
  }

  /** Pre-generates the textures every stage needs so the first frame never hitches. */
  warm(colors: string[] = []) {
    this.terrazzo()
    this.terrazzoBump()
    this.crumbBump()
    this.creamBump()
    this.powderBump()
    this.streak()
    colors.forEach((c) => this.powder(c))
  }

  dispose() {
    this.textures.forEach((t) => t.dispose())
    this.textures.clear()
  }
}
