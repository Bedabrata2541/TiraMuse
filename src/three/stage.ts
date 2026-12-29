import * as THREE from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { TextureBank } from './textures'

export interface StageLights {
  key: THREE.DirectionalLight
  rim: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
}

export interface Stage {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls | null
  bank: TextureBank
  canvas: HTMLCanvasElement
  lights: StageLights
  width: number
  height: number
  reducedMotion: boolean
  coarsePointer: boolean
}

export interface SceneController {
  update: (dt: number, t: number) => void
  resize?: (width: number, height: number) => void
  dispose: () => void
}
