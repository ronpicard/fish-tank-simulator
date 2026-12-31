import test from 'node:test'
import assert from 'node:assert/strict'
import { changeTank, createWorld, dropFood, habitat, MAX_FOOD, naturalMood, seededRandom, setNight, setPopulation, stepWorld, type World } from './simulation.ts'
import { ROSTER, SPECIES } from './species.ts'
import { bodyClearance, rockDistance, tallTank, wideTank } from './tank.ts'

const tanks = { wide: wideTank(), phone: tallTank(0.46), tablet: tallTank(0.75) }
const run = (world: World, seconds: number, each?: () => void) => {
  for (let frame = 0; frame < seconds * 30; frame++) { stepWorld(world, 1 / 30); each?.() }
}
const inside = (world: World) => {
  for (const fish of world.fish) {
    const { tank } = world, clearance = bodyClearance(fish.size), name = SPECIES[fish.species].name
    for (const value of Object.values(fish)) assert.ok(typeof value === 'string' || Number.isFinite(value), name)
    assert.ok(Math.abs(fish.x) <= tank.halfWidth(fish.z) + 1e-9, `${name} left through the side`)
    assert.ok(fish.y > tank.floor && fish.y < tank.surface, `${name} left the water`)
    assert.ok(fish.z >= tank.back - 1e-9 && fish.z <= tank.front, `${name} left through the glass`)
    for (const rock of tank.rocks) assert.ok(rockDistance(fish, rock, clearance) >= 0.985, `${name} entered a rock`)
    assert.ok(Math.abs(Math.hypot(fish.hx, fish.hy, fish.hz) - 1) < 1e-6)
    assert.ok(Math.abs(fish.hy) < 0.6, `${name} stood on its head`)
  }
}

for (const [name, tank] of Object.entries(tanks)) {
  test(`a long swim with food and a finger on the glass stays inside the ${name} tank`, () => {
    const world = createWorld(tank, 99, seededRandom(17))
    assert.equal(world.fish.length, ROSTER.length)
    let frame = 0
    run(world, 240, () => {
      if (frame % 600 === 0) dropFood(world, Math.sin(frame) * 0.8)
      if (frame % 900 === 300) world.lure = { x: Math.cos(frame) * 0.6, y: Math.sin(frame) * 0.8, z: tank.front }
      if (frame % 900 === 600) world.lure = null
      frame++
      inside(world)
    })
  })

  test(`every species keeps to its own depth in the ${name} tank`, () => {
    const world = createWorld(tank, ROSTER.length, seededRandom(7))
    const outside = world.fish.map(() => 0)
    run(world, 20)
    run(world, 120, () => world.fish.forEach((fish, i) => {
      if (fish.mode === 'gulp') return
      const band = habitat(tank, SPECIES[fish.species], 1.3)
      if (fish.y < band.low - 0.09 || fish.y > band.high + 0.09) outside[i]++
    }))
    outside.forEach((frames, i) => assert.ok(frames / 3600 < 0.06, `${SPECIES[world.fish[i].species].name} spent ${(frames / 36).toFixed(0)}% outside its depth`))
  })
}

test('starting places are clear of rock for many random tanks', () => {
  for (let seed = 0; seed < 60; seed++) for (const tank of Object.values(tanks)) inside(createWorld(tank, ROSTER.length, seededRandom(seed)))
})

test('the first twelve fish are one of each species; more fish complete the groups', () => {
  assert.equal(new Set(ROSTER.slice(0, SPECIES.length)).size, SPECIES.length)
  const world = createWorld(tanks.wide, 5, seededRandom(2)), first = world.fish[0]
  setPopulation(world, 500); assert.equal(world.fish.length, ROSTER.length); assert.equal(world.fish[0], first)
  assert.equal(world.fish.filter(fish => SPECIES[fish.species].name === 'Blue-green chromis').length, 6)
  setPopulation(world, 3); assert.equal(world.fish.length, 3)
})

test('chromis travel as a shoal: closer together than they are to other fish', () => {
  const world = createWorld(tanks.wide, ROSTER.length, seededRandom(31))
  run(world, 25)
  let together = 0, apart = 0, samples = 0
  run(world, 60, () => {
    const shoal = world.fish.filter(fish => SPECIES[fish.species].name === 'Blue-green chromis')
    const middle = { x: 0, z: 0 }
    shoal.forEach(fish => { middle.x += fish.x / shoal.length; middle.z += fish.z / shoal.length })
    const spread = (group: typeof shoal) => group.reduce((sum, fish) => sum + Math.hypot(fish.x - middle.x, fish.z - middle.z), 0) / group.length
    together += spread(shoal); apart += spread(world.fish.filter(fish => !shoal.includes(fish))); samples++
  })
  assert.ok(together / samples < 0.5, `spread ${together / samples}`)
  assert.ok(together < apart * 0.65)
})

test('fish notice food at different times, eat it, and get full', () => {
  const world = createWorld(tanks.phone, ROSTER.length, seededRandom(11))
  const started = new Set<number>()
  dropFood(world, 0, 0.05, 20)
  run(world, 1.4, () => {}); const early = world.fish.filter(fish => fish.mode === 'feed').length
  run(world, 20, () => world.fish.forEach(fish => { if (fish.mode === 'feed') started.add(fish.id) }))
  assert.ok(early < started.size, 'they must not all start on the same frame')
  assert.ok(world.fish.reduce((sum, fish) => sum + fish.eaten, 0) >= 12)
  const fed = world.fish.find(fish => fish.eaten > 0)!
  assert.ok(fed.appetite < 1)
  const full = createWorld(tanks.phone, 6, seededRandom(4))
  full.fish.forEach(fish => { fish.appetite = 0 })
  dropFood(full, 0); run(full, 6)
  assert.equal(full.fish.reduce((sum, fish) => sum + fish.eaten, 0), 0)
})

test('sand dwellers wait for food to sink instead of rising to the surface', () => {
  const world = createWorld(tanks.phone, ROSTER.length, seededRandom(21))
  const goby = world.fish.find(fish => SPECIES[fish.species].name === 'Yellow watchman goby')!
  let top = -9
  for (let i = 0; i < 4; i++) { dropFood(world, 0); run(world, 10, () => { top = Math.max(top, goby.y) }) }
  assert.ok(top < world.tank.floor + (world.tank.surface - world.tank.floor) * 0.36)
})

test('food is limited, enters at the surface, sinks and disappears', () => {
  const world = createWorld(tanks.wide, 0, seededRandom(1))
  for (let i = 0; i < 20; i++) dropFood(world, 50)
  assert.equal(world.food.length, MAX_FOOD)
  assert.equal(dropFood(world, 0), 0)
  world.food.forEach(pellet => { assert.ok(pellet.y > world.tank.surface - 0.06); assert.ok(Math.abs(pellet.x) < world.tank.halfWidth(0)) })
  run(world, 20); assert.ok(world.food.some(pellet => pellet.landed))
  run(world, 20); assert.equal(world.food.length, 0)
})

test('bold fish come to a finger, shy fish hide, and interest fades', () => {
  const world = createWorld(tanks.phone, ROSTER.length, seededRandom(9))
  const betta = world.fish.find(fish => SPECIES[fish.species].name === 'Betta')!, firefish = world.fish.find(fish => SPECIES[fish.species].name === 'Firefish')!
  world.lure = { x: betta.x, y: betta.y, z: world.tank.front }
  run(world, 3); assert.equal(betta.mode, 'curious')
  run(world, 25); assert.notEqual(betta.mode, 'curious')
  world.lure = { x: firefish.x, y: firefish.y, z: firefish.z }
  run(world, 0.2); assert.equal(firefish.mode, 'hide')
})

test('most fish rest at night, the lionfish stays awake, and morning wakes them', () => {
  const world = createWorld(tanks.wide, ROSTER.length, seededRandom(5))
  setNight(world, 1); run(world, 12)
  for (const fish of world.fish) assert.equal(fish.mode === 'rest', !SPECIES[fish.species].nocturnal, SPECIES[fish.species].name)
  setNight(world, 0); run(world, 12)
  assert.ok(world.fish.every(fish => fish.mode !== 'rest'))
})

test('turning the phone carries every fish into the other tank', () => {
  const world = createWorld(tanks.phone, ROSTER.length, seededRandom(13))
  run(world, 5); dropFood(world, 0)
  changeTank(world, tanks.wide); inside(world); assert.equal(world.food.length, 0)
  run(world, 5); changeTank(world, tanks.phone); inside(world)
})

test('30 and 60 frames a second produce nearly identical movement', () => {
  const low = createWorld(tanks.wide, ROSTER.length, seededRandom(32)), high = structuredClone({ ...low, tank: null }) as unknown as World
  high.tank = low.tank
  for (let i = 0; i < 300; i++) stepWorld(low, 1 / 30)
  for (let i = 0; i < 600; i++) stepWorld(high, 1 / 60)
  low.fish.forEach((fish, i) => assert.ok(Math.hypot(fish.x - high.fish[i].x, fish.y - high.fish[i].y, fish.z - high.fish[i].z) < 0.02))
})

test('a delayed background frame cannot teleport the fish, and a zero frame holds them still', () => {
  const world = createWorld(tanks.wide, ROSTER.length, seededRandom(6)), before = structuredClone(world.fish)
  stepWorld(world, 0); stepWorld(world, NaN); assert.deepEqual(world.fish, before)
  stepWorld(world, 120)
  world.fish.forEach((fish, i) => assert.ok(Math.hypot(fish.x - before[i].x, fish.y - before[i].y, fish.z - before[i].z) < 0.05))
})

test('the natural cycle passes through day, golden hour and night without jumps', () => {
  const values = Array.from({ length: 5601 }, (_, i) => naturalMood(i / 10))
  assert.equal(Math.min(...values), 0); assert.equal(Math.max(...values), 2)
  for (let i = 1; i < values.length; i++) assert.ok(Math.abs(values[i] - values[i - 1]) < 0.01)
  assert.equal(naturalMood(10), naturalMood(290))
})
