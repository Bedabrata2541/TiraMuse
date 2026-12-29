import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { TextureBank } from './textures'
import { disposeObject } from './models'
import type { SceneController, Stage } from './stage'
import { prefersReducedMotion } from '../lib/useReducedMotion'

export interface CanvasControlsOptions {
  minPolar?: number
  maxPolar?: number
  minDistance?: number
  maxDistance?: number
  rotateSpeed?: number
}

interface TiramisuCanvasProps<T extends SceneController> {
  create: (stage: Stage) => T
  onReady?: (controller: T) => void
  onError?: () => void
  camera: { fov: number; position: [number, number, number]; target: [number, number, number] }
  controls?: CanvasControlsOptions | false
  className?: string
  ariaLabel: string
}

/**
 * Single managed WebGL host. Owns renderer, scene, studio lighting, RoomEnvironment
 * reflections and OrbitControls; renders only while on screen and disposes every
 * GPU resource on unmount.
 */
export default function TiramisuCanvas<T extends SceneController>({
  create,
  onReady,
  onError,
  camera: cameraOpts,
  controls: controlsOpts = false,
  className = '',
  ariaLabel,
}: TiramisuCanvasProps<T>) {
  const hostRef = useRef<HTMLDivElement>(null)
  const createRef = useRef(create)
  const readyRef = useRef(onReady)
  const errorRef = useRef(onError)
  const cameraRef = useRef(cameraOpts)
  const controlsRef = useRef(controlsOpts)
  const [failed, setFailed] = useState(false)
  createRef.current = create
  readyRef.current = onReady
  errorRef.current = onError

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      setFailed(true)
      errorRef.current?.()
      return
    }

    const width = Math.max(1, host.clientWidth)
    const height = Math.max(1, host.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap

    const canvas = renderer.domElement
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.display = 'block'
    canvas.style.outline = 'none'
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', ariaLabel)
    host.appendChild(canvas)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    const envRT = pmrem.fromScene(room, 0.04)
    scene.environment = envRT.texture
    scene.environmentIntensity = 0.6
    room.dispose()
    pmrem.dispose()

    const co = cameraRef.current
    const camera = new THREE.PerspectiveCamera(co.fov, width / height, 0.1, 100)
    camera.position.set(...co.position)
    camera.lookAt(...co.target)

    // Three-point warm studio lighting
    const key = new THREE.DirectionalLight('#FFF0E0', 2.5)
    key.position.set(-4.5, 7.5, 5)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.left = -3.4
    key.shadow.camera.right = 3.4
    key.shadow.camera.top = 3.4
    key.shadow.camera.bottom = -3.4
    key.shadow.camera.near = 1
    key.shadow.camera.far = 22
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.02
    key.shadow.radius = 7
    key.shadow.blurSamples = 16
    const hemi = new THREE.HemisphereLight(0xfde8ee, 0xb37a84, 1.15)
    const rim = new THREE.DirectionalLight('#FFE3EA', 2.1)
    rim.position.set(4.5, 3.5, -5)
    scene.add(key, key.target, hemi, rim)

    const coarsePointer = window.matchMedia('(pointer: coarse)').matches
    let controls: OrbitControls | null = null
    const copts = controlsRef.current
    if (copts) {
      controls = new OrbitControls(camera, canvas)
      controls.target.set(...co.target)
      controls.enableDamping = true
      controls.dampingFactor = 0.075
      controls.enablePan = false
      controls.enableZoom = false
      controls.rotateSpeed = copts.rotateSpeed ?? 0.65
      controls.minPolarAngle = copts.minPolar ?? 0.35
      controls.maxPolarAngle = copts.maxPolar ?? 1.72
      controls.minDistance = copts.minDistance ?? 3
      controls.maxDistance = copts.maxDistance ?? 14
      controls.update()
      // Let vertical swipes scroll the page on touch devices; horizontal drags still orbit.
      if (coarsePointer) canvas.style.touchAction = 'pan-y'
    }

    // Scroll-safe zoom guard: wheel only zooms while Ctrl/Cmd is held.
    const onKey = (e: KeyboardEvent) => {
      if (controls) controls.enableZoom = e.ctrlKey || e.metaKey
    }
    const onBlur = () => {
      if (controls) controls.enableZoom = false
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', onBlur)

    const bank = new TextureBank(Math.min(8, renderer.capabilities.getMaxAnisotropy()))
    const stage: Stage = {
      renderer,
      scene,
      camera,
      controls,
      bank,
      canvas,
      lights: { key, rim, hemi },
      width,
      height,
      reducedMotion: prefersReducedMotion(),
      coarsePointer,
    }

    let controller: T | null = null
    try {
      controller = createRef.current(stage)
    } catch (err) {
      console.warn('TiraMuse: 3D scene failed to build', err)
    }

    if (!controller) {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', onBlur)
      controls?.dispose()
      disposeObject(scene)
      bank.dispose()
      envRT.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
      setFailed(true)
      errorRef.current?.()
      return
    }
    const ctrl = controller
    ctrl.resize?.(width, height)

    let last = performance.now()
    let elapsed = 0
    const loop = () => {
      const now = performance.now()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      elapsed += dt
      ctrl.update(dt, elapsed)
      controls?.update()
      renderer.render(scene, camera)
    }

    let running = false
    let onScreen = true
    const setRunning = (on: boolean) => {
      if (on === running) return
      running = on
      if (on) last = performance.now()
      renderer.setAnimationLoop(on ? loop : null)
    }
    const sync = () => setRunning(onScreen && document.visibilityState === 'visible')

    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries.some((e) => e.isIntersecting)
        sync()
      },
      { rootMargin: '120px' },
    )
    io.observe(host)
    document.addEventListener('visibilitychange', sync)

    const ro = new ResizeObserver(() => {
      const w = Math.max(1, host.clientWidth)
      const h = Math.max(1, host.clientHeight)
      if (w === stage.width && h === stage.height) return
      stage.width = w
      stage.height = h
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      ctrl.resize?.(w, h)
    })
    ro.observe(host)

    // Compile shaders and paint one frame before revealing.
    let readyRaf = 0
    try {
      renderer.compile(scene, camera)
      loop()
    } catch (err) {
      console.warn('TiraMuse: first frame failed', err)
    }
    readyRaf = requestAnimationFrame(() => readyRef.current?.(ctrl))
    sync()

    return () => {
      cancelAnimationFrame(readyRaf)
      renderer.setAnimationLoop(null)
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', onBlur)
      ctrl.dispose()
      controls?.dispose()
      disposeObject(scene)
      bank.dispose()
      envRT.dispose()
      key.shadow.map?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={hostRef} className={className || 'relative h-full w-full'}>
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
          <p className="max-w-xs font-serif text-xl italic text-ink-soft">
            Your browser is keeping the 3D atelier closed. Everything else still works beautifully.
          </p>
        </div>
      )}
    </div>
  )
}
