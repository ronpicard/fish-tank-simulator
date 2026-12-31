import * as THREE from 'three'
import {
  airFragment, bubbleFragment, bubbleVertex, photoFragment, planeVertex, plantFragment, plantVertex, reefFragment,
  sandFaceFragment, sandFragment, surfaceFragment, waterFragment,
} from './shaders.ts'
import { CUTOUT, PHOTO_ASPECT, PIECES, viewHalfHeight, WIDE_REEF_Z, wideTank, type Tank } from './tank.ts'
import { seededRandom } from './simulation.ts'

const WATER = new THREE.Vector3(0.036, 0.150, 0.250)
type Uniforms = Record<string, THREE.IUniform>

/** Everything in the tank that is not an animal. */
export class Scenery {
  root = new THREE.Group()
  /** Shared by every material, so one write moves the whole tank. */
  shared = {
    uTime: { value: 0 }, uSurfaceTime: { value: 0 }, uMood: { value: 0 }, uLight: { value: 1 }, uFlow: { value: 0.5 },
    uDrop: { value: new THREE.Vector3(9, 9, 0) }, uLure: { value: new THREE.Vector4(9, 9, 0, 0) }, uWater: { value: WATER },
    uScale: { value: 800 }, uAspect: { value: 0.5 }, uSurface: { value: 1 },
  }
  private wide = new THREE.Group()
  private tall = new THREE.Group()
  private islands: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = []
  private shade = Array.from({ length: 4 }, () => new THREE.Vector4(9, 9, 1, 1))
  private water: THREE.Mesh
  private sand: THREE.Mesh
  private sandFace: THREE.Mesh
  private surface: THREE.Mesh
  private air: THREE.Mesh
  private plants: THREE.Mesh | null = null
  private bubbles: THREE.Points | null = null
  private unit = new THREE.PlaneGeometry(1, 1)
  private layout = ''
  private cutout: THREE.Texture

  constructor(photo: THREE.Texture, cutout: THREE.Texture) {
    this.cutout = cutout
    this.root.add(this.wide, this.tall)
    const tank = wideTank()
    // Drawn larger than the photograph so its edges can run on past the frame.
    const extend = 3
    const geometry = new THREE.PlaneGeometry(1, 1)
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * extend + 0.5, (uv.getY(i) - 0.5) * extend + 0.5)
    const room = new THREE.Mesh(geometry, this.material(photoFragment, { uTexture: { value: photo } }, { depthWrite: false }))
    room.position.z = -5
    room.scale.set(2 * viewHalfHeight(tank, -5) * PHOTO_ASPECT * extend, 2 * viewHalfHeight(tank, -5) * extend, 1)
    room.renderOrder = -10
    // The same reef again at its real depth, so distant fish disappear behind it.
    const unit = 2 * viewHalfHeight(tank, WIDE_REEF_Z) / 941
    const reef = new THREE.Mesh(this.unit, this.reefMaterial(new THREE.Vector4(0, 0, 1, 1), 0, 0.5))
    reef.scale.set(CUTOUT.width * unit, CUTOUT.height * unit, 1)
    reef.position.set((CUTOUT.x + CUTOUT.width / 2 - 836) * unit, (470.5 - CUTOUT.y - CUTOUT.height / 2) * unit, WIDE_REEF_Z)
    this.wide.add(room, reef)

    this.water = this.plane(waterFragment, -10, { depthWrite: false })
    this.surface = this.plane(surfaceFragment, -8, { transparent: true, depthWrite: false, side: THREE.DoubleSide })
    this.sand = this.plane(sandFragment, -7, { side: THREE.DoubleSide }, { uShade: { value: this.shade } })
    this.sandFace = this.plane(sandFaceFragment, 5)
    this.air = this.plane(airFragment, 30, { transparent: true, depthWrite: false })
  }

  private material(fragmentShader: string, uniforms: Uniforms = {}, options: THREE.ShaderMaterialParameters = {}) {
    return new THREE.ShaderMaterial({ vertexShader: planeVertex, fragmentShader, uniforms: { ...this.shared, ...uniforms }, ...options })
  }
  private reefMaterial(piece: THREE.Vector4, haze: number, cut: number, options: THREE.ShaderMaterialParameters = {}) {
    return this.material(reefFragment, {
      uTexture: { value: this.cutout }, uPiece: { value: piece }, uHaze: { value: haze }, uCut: { value: cut },
      uSource: { value: new THREE.Vector4(CUTOUT.x, CUTOUT.y, CUTOUT.width, CUTOUT.height) },
    }, options)
  }
  private plane(fragment: string, order: number, options: THREE.ShaderMaterialParameters = {}, uniforms: Uniforms = {}) {
    const mesh = new THREE.Mesh(this.unit, this.material(fragment, uniforms, options))
    mesh.renderOrder = order; mesh.frustumCulled = false
    this.tall.add(mesh)
    return mesh
  }

  arrange(tank: Tank, aspect: number) {
    const tall = tank.kind === 'tall'
    this.wide.visible = !tall; this.tall.visible = tall
    this.shared.uSurface.value = tank.surface; this.shared.uAspect.value = aspect
    if (tall) {
      const span = (z: number) => 2 * viewHalfHeight(tank, z) * Math.max(aspect, 0.36) * 1.15
      const front = tank.front, far = -2.5
      this.water.position.z = far; this.water.scale.set(2 * viewHalfHeight(tank, far) * aspect, 2 * viewHalfHeight(tank, far), 1)
      for (const [mesh, y] of [[this.sand, tank.floor], [this.surface, tank.surface]] as const) {
        mesh.rotation.x = -Math.PI / 2
        mesh.position.set(0, y, (front + far) / 2); mesh.scale.set(span(far), front - far, 1)
      }
      const bottom = -viewHalfHeight(tank, front) - 0.02, top = viewHalfHeight(tank, front) + 0.02
      this.sandFace.position.set(0, (bottom + tank.floor) / 2, front); this.sandFace.scale.set(span(front), tank.floor - bottom, 1)
      this.air.position.set(0, (top + tank.surface - 0.03) / 2, front + 0.01); this.air.scale.set(span(front), top - tank.surface + 0.03, 1)
      tank.islands.forEach((island, i) => {
        const piece = PIECES[island.piece]
        const crop = new THREE.Vector4(piece.x / CUTOUT.width, 0, piece.width / CUTOUT.width, 1)
        if (island.mirror) { crop.x += crop.z; crop.z *= -1 }
        let mesh = this.islands[i]
        if (!mesh) {
          mesh = new THREE.Mesh(this.unit, this.reefMaterial(crop, island.haze, 0.06, { transparent: true }))
          mesh.renderOrder = -4 + i
          this.islands[i] = mesh; this.tall.add(mesh)
        } else mesh.material.uniforms.uPiece.value = crop
        const height = island.width * CUTOUT.height / piece.width
        mesh.scale.set(island.width, height, 1)
        // The bottom of the picture is feathered sand; bed it slightly into the floor.
        mesh.position.set(island.x, tank.floor + height / 2 - height * 0.075, island.z)
        this.shade[i].set(island.x, island.z + 0.02, island.width * 0.5, 0.26)
      })
    }
    const layout = `${tank.kind}:${tall ? Math.round(aspect * 12) : 0}`
    if (layout !== this.layout) { this.layout = layout; this.plant(tank); this.bubble(tank) }
  }

  /** Swaying seagrass and feathery algae, drawn in one call. */
  private plant(tank: Tank) {
    if (this.plants) { this.plants.geometry.dispose(); (this.plants.material as THREE.Material).dispose(); this.tall.remove(this.plants); this.plants = null }
    if (tank.kind !== 'tall') return
    const random = seededRandom(91), half = tank.halfWidth
    const blade = new THREE.PlaneGeometry(1, 1, 2, 14)
    const roots: number[] = [], shapes: number[] = []
    const clump = (x: number, z: number, spread: number, count: number, tall: number, width: number, kind: number) => {
      for (let i = 0; i < count; i++) {
        const off = (random() + random() - 1) * spread, reach = 1 - Math.abs(off / spread) * 0.45
        roots.push(x + off, tank.floor - 0.06, z + (random() - 0.5) * 0.24, random() * 6.283)
        shapes.push(tall * reach * (0.62 + random() * 0.42), width * (0.75 + random() * 0.5), (random() - 0.5) * 0.24 + off * 0.35, kind)
      }
    }
    const back = -1.45
    clump(half(back) * 0.70, back, 0.34, 34, 2.35, 0.055, 0)
    clump(-half(-1.3) * 0.84, -1.30, 0.26, 24, 2.0, 0.055, 0)
    clump(-half(-0.8) * 0.12, -1.40, 0.26, 12, 0.86, 0.10, 1)
    clump(half(-0.6) * 0.98, -0.62, 0.17, 13, 0.80, 0.095, 2)
    clump(-half(-0.7) * 0.98, -0.66, 0.15, 11, 0.92, 0.10, 1)
    clump(half(0.05) * 0.90, 0.02, 0.13, 15, 0.42, 0.030, 0)
    if (half(0) > 0.95) { clump(half(-1.4) * 0.12, -1.5, 0.28, 22, 1.55, 0.055, 0); clump(-half(0) * 0.05, -0.75, 0.16, 8, 0.6, 0.14, 2) }
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.index = blade.index
    geometry.setAttribute('position', blade.getAttribute('position')); geometry.setAttribute('uv', blade.getAttribute('uv'))
    geometry.setAttribute('aRoot', new THREE.InstancedBufferAttribute(new Float32Array(roots), 4))
    geometry.setAttribute('aShape', new THREE.InstancedBufferAttribute(new Float32Array(shapes), 4))
    geometry.instanceCount = roots.length / 4
    this.plants = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader: plantVertex, fragmentShader: plantFragment, uniforms: this.shared, side: THREE.DoubleSide }))
    this.plants.frustumCulled = false; this.plants.renderOrder = -6
    this.tall.add(this.plants)
  }

  private bubble(tank: Tank) {
    if (this.bubbles) { this.bubbles.geometry.dispose(); (this.bubbles.material as THREE.Material).dispose(); this.root.remove(this.bubbles) }
    const random = seededRandom(123), positions: number[] = [], seeds: number[] = []
    const tall = tank.kind === 'tall'
    const vents = tall
      ? [[tank.halfWidth(-1.2) * 0.42, -1.2, 13], [-tank.halfWidth(-0.55) * 0.30, -0.6, 9]]
      : [[1.52, -0.9, 10], [-0.62, -0.75, 7]]
    for (const [x, z, count] of vents) for (let i = 0; i < count; i++) {
      positions.push(x, tank.floor + 0.32, z); seeds.push(random(), random(), random(), 0)
    }
    for (let i = 0; i < 46; i++) {
      const z = tank.back + random() * (tank.front - tank.back)
      positions.push((random() * 2 - 1) * tank.halfWidth(z) * 0.94, tank.floor + 0.25 + random() * (tank.surface - tank.floor - 0.5), z)
      seeds.push(random(), random(), random(), 1)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4))
    this.bubbles = new THREE.Points(geometry, new THREE.ShaderMaterial({ vertexShader: bubbleVertex, fragmentShader: bubbleFragment, uniforms: this.shared, transparent: true, depthWrite: false }))
    this.bubbles.frustumCulled = false; this.bubbles.renderOrder = 20
    this.root.add(this.bubbles)
  }
}
