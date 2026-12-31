import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createBottomLife, stepBottomLife, starArmMotion } from './bottomLife.ts'
import { createWorld, dropFood, seededRandom, stepWorld } from './simulation.ts'
import { SPECIES } from './species.ts'
import { groundAt, tallTank, wideTank } from './tank.ts'
import { createCreatureModel, createFishModel } from './animalModels.ts'

const worlds = [wideTank(), tallTank(0.46), tallTank(0.75)]

test('crawlers explore depth while staying on the sand and rocks in both tanks', () => {
  for (const tank of worlds) {
    const animals = createBottomLife(tank, seededRandom(24)), world = { tank, food: [] }
    const initial = structuredClone(animals), depths = animals.map(a => [a.z, a.z])
    for (let frame = 0; frame < 16000; frame++) {
      stepBottomLife(animals, 1 / 30, world)
      animals.forEach((animal, i) => {
        depths[i][0] = Math.min(depths[i][0], animal.z); depths[i][1] = Math.max(depths[i][1], animal.z)
        assert.ok(Object.values(animal).every(value => typeof value === 'boolean' || Number.isFinite(value)))
        assert.equal(animal.y, groundAt(tank, animal.x, animal.z).y)
        assert.ok(animal.y >= tank.floor && Math.abs(animal.x) < tank.halfWidth(animal.z))
      })
    }
    for (let i = 0; i < 3; i++) assert.ok(depths[i][1] - depths[i][0] > 0.3, `${tank.kind}: crawler ${i} needs real depth travel`)
    for (const axis of ['x', 'y', 'z', 'heading'] as const) assert.equal(animals[3][axis], initial[3][axis])
  }
})

test('the shrimp or the hermit crab clears food that reaches the sand', () => {
  const tank = tallTank(0.46), world = createWorld(tank, 0, seededRandom(3)), animals = createBottomLife(tank, seededRandom(5))
  dropFood(world, 0.2, 0.05, 3)
  for (let frame = 0; frame < 30 * 33; frame++) { stepWorld(world, 1 / 30); stepBottomLife(animals, 1 / 30, world) }
  assert.equal(world.food.length, 0)
  assert.ok(animals[0].eaten + animals[2].eaten >= 1)
  assert.equal(animals[1].eaten + animals[3].eaten, 0)
})

test('crawling is frame-rate independent and capped after a delayed frame', () => {
  const world = { tank: wideTank(), food: [] }
  const low = createBottomLife(world.tank, seededRandom(18)), high = structuredClone(low)
  for (let i = 0; i < 1800; i++) stepBottomLife(low, 1 / 30, world)
  for (let i = 0; i < 3600; i++) stepBottomLife(high, 1 / 60, world)
  low.forEach((a, i) => assert.ok(Math.hypot(a.x - high[i].x, a.y - high[i].y, a.z - high[i].z) < 0.001))
  const before = structuredClone(low)
  stepBottomLife(low, 120, world)
  low.forEach((a, i) => assert.ok(Math.hypot(a.x - before[i].x, a.y - before[i].y, a.z - before[i].z) < 0.02))
})

test('the resting starfish only curls one arm occasionally and returns exactly to rest', () => {
  let active = 0
  for (let t = 0; t < 380; t += 0.1) if (starArmMotion(t).amount > 0) active++
  assert.ok(active > 0 && active / 3800 < 0.13)
  const model = createCreatureModel(3)
  const body = model.root.getObjectByName('resting-starfish-body') as THREE.Mesh
  const positions = body.geometry.getAttribute('position'), initial = new Float32Array(positions.array)
  model.animate(5, 0)
  assert.deepEqual(positions.array, initial)
  model.animate(11.25, 0)
  let lifted = 0
  for (let i = 0; i < positions.count; i++) {
    assert.equal(positions.getX(i), initial[i * 3]); assert.equal(positions.getZ(i), initial[i * 3 + 2])
    const lift = positions.getY(i) - initial[i * 3 + 1]
    if (lift > 0.0001) lifted++
    assert.ok(lift >= 0 && lift <= 0.049)
  }
  assert.ok(lifted > 0 && lifted < positions.count / 5)
  model.animate(20, 0)
  assert.deepEqual(positions.array, initial)
  assert.equal(model.root.rotation.x, 0)
})

test('new species have distinct anatomy and their fins or arms animate in depth', () => {
  assert.deepEqual(SPECIES.slice(9).map(s => s.name), ['Lionfish', 'Betta', 'Dwarf cuttlefish'])
  const lion = createFishModel(9), betta = createFishModel(10), cuttle = createFishModel(11)
  const bounds = (model: typeof lion) => new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3())
  assert.ok(bounds(lion).z > 0.8, 'lionfish needs spread pectoral fins')
  assert.ok(bounds(betta).y > 0.6, 'betta needs long flowing fins')
  assert.ok(cuttle.root.getObjectByName('solid-mantle'))
  const fin = cuttle.root.getObjectByName('undulating-mantle-fin') as THREE.Mesh
  const initial = new Float32Array(fin.geometry.getAttribute('position').array)
  cuttle.animate(3, 0.8)
  assert.notDeepEqual(fin.geometry.getAttribute('position').array, initial)
  assert.ok(Array.from(fin.geometry.getAttribute('normal').array).every(Number.isFinite))
})
