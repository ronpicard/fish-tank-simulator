// Two aquariums share one simulation: the photographed glass tank on wide
// screens, and a tall column that fills an upright phone. Everything here is in
// world units: x to the right, y up, z towards the viewer.

export interface Rock {
  center: readonly [number, number, number]
  radius: readonly [number, number, number]
}
/** A piece of the cut-out reef photograph standing upright in the tall tank. */
export interface Island {
  piece: 'left' | 'right'
  mirror: boolean
  /** World width of the picture, and where its centre stands. */
  width: number
  x: number
  z: number
  haze: number
}
export interface Vec3 { x: number; y: number; z: number }
export interface Tank {
  kind: 'wide' | 'tall'
  floor: number
  surface: number
  front: number
  back: number
  /** Swimming limits, as a fraction of the water column above the floor. */
  low: number
  high: number
  /** Half the swimmable width at depth z. */
  halfWidth: (z: number) => number
  rocks: readonly Rock[]
  /** Sheltered spots behind the rocks and plants. */
  hides: readonly Vec3[]
  islands: readonly Island[]
  camera: { fov: number; z: number }
}

export const PHOTO = { width: 1672, height: 941 }
export const PHOTO_ASPECT = PHOTO.width / PHOTO.height
/** The cut-out reef is one crop of the photograph, in photograph pixels. */
export const CUTOUT = { x: 216, y: 400, width: 1240, height: 316 }
/** Each island inside that crop. */
export const PIECES = {
  left: { x: 2, width: 606 },
  right: { x: 704, width: 534 },
} as const

const WIDE_CAMERA = { fov: 30, z: 5.5 }
/** The cut-out sits at this depth in the wide tank, exactly over the photograph. */
export const WIDE_REEF_Z = -0.55

const WIDE: Tank = {
  kind: 'wide', floor: -0.77, surface: 0.93, front: 0.55, back: -1.9, low: 0.08, high: 0.89,
  halfWidth: () => 1.86,
  // Collision envelopes for the two photographed islands. They leave swimming
  // lanes both behind and in front.
  rocks: [
    { center: [-1.18, -0.56, -0.62], radius: [0.47, 0.28, 0.40] },
    { center: [-0.76, -0.62, -0.37], radius: [0.38, 0.22, 0.34] },
    { center: [-1.10, -0.25, -0.64], radius: [0.37, 0.29, 0.31] },
    { center: [-0.47, -0.66, -0.49], radius: [0.30, 0.16, 0.28] },
    { center: [-1.50, -0.66, -0.18], radius: [0.26, 0.16, 0.23] },
    { center: [0.88, -0.56, -0.72], radius: [0.44, 0.27, 0.38] },
    { center: [1.24, -0.57, -0.30], radius: [0.37, 0.24, 0.33] },
    { center: [1.05, -0.28, -0.64], radius: [0.34, 0.27, 0.30] },
    { center: [0.51, -0.66, -0.78], radius: [0.27, 0.16, 0.29] },
    { center: [1.55, -0.67, -0.54], radius: [0.24, 0.15, 0.25] },
  ],
  hides: [{ x: -1.15, y: 0, z: -1.42 }, { x: -0.55, y: 0, z: -1.30 }, { x: 0.72, y: 0, z: -1.50 }, { x: 1.20, y: 0, z: -1.42 }],
  islands: [], camera: WIDE_CAMERA,
}

/** Half the visible height at depth z, before any zoom. */
export function viewHalfHeight(tank: Tank, z: number) {
  return Math.tan(tank.camera.fov * Math.PI / 360) * (tank.camera.z - z)
}

const TALL_CAMERA = { fov: 36, z: 5.7 }

/** Fills an upright screen from edge to edge; wider screens spread the reef out. */
export function tallTank(aspect: number): Tank {
  const shape = Math.min(1.1, Math.max(0.36, aspect))
  const half = (z: number) => Math.tan(TALL_CAMERA.fov * Math.PI / 360) * (TALL_CAMERA.z - z) * shape
  const floor = -1.40
  const grow = Math.min(1.5, Math.max(0.94, shape / 0.5))
  const place = (piece: Island['piece'], mirror: boolean, width: number, side: -1 | 1, overhang: number, z: number, haze: number): Island => {
    const size = width * grow
    return { piece, mirror, width: size, z, haze, x: side * (half(z) + overhang - size / 2) }
  }
  const islands = [
    place('left', true, 2.05, -1, 0.34, -1.72, 0.46),
    place('right', false, 1.42, 1, 0.20, -1.02, 0.16),
    place('left', false, 1.12, -1, 0.17, -0.34, 0),
  ]
  const [, right, left] = islands
  return {
    kind: 'tall', floor, surface: 1.43, front: 0.55, back: -1.62, low: 0.05, high: 0.90,
    halfWidth: z => half(z) * 0.98,
    rocks: [
      { center: [left.x - left.width * 0.18, floor + 0.17, left.z], radius: [left.width * 0.27, 0.33 * grow, 0.17] },
      { center: [left.x + left.width * 0.22, floor + 0.08, left.z], radius: [left.width * 0.25, 0.24 * grow, 0.16] },
      { center: [right.x + right.width * 0.12, floor + 0.22, right.z], radius: [right.width * 0.27, 0.42 * grow, 0.17] },
      { center: [right.x - right.width * 0.28, floor + 0.08, right.z], radius: [right.width * 0.20, 0.24 * grow, 0.15] },
    ],
    hides: [
      { x: left.x - left.width * 0.05, y: 0, z: left.z - 0.42 },
      { x: right.x + right.width * 0.05, y: 0, z: right.z - 0.44 },
      { x: right.x - right.width * 0.35, y: 0, z: right.z - 0.42 },
    ],
    islands, camera: TALL_CAMERA,
  }
}

/** Upright windows get the tall tank; everything else keeps the photograph. */
export function tankFor(aspect: number): Tank {
  return aspect < 1.05 ? tallTank(aspect) : WIDE
}
export const wideTank = () => WIDE

/** How the photograph is framed: fill the window as far as the glass tank allows. */
export function frameWide(aspect: number) {
  let height = Math.min(1, PHOTO_ASPECT / aspect)
  // Cropping past these limits would cut into the glass, so show some room instead.
  if (aspect < PHOTO_ASPECT) height = Math.max(1, 0.88 * PHOTO_ASPECT / aspect)
  else height = Math.max(0.86, height)
  const center = height < 1 ? Math.max(height / 2, 0.43) : 0.5
  return { zoom: 1 / height, shift: (1 - 2 * center) / height }
}

export const levelAt = (tank: Tank, y: number) => (y - tank.floor) / (tank.surface - tank.floor)
export const heightAt = (tank: Tank, level: number) => tank.floor + level * (tank.surface - tank.floor)

/** World length of an animal. */
export const bodyLength = (size: number) => size * 1.886
/** Body clearance in world units, including room for a sideways turn. */
export const bodyClearance = (size: number) => bodyLength(size) * 0.64

export function rockDistance(point: Vec3, rock: Rock, clearance = 0) {
  return Math.hypot(
    (point.x - rock.center[0]) / (rock.radius[0] + clearance),
    (point.y - rock.center[1]) / (rock.radius[1] + clearance),
    (point.z - rock.center[2]) / (rock.radius[2] + clearance),
  )
}

/** A smooth approximation of the sand and the rock surfaces, for crawling animals. */
function groundHeight(tank: Tank, x: number, z: number) {
  let height = tank.floor
  for (const rock of tank.rocks) {
    const q = ((x - rock.center[0]) / (rock.radius[0] * 1.2)) ** 2 + ((z - rock.center[2]) / (rock.radius[2] * 1.25)) ** 2
    if (q >= 1.8) continue
    const t = 1 - q / 1.8
    const rise = (rock.center[1] + rock.radius[1] - tank.floor) * t * t * (3 - 2 * t)
    height = Math.max(height, tank.floor + rise)
  }
  return height
}
export function groundAt(tank: Tank, x: number, z: number) {
  const e = 0.004
  const y = groundHeight(tank, x, z)
  const dx = (groundHeight(tank, x + e, z) - groundHeight(tank, x - e, z)) / (e * 2)
  const dz = (groundHeight(tank, x, z + e) - groundHeight(tank, x, z - e)) / (e * 2)
  const length = Math.hypot(dx, 1, dz)
  return { y, nx: -dx / length, ny: 1 / length, nz: -dz / length }
}
