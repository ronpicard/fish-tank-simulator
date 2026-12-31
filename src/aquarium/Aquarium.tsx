import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { Reef, type AquariumOptions } from './reef'

export interface AquariumHandle {
  feed: () => number
  /** Where an animal is on screen, from 0 to 1 across and down. */
  where: (id: number) => { x: number; y: number }
}
interface Props {
  options: AquariumOptions
  selected: number | null
  handle: RefObject<AquariumHandle | null>
  marker: RefObject<HTMLDivElement | null>
  status: RefObject<HTMLSpanElement | null>
  /** Called with false when WebGL could not start. */
  onReady: (working: boolean) => void
  onSelect: (id: number) => void
  /** Tapped open water; return true if the tap should drop food. */
  onWater: () => boolean
  onFed: (added: number) => void
}
const assets = `${import.meta.env.BASE_URL}assets/`
// Inside another page, let a vertical swipe scroll that page.
const embedded = window.self !== window.top
const HOLD = 280

export default function Aquarium(props: Props) {
  const { options, selected, handle, marker, status } = props
  const container = useRef<HTMLDivElement>(null)
  const reef = useRef<Reef | null>(null)
  const latest = useRef(props)
  const press = useRef<{ id: number; x: number; y: number; holding: boolean; timer: number } | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => { latest.current = props })
  useEffect(() => {
    let active = true
    let instance: Reef | undefined
    const fail = () => { if (active) { setError(true); latest.current.onReady(false) } }
    setError(false)
    try {
      instance = new Reef(container.current!, latest.current.options, fail)
      reef.current = instance
      instance.setMarker(latest.current.marker.current, latest.current.status.current)
      instance.load().then(() => { if (active) latest.current.onReady(true) }).catch(() => { instance?.dispose(); fail() })
      if (import.meta.env.DEV) Object.assign(window, { reef: instance })
    } catch { fail() }
    return () => { active = false; instance?.dispose(); reef.current = null }
  }, [attempt])
  useEffect(() => { reef.current?.setOptions(options) }, [options])
  useEffect(() => {
    reef.current?.setMarker(marker.current, status.current)
    reef.current?.select(selected)
  }, [selected, marker, status, attempt])
  useEffect(() => {
    handle.current = { feed: () => reef.current?.feed() ?? 0, where: id => reef.current?.where(id) ?? { x: 0, y: 1 } }
    return () => { handle.current = null }
  }, [handle])

  const at = (event: ReactPointerEvent) => {
    const box = container.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const release = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
    reef.current?.lure(null)
  }
  const down = (event: ReactPointerEvent) => {
    if (event.button !== 0 || press.current) return
    const { x, y } = at(event)
    const timer = window.setTimeout(() => {
      if (!press.current) return
      press.current.holding = true
      reef.current?.lure(press.current.x, press.current.y)
    }, HOLD)
    press.current = { id: event.pointerId, x, y, holding: false, timer }
    if (!embedded || event.pointerType === 'mouse') container.current!.setPointerCapture(event.pointerId)
  }
  const move = (event: ReactPointerEvent) => {
    const { x, y } = at(event), held = press.current
    if (!held) {
      if (event.pointerType === 'mouse') container.current!.style.cursor = reef.current?.pick(x, y, false) == null ? '' : 'pointer'
      return
    }
    if (held.id !== event.pointerId) return
    if (Math.hypot(x - held.x, y - held.y) > 10) held.holding = true
    if (held.holding) { held.x = x; held.y = y; reef.current?.lure(x, y) }
  }
  const up = (event: ReactPointerEvent) => {
    const held = press.current
    if (!held || held.id !== event.pointerId) return
    release()
    if (held.holding) return
    const id = reef.current?.pick(held.x, held.y, event.pointerType !== 'mouse') ?? null
    if (id !== null) latest.current.onSelect(id)
    else if (latest.current.onWater()) latest.current.onFed(reef.current?.feed(held.x, held.y) ?? 0)
  }

  return <>
    <div className="aquarium" ref={container} role="img" style={{ touchAction: embedded ? 'pan-y' : 'none' }}
      aria-label="A saltwater aquarium. Fish swim at their own depths above a coral reef, with a shrimp, a snail, a hermit crab and a starfish on the sand."
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={release} onContextMenu={event => event.preventDefault()} />
    {error && <div className="render-error" role="alert">
      <img src={`${assets}home-tank.webp`} alt="" />
      <p>The moving aquarium needs WebGL, which didn’t start in this browser.</p>
      <button className="text-button" onClick={() => setAttempt(value => value + 1)}>Try again</button>
    </div>}
  </>
}
