import { groundAt, type Tank, type Vec3 } from './tank.ts'
import type { World } from './simulation.ts'

export const BOTTOM_SIZES = [0.317, 0.199, 0.236, 0.332] as const
export const FOOT_HEIGHTS = [0.20, 0.18, 0.31, 0.013] as const
const PACE = [0.105, 0.021, 0.060]
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export interface BottomDweller extends Vec3 {
  vx: number; vz: number; tx: number; tz: number; speed: number; activity: number; heading: number
  decisionIn: number; kind: number; rng: number; localTime: number; feeding: boolean; eaten: number
}
function next(animal: { rng: number }) {
  animal.rng = (Math.imul(animal.rng, 1664525) + 1013904223) >>> 0
  return animal.rng / 4294967296
}
// Home ranges as fractions of the tank's half width, so both tanks share them.
const HOME = {
  wide: { x: [-0.56, 0.28, 0.73, -0.07], z: [-0.13, 0.08, 0.01, -0.18], left: [-0.73, -0.16, 0.42], right: [-0.25, 0.45, 0.87], near: 0.22, far: -1.3 },
  tall: { x: [-0.35, 0.45, 0.62, 0.12], z: [0.02, 0.12, -0.62, -0.20], left: [-0.7, -0.1, 0.05], right: [0.1, 0.75, 0.75], near: 0.24, far: -0.95 },
}
export function createBottomLife(tank: Tank, random = Math.random): BottomDweller[] {
  const home = HOME[tank.kind]
  return [0, 1, 2, 3].map(kind => {
    const z = home.z[kind], x = home.x[kind] * tank.halfWidth(z)
    return {
      x, y: groundAt(tank, x, z).y, z, vx: 0, vz: 0, tx: x, tz: z, speed: 0, activity: 0, heading: 0.35, eaten: 0,
      decisionIn: 3 + random() * 9, kind, rng: Math.floor(random() * 0xffffffff), localTime: random() * 38, feeding: false,
    }
  })
}

/** A few seconds of one small arm-tip curl, separated by long still intervals. */
export function starArmMotion(time: number) {
  const cycle = Math.floor(time / 38), phase = time - cycle * 38
  const start = 9 + (cycle * 7 % 13), duration = 4.5
  const amount = phase > start && phase < start + duration ? Math.sin((phase - start) / duration * Math.PI) ** 2 : 0
  return { arm: (cycle * 3 + 1) % 5, amount }
}

export function stepBottomLife(animals: BottomDweller[], elapsed: number, world: Pick<World, 'tank' | 'food'>) {
  let remaining = clamp(elapsed, 0, 0.05)
  if (!Number.isFinite(remaining)) return
  const { tank } = world, home = HOME[tank.kind]
  while (remaining > 1e-7) {
    const dt = Math.min(remaining, 1 / 120); remaining -= dt
    for (const animal of animals) {
      animal.localTime += dt
      // A settled starfish does not drift, turn, or paddle all five arms.
      if (animal.kind === 3) continue
      animal.decisionIn -= dt
      // The shrimp and the hermit crab clear up whatever reaches the sand.
      const scrap = animal.kind === 1 ? undefined : world.food.filter(pellet => pellet.landed)
        .sort((a, b) => Math.hypot(a.x - animal.x, a.z - animal.z) - Math.hypot(b.x - animal.x, b.z - animal.z))[0]
      animal.feeding = Boolean(scrap && Math.hypot(scrap.x - animal.x, scrap.z - animal.z) < 1.3)
      if (scrap && animal.feeding) {
        animal.tx = scrap.x; animal.tz = scrap.z; animal.speed = PACE[animal.kind] * 1.6; animal.decisionIn = 2
        if (Math.hypot(scrap.x - animal.x, scrap.z - animal.z) < 0.11) { world.food.splice(world.food.indexOf(scrap), 1); animal.eaten++ }
      } else if (animal.decisionIn <= 0) {
        const moving = next(animal) > [0.25, 0.15, 0.22][animal.kind]
        animal.speed = moving ? PACE[animal.kind] * (0.65 + next(animal) * 0.6) : 0
        animal.decisionIn = (animal.kind === 0 ? 12 : 25) + next(animal) * 24
        const middle = (home.near + home.far) / 2
        animal.tz = animal.z > middle ? home.far + next(animal) * (middle - home.far) * 0.8 : home.near - next(animal) * (home.near - middle) * 0.6
        animal.tx = (home.left[animal.kind] + next(animal) * (home.right[animal.kind] - home.left[animal.kind])) * tank.halfWidth(animal.tz)
      }
      const dx = animal.tx - animal.x, dz = animal.tz - animal.z
      const distance = Math.hypot(dx, dz), surface = groundAt(tank, animal.x, animal.z)
      // Slow down on steep surfaces, and arrive gradually instead of snapping to a stop.
      const speed = animal.speed * Math.min(1, distance / 0.09) * Math.max(0.35, surface.ny)
      const ease = 1 - Math.exp(-2.2 * dt)
      animal.vx += ((distance > 0.001 ? dx / distance * speed : 0) - animal.vx) * ease
      animal.vz += ((distance > 0.001 ? dz / distance * speed : 0) - animal.vz) * ease
      const edge = tank.halfWidth(animal.z) - 0.12
      animal.x = clamp(animal.x + animal.vx * dt, -edge, edge)
      animal.z = clamp(animal.z + animal.vz * dt, tank.back + 0.2, 0.3)
      animal.y = groundAt(tank, animal.x, animal.z).y
      const movingSpeed = Math.hypot(animal.vx, animal.vz)
      if (movingSpeed > 0.0001) {
        const direction = Math.atan2(animal.vz, animal.vx)
        const turn = Math.atan2(Math.sin(direction - animal.heading), Math.cos(direction - animal.heading))
        animal.heading += turn * (1 - Math.exp(-1.5 * dt))
      }
      animal.activity += (Math.min(1, movingSpeed / PACE[animal.kind]) - animal.activity) * ease
    }
  }
}
