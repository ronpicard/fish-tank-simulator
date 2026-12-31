import { SPECIES, ROSTER, type Species } from './species.ts'
import { bodyClearance, bodyLength, heightAt, levelAt, rockDistance, type Tank, type Vec3 } from './tank.ts'

export type Mode = 'hover' | 'explore' | 'dart' | 'inspect' | 'school' | 'hide' | 'rest' | 'feed' | 'curious' | 'gulp'

export interface Swimmer extends Vec3 {
  id: number; species: number; size: number
  vx: number; vy: number; vz: number
  /** Where the nose points. Kept apart from velocity so a hovering fish holds still. */
  hx: number; hy: number; hz: number
  mode: Mode
  tx: number; ty: number; tz: number
  speed: number; decisionIn: number
  /** 0 full, 1 hungry. */
  appetite: number
  /** Seconds before it notices food or a finger; every fish reacts in its own time. */
  notice: number
  curiosity: number
  pellet: number
  eaten: number
  phase: number; activity: number; finTime: number; rng: number
}

export interface Pellet extends Vec3 { id: number; vx: number; vy: number; vz: number; age: number; landed: boolean; tint: number }
export interface World {
  tank: Tank
  fish: Swimmer[]
  food: Pellet[]
  /** A finger on the glass. */
  lure: Vec3 | null
  /** 0 by day, 1 at night. */
  night: number
  current: number
  time: number
  nextPellet: number
  rng: number
}

export const MAX_FOOD = 48
const FOOD_LIFE = 34
const STEP = 1 / 120
const MAX_SPEED = 0.62

export function seededRandom(seed = 47) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}
function next(owner: { rng: number }) {
  owner.rng = (Math.imul(owner.rng, 1664525) + 1013904223) >>> 0
  return owner.rng / 4294967296
}
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/** The heights a species keeps to. Feeding may stretch the band, never leave it. */
export function habitat(tank: Tank, species: Species, stretch = 1) {
  const clearance = bodyClearance(species.size)
  const low = Math.max(heightAt(tank, tank.low), tank.floor + clearance)
  const high = Math.min(heightAt(tank, tank.high), tank.surface - clearance * 0.75)
  return {
    low: clamp(heightAt(tank, species.level - species.range * stretch), low, high),
    high: clamp(heightAt(tank, species.level + species.range * stretch), low, high),
  }
}

function limits(tank: Tank, size: number, z: number) {
  const clearance = bodyClearance(size)
  // The tall view runs past the screen edge, so a tail may slip out of sight.
  return tank.kind === 'tall' ? tank.halfWidth(z) - clearance * 0.62 : tank.halfWidth(z)
}

export function createWorld(tank: Tank, count: number, random = Math.random): World {
  const world: World = { tank, fish: [], food: [], lure: null, night: 0, current: 0.5, time: 0, nextPellet: 1, rng: Math.floor(random() * 0xffffffff) }
  setPopulation(world, count, random)
  return world
}

/** Add or remove fish in roster order: every species once, then the shoals fill up. */
export function setPopulation(world: World, count: number, random = Math.random) {
  const wanted = clamp(Math.floor(count), 0, ROSTER.length)
  if (world.fish.length > wanted) world.fish.length = wanted
  while (world.fish.length < wanted) addFish(world, world.fish.length, random)
}

function addFish(world: World, id: number, random: () => number) {
  const { tank } = world, index = ROSTER[id], species = SPECIES[index], band = habitat(tank, species)
  const direction = random() > 0.5 ? 1 : -1
  const size = species.size * (id < SPECIES.length ? 1 : 0.86 + random() * 0.18)
  const z = tank.back + 0.3 + random() * (tank.front - tank.back - 0.6)
  const fish: Swimmer = {
    id, species: index, size, x: (random() - 0.5) * 1.6 * limits(tank, size, z), y: band.low + random() * (band.high - band.low), z,
    vx: direction * species.speed * 0.5, vy: 0, vz: 0, hx: direction * 0.96, hy: 0, hz: 0.28,
    mode: 'explore', tx: 0, ty: 0, tz: 0, speed: species.speed, decisionIn: 0,
    appetite: 0.55 + random() * 0.45, notice: 0, curiosity: 1, pellet: 0, eaten: 0,
    phase: random() * Math.PI * 2, activity: 0.5, finTime: random() * 20, rng: Math.floor(random() * 0xffffffff),
  }
  world.fish.push(fish)
  choose(world, fish)
  fish.decisionIn = 2 + random() * 8
  settle(tank, fish)
  // A start between overlapping stones can be wedged; move it to an open lane.
  if (blocked(tank, fish, 1.005)) { fish.z = z > (tank.front + tank.back) / 2 ? tank.front : tank.back; settle(tank, fish) }
}

/** Dusk and dawn change plans within a few seconds, each fish in its own time. */
export function setNight(world: World, night: number) {
  if ((night > 0.6) !== (world.night > 0.6)) for (const fish of world.fish) fish.decisionIn = Math.min(fish.decisionIn, next(fish) * 7)
  world.night = night
}

/** Day, golden hour, night and dawn in a little under five minutes. */
export function naturalMood(seconds: number) {
  const t = ((seconds % 280) + 280) % 280
  const ease = (n: number) => n * n * (3 - 2 * n)
  if (t < 100) return 0
  if (t < 140) return ease((t - 100) / 40) * 2
  if (t < 240) return 2
  return 2 - ease((t - 240) / 40) * 2
}

const blocked = (tank: Tank, fish: Swimmer, margin: number, point: Vec3 = fish) =>
  tank.rocks.some(rock => rockDistance(point, rock, bodyClearance(fish.size)) < margin)

/** Carry every animal over when a phone is turned or a window changes shape. */
export function changeTank(world: World, tank: Tank) {
  const from = world.tank
  world.tank = tank
  for (const fish of world.fish) {
    const depth = (fish.z - from.back) / (from.front - from.back)
    const across = fish.x / from.halfWidth(fish.z), level = levelAt(from, fish.y)
    fish.z = tank.back + depth * (tank.front - tank.back)
    fish.x = across * tank.halfWidth(fish.z)
    fish.y = heightAt(tank, level)
    settle(tank, fish)
    if (blocked(tank, fish, 1.005)) { fish.z = tank.front; settle(tank, fish) }
    choose(world, fish)
  }
  if (from.kind !== tank.kind) world.food = []
  world.lure = null
}

/** Sprinkle a pinch of flakes at the surface around x. Returns how many fell in. */
export function dropFood(world: World, x: number, z = 0.05, count = 7) {
  const { tank } = world
  let added = 0
  for (let i = 0; i < count && world.food.length < MAX_FOOD; i++) {
    const depth = clamp(z + (next(world) - 0.5) * 0.7, tank.back + 0.2, tank.front - 0.12)
    const edge = tank.halfWidth(depth) - 0.08
    world.food.push({
      id: world.nextPellet++, x: clamp(x + (next(world) - 0.5) * 0.42, -edge, edge), y: tank.surface - 0.02 - next(world) * 0.03, z: depth,
      vx: (next(world) - 0.5) * 0.05, vy: 0, vz: 0, age: -next(world) * 1.6, landed: false, tint: next(world),
    })
    added++
  }
  return added
}

const groupOf = (world: World, fish: Swimmer) => SPECIES[fish.species].group ? world.fish.filter(other => other.species === fish.species) : [fish]
const asleep = (world: World, species: Species) => world.night > 0.6 && !species.nocturnal

function aim(world: World, fish: Swimmer, x: number, y: number, z: number, stretch = 1) {
  const { tank } = world, band = habitat(tank, SPECIES[fish.species], stretch)
  fish.tz = clamp(z, tank.back, tank.front - bodyClearance(fish.size) * 0.6)
  const edge = Math.max(0.05, limits(tank, fish.size, fish.tz) - 0.06)
  fish.tx = clamp(x, -edge, edge)
  fish.ty = clamp(y, band.low, band.high)
}

/** What a fish does next when nothing more interesting is going on. */
function choose(world: World, fish: Swimmer) {
  const { tank } = world, species = SPECIES[fish.species], band = habitat(tank, species)
  const draw = next(fish)
  const anywhere = () => band.low + next(fish) * (band.high - band.low)
  if (asleep(world, species)) {
    fish.mode = 'rest'
    fish.speed = species.speed * 0.5
    fish.decisionIn = 14 + next(fish) * 20
    // Sleepers sink towards the bottom of their own band, close to shelter.
    const spot = tank.hides[Math.floor(next(fish) * tank.hides.length)]
    const nearSpot = next(fish) < 0.45
    aim(world, fish, nearSpot ? spot.x + (next(fish) - 0.5) * 0.3 : fish.x + (next(fish) - 0.5) * 0.3, band.low + next(fish) * 0.12 * (band.high - band.low), nearSpot ? spot.z : fish.z)
    return
  }
  if (species.name === 'Betta' && draw < 0.12) {
    fish.mode = 'gulp'; fish.speed = species.speed * 1.5; fish.decisionIn = 9
    aim(world, fish, fish.x + (next(fish) - 0.5) * 0.4, tank.surface, fish.z, 4)
    return
  }
  const group = groupOf(world, fish)
  if (group.length > 1) {
    // Only the first of a group picks a destination; the others keep formation.
    fish.mode = 'school'
    fish.speed = species.speed * (0.7 + next(fish) * 0.7)
    fish.decisionIn = 7 + next(fish) * 9
    const side = fish.x > 0 ? -1 : 1
    const z = tank.back + (0.25 + next(fish) * 0.6) * (tank.front - tank.back)
    aim(world, fish, side * (0.25 + next(fish) * 0.6) * tank.halfWidth(z), anywhere(), z)
    return
  }
  const shy = 1 - species.boldness
  if (draw > 1 - shy * 0.22) {
    fish.mode = 'hide'; fish.speed = species.speed * 1.4; fish.decisionIn = 7 + next(fish) * 10
    const spot = nearestHide(tank, fish)
    aim(world, fish, spot.x + (next(fish) - 0.5) * 0.2, band.low + next(fish) * 0.4 * (band.high - band.low), spot.z)
    return
  }
  if (draw < 0.25) {
    fish.mode = 'hover'; fish.speed = species.speed * 0.25; fish.decisionIn = 2 + next(fish) * 5
    aim(world, fish, fish.x + (next(fish) - 0.5) * 0.12, fish.y + (next(fish) - 0.5) * 0.06, fish.z)
  } else if (draw < 0.68) {
    fish.mode = 'explore'; fish.speed = species.speed * (0.65 + next(fish) * 0.8); fish.decisionIn = 7 + next(fish) * 11
    const deep = fish.z < (tank.front + tank.back) / 2
    const z = deep ? tank.front - 0.3 - next(fish) * 0.5 : tank.back + 0.05 + next(fish) * 0.55
    // Cross most of the tank while changing depth, so fish are seen side-on.
    const side = Math.abs(fish.x) > tank.halfWidth(z) * 0.35 ? -Math.sign(fish.x) : Math.sign(fish.hx) || 1
    aim(world, fish, side * (0.2 + next(fish) * 0.7) * tank.halfWidth(z), anywhere(), z)
  } else if (draw < 0.80) {
    fish.mode = 'dart'; fish.speed = species.speed * 3; fish.decisionIn = 0.6 + next(fish) * 0.8
    aim(world, fish, fish.x + (Math.sign(fish.hx) || 1) * (0.2 + next(fish) * 0.4), anywhere(), fish.z + (next(fish) - 0.5) * 0.4)
  } else {
    fish.mode = 'inspect'; fish.speed = species.speed * 0.5; fish.decisionIn = 3 + next(fish) * 6
    aim(world, fish, fish.x + (next(fish) - 0.5) * 0.5, band.low + next(fish) * (band.high - band.low) * 0.6, fish.z + (next(fish) - 0.5) * 0.5)
  }
  // Never deliberately steer into a solid rock; pick a clear front or back lane.
  if (blocked(tank, fish, 1.12, { x: fish.tx, y: fish.ty, z: fish.tz })) fish.tz = fish.z > fish.tz ? tank.back : tank.front - bodyClearance(fish.size) * 0.6
}

function nearestHide(tank: Tank, fish: Swimmer) {
  return tank.hides.reduce((best, spot) => Math.hypot(spot.x - fish.x, spot.z - fish.z) < Math.hypot(best.x - fish.x, best.z - fish.z) ? spot : best)
}

/** Food first, then a finger on the glass; otherwise carry on. */
function react(world: World, fish: Swimmer, dt: number) {
  const { tank } = world, species = SPECIES[fish.species]
  fish.appetite = Math.min(1, fish.appetite + dt / 150)
  if (world.lure) fish.curiosity = Math.max(0, fish.curiosity - dt / 16)
  else fish.curiosity = Math.min(1, fish.curiosity + dt / 12)

  const band = habitat(tank, species, 2.4)
  let best: Pellet | null = null, bestScore = 2.6
  if (fish.appetite > 0.22 && !asleep(world, species)) {
    for (const pellet of world.food) {
      if (pellet.age < 0 || pellet.y < band.low - 0.14 || pellet.y > band.high + 0.16) continue
      const rivals = world.fish.reduce((n, other) => n + (other !== fish && other.pellet === pellet.id ? 1 : 0), 0)
      const score = Math.hypot(pellet.x - fish.x, pellet.y - fish.y, pellet.z - fish.z) + rivals * 0.35 - (pellet.id === fish.pellet ? 0.15 : 0)
      if (score < bestScore) { best = pellet; bestScore = score }
    }
  }
  if (best) {
    if (fish.pellet === 0) {
      fish.pellet = -1
      fish.notice = 0.2 + next(fish) * 1.2 + (1 - species.boldness) * 0.9
    }
    fish.notice -= dt
    if (fish.notice > 0) return
    fish.pellet = best.id; fish.mode = 'feed'
    fish.speed = clamp(species.speed * 3.4, 0.16, 0.42) * (0.7 + fish.appetite * 0.4)
    // Aim the mouth, not the middle of the body, at the flake.
    const reach = bodyLength(fish.size) * 0.3
    aim(world, fish, best.x - fish.hx * reach, best.y, best.z - fish.hz * reach, 2.4)
    const mouth = Math.hypot(best.x - fish.x - fish.hx * reach, best.y - fish.y, best.z - fish.z - fish.hz * reach)
    if (mouth < 0.055 + bodyLength(fish.size) * 0.22) {
      world.food.splice(world.food.indexOf(best), 1)
      fish.eaten++; fish.appetite = Math.max(0, fish.appetite - 0.17); fish.pellet = 0; fish.notice = 0
      fish.decisionIn = 0.4 + next(fish)
    }
    return
  }
  if (fish.mode === 'feed' || fish.pellet) { fish.pellet = 0; if (fish.mode === 'feed') { fish.mode = 'inspect'; fish.decisionIn = Math.min(fish.decisionIn, 1.2) } }

  if (world.lure && !asleep(world, species)) {
    const lure = world.lure, distance = Math.hypot(lure.x - fish.x, lure.y - fish.y, lure.z - fish.z)
    if (species.boldness < 0.3 && distance < 0.75 && fish.mode !== 'hide') {
      const spot = nearestHide(tank, fish)
      fish.mode = 'hide'; fish.speed = Math.max(0.3, species.speed * 4); fish.decisionIn = 5 + next(fish) * 5
      aim(world, fish, spot.x, fish.y - 0.1, spot.z)
    } else if (species.boldness >= 0.3 && fish.curiosity > 0.15 && distance < 0.7 + species.boldness * 1.3) {
      fish.mode = 'curious'; fish.speed = species.speed * 1.7 + 0.05; fish.decisionIn = 0.8
      // Each fish takes its own place around the finger instead of piling up on it.
      const ring = 0.16 + bodyLength(fish.size) * 0.5
      aim(world, fish, lure.x + Math.cos(fish.phase) * ring, lure.y + Math.sin(fish.phase) * ring * 0.7, tank.front - 0.34 - (fish.id % 4) * 0.12, 1.8)
    }
  } else if (fish.mode === 'curious') fish.decisionIn = Math.min(fish.decisionIn, 0.5)
}

/** Enforce rocks and glass after integration, also making first positions safe. */
function settle(tank: Tank, fish: Swimmer) {
  const clearance = bodyClearance(fish.size)
  for (let pass = 0; pass < 6; pass++) {
    let moved = false
    for (const rock of tank.rocks) {
      const rx = rock.radius[0] + clearance, ry = rock.radius[1] + clearance, rz = rock.radius[2] + clearance
      let dx = (fish.x - rock.center[0]) / rx, dy = (fish.y - rock.center[1]) / ry, dz = (fish.z - rock.center[2]) / rz
      let distance = Math.hypot(dx, dy, dz)
      if (distance >= 1.005) continue
      if (distance < 0.00001) { dz = 1; distance = 1 }
      dx /= distance; dy /= distance; dz /= distance
      fish.x = rock.center[0] + dx * rx * 1.006
      fish.y = rock.center[1] + dy * ry * 1.006
      fish.z = rock.center[2] + dz * rz * 1.006
      // Remove only inward motion; the rest continues around the rock.
      const nx = dx / rx, ny = dy / ry, nz = dz / rz
      const inward = (fish.vx * nx + fish.vy * ny + fish.vz * nz) / (nx * nx + ny * ny + nz * nz)
      if (inward < 0) { fish.vx -= inward * nx; fish.vy -= inward * ny; fish.vz -= inward * nz }
      moved = true
    }
    const back = Math.max(tank.back, tank.kind === 'wide' ? tank.back + clearance : tank.back)
    const front = tank.front - clearance * (tank.kind === 'wide' ? 1 : 0.6)
    const z = clamp(fish.z, back, front)
    const edge = Math.max(0.04, limits(tank, fish.size, z))
    const x = clamp(fish.x, -edge, edge)
    const y = clamp(fish.y, tank.floor + clearance * 0.8, tank.surface - clearance * 0.7)
    if (x !== fish.x && Math.sign(fish.vx) === Math.sign(fish.x)) fish.vx *= -0.3
    if (y !== fish.y && (y - fish.y) * fish.vy < 0) fish.vy *= -0.3
    if (z !== fish.z && (z - fish.z) * fish.vz < 0) fish.vz *= -0.3
    fish.x = x; fish.y = y; fish.z = z
    if (!moved) break
  }
}

function stepFood(world: World, dt: number) {
  const { tank } = world
  for (const pellet of world.food) {
    pellet.age += dt
    if (pellet.age < 0 || pellet.landed) continue
    // Flakes float for a moment, then flutter down with the current.
    const sink = pellet.age < 1.2 ? 0.02 : 0.105 + pellet.tint * 0.04
    pellet.vy += (-sink - pellet.vy) * Math.min(1, dt * 2)
    pellet.x += (pellet.vx + Math.sin(pellet.age * 2.1 + pellet.tint * 9) * 0.035 + (world.current - 0.5) * 0.02) * dt
    pellet.y += pellet.vy * dt
    const edge = tank.halfWidth(pellet.z) - 0.05
    pellet.x = clamp(pellet.x, -edge, edge)
    if (pellet.y <= tank.floor + 0.015) { pellet.y = tank.floor + 0.015; pellet.landed = true }
  }
  if (world.food.some(pellet => pellet.age > FOOD_LIFE)) world.food = world.food.filter(pellet => pellet.age <= FOOD_LIFE)
}

/** Small fixed steps keep decisions and acceleration consistent across frame rates. */
export function stepWorld(world: World, elapsed: number) {
  let remaining = clamp(elapsed, 0, 0.05)
  if (!Number.isFinite(remaining)) return
  while (remaining > 1e-7) {
    const dt = Math.min(remaining, STEP)
    remaining -= dt
    world.time += dt
    stepFood(world, dt)
    for (const fish of world.fish) stepFish(world, fish, dt)
  }
}

function stepFish(world: World, fish: Swimmer, dt: number) {
  const { tank } = world, species = SPECIES[fish.species]
  fish.decisionIn -= dt
  react(world, fish, dt)
  if (fish.decisionIn <= 0 && fish.mode !== 'feed') choose(world, fish)
  let leader: Swimmer | null = null
  if (fish.mode === 'school') {
    leader = world.fish.find(other => other.species === fish.species)!
    if (leader === fish) leader = null
    else if (leader.mode === 'school') {
      // A loose, slowly rotating formation around the leader.
      const slot = fish.phase + world.time * 0.09, spread = bodyLength(fish.size) * (0.9 + (fish.id % 3) * 0.42)
      aim(world, fish, leader.x + leader.vx * 1.4 + Math.cos(slot) * spread, leader.y + Math.sin(slot * 1.3) * spread * 0.6, leader.z + leader.vz + Math.sin(slot) * spread * 0.8)
    }
  }
  const dx = fish.tx - fish.x, dy = fish.ty - fish.y, dz = fish.tz - fish.z
  const distance = Math.hypot(dx, dy, dz)
  const pace = leader ? Math.max(leader.speed, species.speed) * clamp(distance / 0.18, 0.4, 1.9) : fish.speed
  const cruise = pace * Math.min(1, distance / (fish.mode === 'feed' ? 0.08 : 0.22))
  let wantX = distance > 0.001 ? dx / distance * cruise : 0
  let wantY = distance > 0.001 ? dy / distance * cruise : 0
  let wantZ = distance > 0.001 ? dz / distance * cruise : 0
  for (const other of world.fish) {
    if (other === fish) continue
    const sx = fish.x - other.x, sy = fish.y - other.y, sz = fish.z - other.z
    const d = Math.hypot(sx, sy, sz)
    // Shoaling fish sit close together; everyone gives the lionfish more room.
    const hunter = SPECIES[other.species].name === 'Lionfish' && species.size < 0.22
    const room = other.species === fish.species ? bodyLength(fish.size) * 0.85 : hunter ? 0.52 : 0.32
    if (d > 0.0001 && d < room) {
      const strength = (room - d) * (fish.mode === 'feed' ? 0.3 : 0.7)
      wantX += sx / d * strength; wantY += sy / d * strength * 0.7; wantZ += sz / d * strength
    }
  }
  const clearance = bodyClearance(fish.size) + 0.06
  for (const rock of tank.rocks) {
    const ox = (fish.x - rock.center[0]) / (rock.radius[0] + clearance)
    const oy = (fish.y - rock.center[1]) / (rock.radius[1] + clearance)
    const oz = (fish.z - rock.center[2]) / (rock.radius[2] + clearance)
    const d = Math.hypot(ox, oy, oz)
    if (d < 1.4 && d > 0.00001) {
      const strength = (1.4 - d) * 0.2
      wantX += ox / d * strength; wantY += oy / d * strength; wantZ += oz / d * strength
    }
  }
  // Tiny corrections with the pectoral fins, and a little push from the current.
  wantY += Math.sin(world.time * 0.7 + fish.phase) * 0.006
  wantX += Math.sin(world.time * 0.31 + fish.y * 2) * 0.012 * world.current
  // Rock and neighbours may push a fish, but not out of its own depth.
  const band = habitat(tank, species, fish.mode === 'feed' || fish.mode === 'curious' ? 2.4 : fish.mode === 'gulp' ? 4 : 1.15)
  if (fish.y > band.high) wantY = Math.min(wantY, (band.high - fish.y) * 1.2)
  if (fish.y < band.low) wantY = Math.max(wantY, (band.low - fish.y) * 1.2)

  const ease = 1 - Math.exp(-(fish.mode === 'dart' || fish.mode === 'feed' || fish.mode === 'hide' ? 3.4 : 1.5) * dt)
  fish.vx += (wantX - fish.vx) * ease; fish.vy += (wantY - fish.vy) * ease; fish.vz += (wantZ - fish.vz) * ease
  const speed = Math.hypot(fish.vx, fish.vy, fish.vz)
  if (speed > MAX_SPEED) { fish.vx *= MAX_SPEED / speed; fish.vy *= MAX_SPEED / speed; fish.vz *= MAX_SPEED / speed }
  fish.x += fish.vx * dt; fish.y += fish.vy * dt; fish.z += fish.vz * dt
  settle(tank, fish)
  steer(world, fish, speed, dt)
  fish.activity += (clamp(speed / species.speed, 0.08, 2.6) - fish.activity) * ease
  fish.finTime += dt * (1.6 + fish.activity * 4.6)
}

/** Turn the nose at a limited rate, never pitching a fish onto its head or tail. */
function steer(world: World, fish: Swimmer, speed: number, dt: number) {
  let x = fish.vx, y = fish.vy, z = fish.vz * 0.75, urgency = 2.6
  if (fish.mode === 'curious' && world.lure) {
    x = world.lure.x - fish.x; y = world.lure.y - fish.y; z = world.lure.z + 0.1 - fish.z
  } else if (speed < 0.012) return
  if (fish.mode === 'feed') urgency = 5
  const flat = Math.hypot(x, z) || 0.0001
  const yaw = Math.atan2(z, x), from = Math.atan2(fish.hz, fish.hx)
  const turn = Math.atan2(Math.sin(yaw - from), Math.cos(yaw - from))
  const angle = from + clamp(turn * (1 - Math.exp(-urgency * dt)), -3.6 * dt, 3.6 * dt)
  const limit = fish.mode === 'feed' ? 0.62 : 0.38
  const pitch = Math.asin(clamp(fish.hy, -1, 1))
  const nose = pitch + (clamp(Math.atan2(y, flat), -limit, limit) - pitch) * (1 - Math.exp(-2.4 * dt))
  fish.hx = Math.cos(angle) * Math.cos(nose); fish.hy = Math.sin(nose); fish.hz = Math.sin(angle) * Math.cos(nose)
}

const doing: Record<Mode, string> = {
  hover: 'Hovering', explore: 'Exploring', dart: 'Darting', inspect: 'Looking around', school: 'Swimming with its group',
  hide: 'Hiding', rest: 'Resting', feed: 'Chasing food', curious: 'Watching your finger', gulp: 'Going up for air',
}
export const describe = (fish: Swimmer) => doing[fish.mode]
