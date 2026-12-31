import { ROSTER } from './aquarium/species.ts'
import type { Mood } from './aquarium/reef.ts'

export interface Settings { mood: Mood; current: number; light: number; population: number; sound: boolean }
export const defaults: Settings = { mood: 'day', current: 0.5, light: 0.85, population: ROSTER.length, sound: true }
const KEY = 'pelagic-settings'

const within = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && value >= min && value <= max ? value : fallback

/** Stored values may be old or edited by hand, so every one is checked. */
export function parseSettings(text: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {}
  try { saved = (JSON.parse(text ?? '{}') ?? {}) as typeof saved } catch { /* fall back to the defaults */ }
  return {
    mood: (['day', 'dusk', 'night', 'auto'] as const).find(mood => mood === saved.mood) ?? defaults.mood,
    current: within(saved.current, 0, 1.6, defaults.current),
    light: within(saved.light, 0.6, 1.3, defaults.light),
    population: Math.round(within(saved.population, 3, ROSTER.length, defaults.population)),
    sound: typeof saved.sound === 'boolean' ? saved.sound : defaults.sound,
  }
}
export function loadSettings() {
  try { return parseSettings(localStorage.getItem(KEY)) } catch { return { ...defaults } }
}
export function saveSettings(settings: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* private browsing */ }
}
