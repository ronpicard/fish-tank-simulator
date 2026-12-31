import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyClearance, frameWide, PHOTO, PHOTO_ASPECT, rockDistance, tallTank, tankFor, viewHalfHeight, wideTank } from './tank.ts'
import { habitat } from './simulation.ts'
import { SPECIES } from './species.ts'

test('upright windows get the tall tank and everything else keeps the photograph', () => {
  for (const [width, height] of [[320, 568], [390, 750], [430, 932], [768, 1024]]) assert.equal(tankFor(width / height).kind, 'tall')
  for (const [width, height] of [[844, 390], [1024, 768], [1280, 800], [1920, 1080], [2560, 1080]]) assert.equal(tankFor(width / height).kind, 'wide')
})

test('the tall tank covers the screen: water spans nearly its full height and width', () => {
  for (const aspect of [0.46, 0.52, 0.56, 0.75]) {
    const tank = tallTank(aspect), half = viewHalfHeight(tank, tank.front)
    assert.ok((tank.surface - tank.floor) / (half * 2) > 0.82)
    assert.ok(tank.surface < half && tank.floor > -half, 'surface and sand stay on screen')
    for (const z of [tank.front, 0, tank.back]) assert.ok(tank.halfWidth(z) / (viewHalfHeight(tank, z) * aspect) > 0.95)
  }
})

test('framing never crops the glass tank out of the photograph', () => {
  const glass = { left: 130, right: 1545, top: 92, bottom: 780 }
  for (let aspect = 1.05; aspect < 3; aspect += 0.05) {
    const { zoom, shift } = frameWide(aspect)
    const toX = (px: number) => (px / PHOTO.width * 2 - 1) * PHOTO_ASPECT / aspect * zoom
    const toY = (px: number) => (1 - px / PHOTO.height * 2) * zoom - shift
    assert.ok(toX(glass.left) > -1 && toX(glass.right) < 1, `width at ${aspect}`)
    assert.ok(toY(glass.top) < 1 && toY(glass.bottom) > -1, `height at ${aspect}`)
  }
})

test('every species has a clear lane at its own depth, in order from sand to surface', () => {
  for (const tank of [wideTank(), tallTank(0.36), tallTank(0.46), tallTank(0.75)]) {
    for (const species of SPECIES) {
      const band = habitat(tank, species), y = (band.low + band.high) / 2
      assert.ok(band.high > band.low && band.low > tank.floor && band.high < tank.surface, species.name)
      const open = Array.from({ length: 21 }, (_, i) => (i / 10 - 1) * tank.halfWidth(tank.front) * 0.6)
        .some(x => tank.rocks.every(rock => rockDistance({ x, y, z: tank.front - bodyClearance(species.size) * 0.6 }, rock, bodyClearance(species.size)) >= 1))
      assert.ok(open, `${species.name} has nowhere to swim in the ${tank.kind} tank`)
    }
    const middle = (name: string) => { const band = habitat(tank, SPECIES.find(s => s.name === name)!); return (band.low + band.high) / 2 }
    assert.ok(middle('Yellow watchman goby') < middle('Clownfish'))
    assert.ok(middle('Clownfish') < middle('Blue-green chromis'))
    assert.ok(middle('Blue-green chromis') < middle('Betta'))
  }
})
