import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createFishModel, createCreatureModel, type AnimalModel } from './animalModels.ts'
import { waterLight } from './modelParts.ts'
import { changeTank, createWorld, describe, dropFood, MAX_FOOD, naturalMood, setNight, setPopulation, stepWorld, type World } from './simulation.ts'
import { BOTTOM_SIZES, FOOT_HEIGHTS, createBottomLife, stepBottomLife, type BottomDweller } from './bottomLife.ts'
import { ROSTER } from './species.ts'
import { bodyLength, frameWide, groundAt, tankFor, viewHalfHeight, type Tank } from './tank.ts'
import { Scenery } from './scenery.ts'

export type Mood = 'day' | 'dusk' | 'night' | 'auto'
export interface AquariumOptions { paused: boolean; mood: Mood; current: number; population: number; light: number; still: boolean }
/** Swimmers use their place in the roster; crawlers follow after this number. */
export const CRAWLER_ID = 100

const assets = `${import.meta.env.BASE_URL}assets/`
const moods = { day: 0, dusk: 1, night: 2 }
const hoverRadius = 26

export class Reef {
  options: AquariumOptions
  world: World
  private tank: Tank
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30)
  private bottomLife: BottomDweller[]
  private fish: AnimalModel[] = []
  private creatures: AnimalModel[] = []
  private shadows: THREE.Mesh[] = []
  private flakes: THREE.InstancedMesh
  private scenery: Scenery | null = null
  private environment: THREE.WebGLRenderTarget
  private keyLight = new THREE.DirectionalLight(0xe5f1ff, 2.1)
  private fillLight = new THREE.DirectionalLight(0x8ccce4, 0.85)
  private rimLight = new THREE.DirectionalLight(0xa5e3ec, 1.6)
  private ambient = new THREE.HemisphereLight(0xe3eff0, 0x35302a, 1.1)
  private textures: THREE.Texture[] = []
  private heading = new THREE.Vector3()
  private side = new THREE.Vector3()
  private up = new THREE.Vector3()
  private basis = new THREE.Matrix4()
  private rotation = new THREE.Quaternion()
  private normal = new THREE.Vector3()
  private point = new THREE.Vector3()
  private dummy = new THREE.Object3D()
  private width = 1
  private height = 1
  private mood = 0
  private cycle = 60
  private surfaceTime = 0
  private flow = 0
  private bank: number[] = []
  private frame = 0
  private previous = 0
  private slow = 0
  private sampled = 0
  private ratio: number
  private dirty = true
  private disposed = false
  private observer: ResizeObserver
  private marker: HTMLElement | null = null
  private status: HTMLElement | null = null
  selected: number | null = null

  constructor(private container: HTMLDivElement, options: AquariumOptions, private onError: () => void) {
    this.options = { ...options }
    if (options.mood !== 'auto') this.mood = moods[options.mood]
    const box = container.getBoundingClientRect()
    this.tank = tankFor(Math.max(box.width, 1) / Math.max(box.height, 1))
    this.world = createWorld(this.tank, options.population)
    this.bottomLife = createBottomLife(this.tank)
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
    this.ratio = Math.min(window.devicePixelRatio, 2)
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setClearColor(0x100f0f)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.96
    this.scene.fog = new THREE.Fog(0x082939, 4.8, 14)
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLost)
    container.appendChild(this.renderer.domElement)
    this.keyLight.position.set(-1.4, 4.0, 3.0)
    this.fillLight.position.set(3.0, 0.8, 4.0)
    this.rimLight.position.set(1.0, 2.5, -2.0)
    this.scene.add(this.keyLight, this.fillLight, this.rimLight, this.ambient)
    const room = new RoomEnvironment(), generator = new THREE.PMREMGenerator(this.renderer)
    this.environment = generator.fromScene(room, 0.05)
    this.scene.environment = this.environment.texture
    room.dispose(); generator.dispose()
    this.flakes = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), MAX_FOOD)
    this.flakes.count = 0; this.flakes.frustumCulled = false
    this.flakes.setColorAt(0, new THREE.Color(1, 1, 1))
    this.scene.add(this.flakes)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(container)
    document.addEventListener('visibilitychange', this.visibility)
  }

  async load() {
    const loader = new THREE.TextureLoader()
    // Track each successful load immediately so partial failures can also be disposed.
    const texture = async (name: string) => {
      const loaded = await loader.loadAsync(assets + name)
      if (this.disposed) loaded.dispose()
      else this.textures.push(loaded)
      return loaded
    }
    const [photo, cutout] = await Promise.all([texture('home-tank.webp'), texture('reef-cutout.webp')])
    if (this.disposed) return
    this.scenery = new Scenery(photo, cutout)
    this.scene.add(this.scenery.root)
    const shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { float r = length((vUv - 0.5) * 2.0); gl_FragColor = vec4(0.05, 0.05, 0.06, (1.0 - smoothstep(0.05, 1.0, r)) * 0.34); }',
      transparent: true, depthWrite: false,
    })
    const shadowGeometry = new THREE.PlaneGeometry(1, 1)
    for (let i = 0; i < 4; i++) {
      const model = createCreatureModel(i), shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
      this.creatures.push(model); this.shadows.push(shadow)
      this.scene.add(model.root, shadow)
    }
    this.resize()
    this.visibility()
  }

  setOptions(options: AquariumOptions) { this.options = options; this.dirty = true }
  setMarker(marker: HTMLElement | null, status: HTMLElement | null) { this.marker = marker; this.status = status; this.dirty = true }
  select(id: number | null) { this.selected = id; this.dirty = true }

  resize = () => {
    const { width, height } = this.container.getBoundingClientRect()
    if (!width || !height || this.disposed) return
    this.width = width; this.height = height
    const aspect = width / height, tank = tankFor(aspect)
    const turned = tank.kind !== this.tank.kind
    if (turned || tank.kind === 'tall') {
      changeTank(this.world, tank)
      if (turned) this.bottomLife = createBottomLife(tank)
    }
    this.tank = tank
    this.camera.fov = tank.camera.fov; this.camera.position.z = tank.camera.z; this.camera.aspect = aspect
    const { zoom, shift } = tank.kind === 'wide' ? frameWide(aspect) : { zoom: 1, shift: 0 }
    this.camera.zoom = zoom
    this.camera.updateProjectionMatrix()
    this.camera.projectionMatrix.elements[9] = shift
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
    this.renderer.setSize(width, height, false)
    this.scenery?.arrange(tank, aspect)
    this.scaleBubbles()
    this.dirty = true
    if (this.scenery && this.options.paused) this.draw(0)
  }

  private scaleBubbles() {
    if (this.scenery) this.scenery.shared.uScale.value = this.height * this.ratio * this.camera.zoom / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)))
  }

  private contextLost = (event: Event) => { event.preventDefault(); this.onError(); this.dispose() }

  private visibility = () => {
    cancelAnimationFrame(this.frame)
    if (document.hidden || this.disposed || !this.scenery) return
    this.previous = 0; this.sampled = 0; this.slow = 0; this.dirty = true
    this.frame = requestAnimationFrame(this.animate)
  }

  private animate = (now: number) => {
    if (this.disposed) return
    this.frame = requestAnimationFrame(this.animate)
    const gap = this.previous ? now - this.previous : 16
    // Fast displays do not need more than about 90 frames a second to look smooth.
    if (this.previous && gap < 10) return
    this.previous = now
    if (!this.options.paused) this.adapt(gap)
    this.draw(Math.min(gap / 1000, 0.05))
  }

  /** Trade sharpness for smooth motion on slower devices. */
  private adapt(gap: number) {
    if (gap > 200) return
    this.sampled++; this.slow += gap
    if (this.sampled < 70) return
    const average = this.slow / this.sampled
    this.sampled = 0; this.slow = 0
    if (average < 21 || this.ratio <= 0.9) return
    this.ratio = Math.max(0.9, this.ratio * 0.82)
    this.renderer.setPixelRatio(this.ratio)
    this.scaleBubbles()
  }

  private draw(dt: number) {
    const { paused, current, light, mood, still } = this.options
    const { world } = this
    if (this.scenery === null) return
    if (!paused && mood === 'auto') this.cycle += dt
    const wanted = mood === 'auto' ? naturalMood(this.cycle) : moods[mood]
    this.mood = still ? wanted : THREE.MathUtils.damp(this.mood, wanted, 1.7, dt)
    const settling = Math.abs(this.mood - wanted) > 0.002
    if (paused && !settling && !this.dirty) return
    this.dirty = false
    if (world.fish.length !== this.options.population) setPopulation(world, this.options.population)
    world.current = current
    setNight(world, THREE.MathUtils.clamp(this.mood - 1, 0, 1))
    const { shared } = this.scenery
    if (!paused) {
      stepWorld(world, dt)
      stepBottomLife(this.bottomLife, dt, world)
      // The current moves plants, light and bubbles; animals keep their own pace.
      this.flow += dt * (0.55 + current * 0.6)
      this.surfaceTime += dt
      shared.uDrop.value.y += dt
    }
    const night = world.night
    shared.uTime.value = this.flow; shared.uSurfaceTime.value = this.surfaceTime
    shared.uMood.value = this.mood; shared.uLight.value = light; shared.uFlow.value = current
    waterLight.uWaterTime.value = this.flow; waterLight.uDapple.value = 0.8 * (1 - night * 0.8)
    const lure = shared.uLure.value
    lure.w = THREE.MathUtils.damp(lure.w, world.lure ? 1 : 0, 5, dt)
    if (world.lure) { lure.x = world.lure.x; lure.y = world.lure.y }

    const level = light + 0.12
    this.scene.environmentIntensity = level * (1 - night * 0.88)
    this.keyLight.intensity = level * (1.5 - this.mood * 0.30)
    this.fillLight.intensity = level * (0.34 - night * 0.12)
    this.rimLight.intensity = level * (0.8 - night * 0.25)
    this.ambient.intensity = level * (0.46 - night * 0.18)
    this.ambient.color.set(0xe3eff0).lerp(this.tint.set(0x5b7fd8), night)
    this.fillLight.color.set(0x8ccce4).lerp(this.tint.set(0x4f7be0), night)
    this.keyLight.color.set(0xe5f1ff).lerp(this.tint.set(0xffcfae), THREE.MathUtils.clamp(this.mood, 0, 1)).lerp(this.tint.set(0x5f8df2), night)

    this.placeFish(dt)
    this.placeCrawlers(dt)
    this.placeFood()
    this.renderer.render(this.scene, this.camera)
    this.placeMarker()
  }
  private tint = new THREE.Color()

  private placeFish(dt: number) {
    this.world.fish.forEach((fish, i) => {
      let model = this.fish[i]
      if (!model) {
        model = createFishModel(ROSTER[i])
        this.fish[i] = model; this.bank[i] = 0
        this.scene.add(model.root)
      }
      const mesh = model.root
      mesh.visible = true
      mesh.position.set(fish.x, fish.y, fish.z)
      mesh.scale.setScalar(bodyLength(fish.size))
      this.heading.set(fish.hx, fish.hy, fish.hz).normalize()
      this.side.crossVectors(this.heading, THREE.Object3D.DEFAULT_UP).normalize()
      this.up.crossVectors(this.side, this.heading).normalize()
      // Lean gently into turns.
      const across = fish.vx * this.side.x + fish.vz * this.side.z
      this.bank[i] = THREE.MathUtils.damp(this.bank[i], THREE.MathUtils.clamp(across * 1.8, -0.28, 0.28), 3, dt)
      this.rotation.setFromAxisAngle(this.heading, -this.bank[i])
      this.side.applyQuaternion(this.rotation); this.up.applyQuaternion(this.rotation)
      mesh.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.heading, this.up, this.side))
      model.animate(fish.finTime, fish.activity)
    })
    for (let i = this.world.fish.length; i < this.fish.length; i++) this.fish[i].root.visible = false
  }

  private placeCrawlers(dt: number) {
    this.creatures.forEach((model, i) => {
      const animal = this.bottomLife[i], size = BOTTOM_SIZES[i], ground = groundAt(this.tank, animal.x, animal.z)
      this.normal.set(ground.nx, ground.ny, ground.nz)
      // Feet, shell and contact shadow follow the same slope.
      this.heading.set(Math.cos(animal.heading), 0, Math.sin(animal.heading))
      this.heading.addScaledVector(this.normal, -this.heading.dot(this.normal)).normalize()
      this.side.crossVectors(this.heading, this.normal).normalize()
      this.rotation.setFromRotationMatrix(this.basis.makeBasis(this.heading, this.normal, this.side))
      if (!model.root.userData.placed) { model.root.quaternion.copy(this.rotation); model.root.userData.placed = true }
      else model.root.quaternion.slerp(this.rotation, 1 - Math.exp(-4 * dt))
      model.root.position.set(animal.x, ground.y, animal.z).addScaledVector(this.normal, size * FOOT_HEIGHTS[i])
      model.root.scale.setScalar(size)
      const shadow = this.shadows[i]
      shadow.position.set(animal.x, ground.y, animal.z).addScaledVector(this.normal, 0.004)
      shadow.quaternion.setFromUnitVectors(this.point.set(0, 0, 1), this.normal)
      shadow.scale.set(size * (i === 3 ? 0.95 : 0.8), size * (i === 3 ? 0.95 : 0.5), 1)
      model.animate(animal.localTime, animal.activity)
    })
  }

  private placeFood() {
    let count = 0
    for (const pellet of this.world.food) {
      if (pellet.age < 0) continue
      this.dummy.position.set(pellet.x, pellet.y, pellet.z)
      const spin = pellet.landed ? 0 : pellet.age * 2.2
      this.dummy.rotation.set(pellet.landed ? -Math.PI / 2 : Math.sin(spin + pellet.tint * 7) * 0.9, spin * 0.6 + pellet.tint * 6, pellet.tint * 9)
      this.dummy.scale.setScalar((0.010 + pellet.tint * 0.006) * Math.min(1, (34 - pellet.age) / 3))
      this.dummy.updateMatrix()
      this.flakes.setMatrixAt(count, this.dummy.matrix)
      this.flakes.setColorAt(count, this.tint.set(pellet.tint < 0.4 ? 0xe8893c : pellet.tint < 0.72 ? 0xe9c46a : 0xb9583c))
      count++
    }
    this.flakes.count = count
    this.flakes.instanceMatrix.needsUpdate = true
    if (this.flakes.instanceColor) this.flakes.instanceColor.needsUpdate = true
  }

  /** Screen position and radius of one animal. */
  private locate(id: number) {
    const animal = id >= CRAWLER_ID ? this.bottomLife[id - CRAWLER_ID] : this.world.fish[id]
    if (!animal) return null
    const length = id >= CRAWLER_ID ? BOTTOM_SIZES[id - CRAWLER_ID] : bodyLength(this.world.fish[id].size)
    const lift = id >= CRAWLER_ID ? length * 0.25 : 0
    this.point.set(animal.x, animal.y + lift, animal.z).project(this.camera)
    const scale = this.height * this.camera.zoom / (2 * viewHalfHeight(this.tank, animal.z))
    return { x: (this.point.x + 1) / 2 * this.width, y: (1 - this.point.y) / 2 * this.height, radius: length * 0.5 * scale, z: animal.z }
  }

  /** Where an animal is on screen, from 0 to 1 across and down. */
  where(id: number) {
    const at = this.locate(id)
    return at ? { x: at.x / this.width, y: at.y / this.height } : null
  }

  private placeMarker() {
    if (!this.marker || this.selected === null) return
    const at = this.locate(this.selected)
    if (!at) return
    const size = Math.max(52, at.radius * 2.5)
    this.marker.style.transform = `translate3d(${(at.x - size / 2).toFixed(1)}px, ${(at.y - size / 2).toFixed(1)}px, 0)`
    this.marker.style.width = this.marker.style.height = `${size.toFixed(0)}px`
    if (!this.status) return
    const text = this.selected >= CRAWLER_ID ? this.crawlerStatus(this.selected - CRAWLER_ID) : describe(this.world.fish[this.selected])
    if (this.status.textContent !== text) this.status.textContent = text
  }
  private crawlerStatus(kind: number) {
    const animal = this.bottomLife[kind]
    return kind === 3 ? 'Resting' : animal.feeding ? 'Clearing up food' : animal.activity > 0.15 ? 'Crawling' : 'Resting'
  }

  /** The animal under a pointer, with a forgiving radius for fingers. */
  pick(x: number, y: number, touch: boolean): number | null {
    let best: number | null = null, score = 1
    const ids = [...this.world.fish.map((_, i) => i), ...this.bottomLife.map((_, i) => CRAWLER_ID + i)]
    for (const id of ids) {
      const at = this.locate(id)!
      const reach = Math.max(touch ? hoverRadius : 12, at.radius * 0.95)
      const distance = Math.hypot(at.x - x, at.y - y) / reach
      if (distance < 1 && distance - at.z * 0.12 < score) { best = id; score = distance - at.z * 0.12 }
    }
    return best
  }

  private worldAt(x: number, y: number, z: number) {
    this.point.set(x / this.width * 2 - 1, 1 - y / this.height * 2, 0.5).unproject(this.camera).sub(this.camera.position)
    const reach = (z - this.camera.position.z) / this.point.z
    return { x: this.camera.position.x + this.point.x * reach, y: this.camera.position.y + this.point.y * reach, z }
  }

  /** Food always enters at the surface, above the place that was tapped. */
  feed(x = this.width * (0.3 + Math.random() * 0.4), y = 0) {
    const at = this.worldAt(x, y, 0.05)
    const edge = this.tank.halfWidth(0.05)
    const place = THREE.MathUtils.clamp(at.x, -edge + 0.15, edge - 0.15)
    const added = dropFood(this.world, place)
    if (added && this.scenery) this.scenery.shared.uDrop.value.set(this.tank.kind === 'wide' ? place / (2 * viewHalfHeight(this.tank, 0.05) * 1.7768) + 0.5 : place, 0, 0.05)
    this.dirty = true
    return added
  }

  lure(x: number | null, y = 0) { this.world.lure = x === null ? null : this.worldAt(x, y, this.tank.front) }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    document.removeEventListener('visibilitychange', this.visibility)
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLost)
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>()
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.LineSegments) {
        geometries.add(object.geometry)
        for (const material of [object.material].flat()) materials.add(material)
      }
    })
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    this.flakes.dispose()
    this.environment.dispose()
    this.textures.forEach(texture => texture.dispose())
    this.scene.clear()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
