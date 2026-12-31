import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, parseSettings } from './settings.ts'

test('settings survive a round trip', () => {
  const saved = { mood: 'night' as const, current: 1.2, light: 0.9, population: 8, sound: false }
  assert.deepEqual(parseSettings(JSON.stringify(saved)), saved)
})
test('missing, damaged or out-of-range settings fall back to the defaults', () => {
  for (const text of [null, '', 'nonsense', 'null', '[]', '{"mood":"noon","current":9,"light":"bright","population":-4,"sound":"yes"}']) assert.deepEqual(parseSettings(text), defaults)
})
