import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Fish, Maximize, Minimize, Moon, Pause, Play, SlidersHorizontal, Sun, SunMoon, Sunset, Utensils, Volume2, VolumeX, Waves, X } from 'lucide-react'
import Aquarium, { type AquariumHandle } from './aquarium/Aquarium'
import { CRAWLER_ID, type AquariumOptions, type Mood } from './aquarium/reef'
import { AquariumAudio, type AudioStatus } from './aquarium/audio'
import { CRAWLERS, ROSTER, SPECIES } from './aquarium/species'
import { defaults, loadSettings, saveSettings } from './settings'

const moods: { id: Mood; name: string; caption: string; icon: typeof Sun }[] = [
  { id: 'day', name: 'Daylight', caption: 'Bright water, busy fish', icon: Sun },
  { id: 'dusk', name: 'Golden hour', caption: 'Warm, low light', icon: Sunset },
  { id: 'night', name: 'Moonlight', caption: 'Corals glow, most fish rest', icon: Moon },
  { id: 'auto', name: 'Day to night', caption: 'Changes by itself every few minutes', icon: SunMoon },
]
type Panel = 'light' | 'animals' | 'settings'
const IDLE = 7000
// A page that embeds the tank may put its own button over the top right corner.
const embedded = window.self !== window.top
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
const coarse = window.matchMedia('(pointer: coarse)').matches

/** Everything you can meet, one entry per species, in the order the guide shows. */
const residents = (population: number) => [
  ...SPECIES.map((species, id) => ({ ...species, id, count: ROSTER.slice(0, population).filter(index => index === id).length })).filter(entry => entry.count > 0),
  ...CRAWLERS.map((species, kind) => ({ ...species, id: CRAWLER_ID + kind, count: 1 })),
]

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const { mood, current, light, population, sound } = settings
  const [ready, setReady] = useState(false)
  const [working, setWorking] = useState(true)
  const [still, setStill] = useState(calm.matches)
  const [paused, setPaused] = useState(calm.matches)
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('waiting')
  const [fullscreen, setFullscreen] = useState(false)
  const [idle, setIdle] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [cardSide, setCardSide] = useState('')
  const [notice, setNotice] = useState('')
  const [hint, setHint] = useState(true)
  const audio = useRef<AquariumAudio | null>(null)
  const tank = useRef<AquariumHandle | null>(null)
  const marker = useRef<HTMLDivElement>(null)
  const status = useRef<HTMLSpanElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const wokeControls = useRef(false)
  const change = (patch: Partial<typeof settings>) => setSettings(value => ({ ...value, ...patch }))

  const options = useMemo<AquariumOptions>(() => ({ paused, mood, current, population, light, still }), [paused, mood, current, population, light, still])
  const everyone = useMemo(() => residents(population), [population])
  // A second chromis shares the species card of the first.
  const speciesId = selected === null ? null : selected >= CRAWLER_ID ? selected : ROSTER[selected]
  const chosen = everyone.find(entry => entry.id === speciesId)
  const onReady = useCallback((started: boolean) => { setReady(true); setWorking(started) }, [])

  useEffect(() => saveSettings(settings), [settings])
  useEffect(() => {
    const update = () => { setStill(calm.matches); if (calm.matches) setPaused(true) }
    calm.addEventListener('change', update)
    return () => calm.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const ambience = new AquariumAudio(setAudioStatus)
    audio.current = ambience
    // Browsers only allow sound after a tap or key press, so nothing loads before one.
    const unlock = () => ambience.unlock()
    document.addEventListener('pointerup', unlock)
    document.addEventListener('keydown', unlock)
    document.addEventListener('visibilitychange', ambience.visibility)
    return () => {
      document.removeEventListener('pointerup', unlock)
      document.removeEventListener('keydown', unlock)
      document.removeEventListener('visibilitychange', ambience.visibility)
      ambience.dispose()
      audio.current = null
    }
  }, [])
  useEffect(() => audio.current?.setEnabled(sound), [sound])

  const fed = useCallback((added: number) => {
    setHint(false)
    if (!added) setNotice('There is plenty of food in the water. Give them a moment.')
  }, [])
  const feed = useCallback(() => {
    setPaused(false); setPanel(null)
    fed(tank.current?.feed() ?? 0)
  }, [fed])
  const close = useCallback(() => {
    setSelected(null)
    opener.current?.focus(); opener.current = null
  }, [])
  const water = () => {
    if (wokeControls.current) return false
    if (panel) { setPanel(null); return false }
    if (selected !== null) { setSelected(null); return false }
    if (paused) { setNotice('The aquarium is paused. Press Play, then tap the water to feed.'); return false }
    return true
  }
  // The card opens on the other side of the screen from the animal it describes.
  const show = (id: number) => {
    const at = tank.current?.where(id)
    setCardSide(at ? `${at.y < 0.5 ? 'card-low' : ''} ${at.x > 0.5 ? 'card-left' : ''}` : '')
    setSelected(id)
  }
  const select = (id: number) => { setPanel(null); setHint(false); show(id) }
  const browse = (step: number) => {
    const at = everyone.findIndex(entry => entry.id === speciesId)
    show(everyone[(at + step + everyone.length) % everyone.length].id)
  }
  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { setNotice('This browser can’t go fullscreen here.') }
  }, [])

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
      const target = event.target as HTMLElement, key = event.key.toLowerCase()
      if (event.key === 'Escape') {
        if (panel) { setPanel(null); controls.current?.querySelector<HTMLButtonElement>(`[data-panel="${panel}"]`)?.focus() }
        else if (selected !== null) close()
        return
      }
      if (event.code === 'Space' && !target.closest('button, a, input')) { event.preventDefault(); setPaused(value => !value) }
      if (key === 'e') feed()
      if (key === 'm') setSettings(value => ({ ...value, sound: !value.sound }))
      if (key === 'f') void toggleFullscreen()
      if (key === 'h') { setPanel(null); window.setTimeout(() => setIdle(true)) }
    }
    const screen = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('keydown', keyboard)
    document.addEventListener('fullscreenchange', screen)
    return () => { document.removeEventListener('keydown', keyboard); document.removeEventListener('fullscreenchange', screen) }
  }, [panel, selected, close, feed, toggleFullscreen])

  // Controls step aside while you watch and return with the next touch, move or key.
  const busy = panel !== null || selected !== null || paused || !ready
  useEffect(() => {
    let timer = 0, last = { x: -1, y: -1 }
    const wake = (event?: Event) => {
      if (event instanceof KeyboardEvent && event.key.toLowerCase() === 'h') return
      if (event instanceof PointerEvent && event.type === 'pointermove') {
        // Browsers report a move when the layout changes under a resting mouse.
        if (event.clientX === last.x && event.clientY === last.y) return
        last = { x: event.clientX, y: event.clientY }
      }
      setIdle(false)
      window.clearTimeout(timer)
      if (!busy) timer = window.setTimeout(() => {
        if (controls.current?.querySelector(':focus-visible')) return
        setIdle(true); setHint(false)
      }, IDLE)
    }
    wake()
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin']) document.addEventListener(type, wake)
    return () => { window.clearTimeout(timer); for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin']) document.removeEventListener(type, wake) }
  }, [busy])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => { if (panel) controls.current?.querySelector<HTMLElement>('.panel button, .panel input')?.focus({ preventScroll: true }) }, [panel])

  const tab = (id: Panel, name: string, Icon: typeof Sun, label = name) =>
    <button className="tool" data-panel={id} aria-expanded={panel === id} aria-label={label} onClick={() => { setSelected(null); setPanel(value => value === id ? null : id) }}><Icon /><span>{name}</span></button>
  const activeMood = moods.find(item => item.id === mood)!

  return <main className={`experience ${idle && !busy ? 'is-idle' : ''} ${chosen ? `has-card ${cardSide}` : ''} ${working ? '' : 'no-tank'} ${embedded ? 'embedded' : ''}`} data-audio-state={audioStatus}
    // A tap where the hidden controls sit only brings them back.
    onPointerDownCapture={event => { wokeControls.current = idle && !busy && event.clientY > (controls.current?.getBoundingClientRect().top ?? Infinity) }}>
    <Aquarium options={options} selected={chosen ? selected : null} handle={tank} marker={marker} status={status} onReady={onReady} onSelect={select} onWater={water} onFed={fed} />
    <div className="marker" ref={marker} hidden={!chosen} aria-hidden="true" />
    {!ready && <div className="loading" role="status"><Waves aria-hidden="true" /><span>Filling the tank</span></div>}

    <header className="header fades">
      <h1 className="brand"><Waves aria-hidden="true" />Pelagic</h1>
      {paused && ready && <button className="play-button" onClick={() => setPaused(false)}><Play aria-hidden="true" />Play</button>}
    </header>

    {chosen && <section className="card" ref={card} aria-label={chosen.name} key={chosen.id}>
      <div className="card-top">
        <div><h2>{chosen.name}</h2><p className="latin">{chosen.latin}{chosen.count > 1 ? ` · ${chosen.count} in the tank` : ''}</p></div>
        <div className="card-buttons">
          <button className="round" onClick={() => browse(-1)} aria-label="Previous animal"><ChevronLeft /></button>
          <button className="round" onClick={() => browse(1)} aria-label="Next animal"><ChevronRight /></button>
          <button className="round" onClick={close} aria-label="Close"><X /></button>
        </div>
      </div>
      <p className="fact">{chosen.fact}</p>
      <dl><div><dt>Now</dt><dd><span ref={status} /></dd></div><div><dt>Lives</dt><dd>{chosen.zone}</dd></div><div><dt>Size</dt><dd>{chosen.length}</dd></div><div><dt>Eats</dt><dd>{chosen.eats}</dd></div></dl>
    </section>}

    <div className="controls fades" ref={controls}>
      {hint && ready && !paused && !panel && !chosen && <p className="hint">{coarse ? 'Tap' : 'Click'} the water to feed. {coarse ? 'Tap' : 'Click'} an animal to meet it. Hold to call the fish over.</p>}
      {panel === 'light' && <section className="panel" aria-label="Light">
        <PanelTitle title="Light" onClose={() => setPanel(null)} />
        {moods.map(item => <button key={item.id} className={`mood ${item.id}`} onClick={() => { change({ mood: item.id }); setPanel(null) }} aria-pressed={mood === item.id}>
          <span className="swatch"><item.icon aria-hidden="true" /></span>
          <span><strong>{item.name}</strong><small>{item.caption}</small></span>
          {mood === item.id && <Check aria-hidden="true" />}
        </button>)}
      </section>}
      {panel === 'animals' && <section className="panel wide-panel" aria-label="Animals">
        <PanelTitle title="Animals in the tank" onClose={() => setPanel(null)} />
        <div className="guide">{everyone.map(entry => <button key={entry.id} onClick={() => { opener.current = controls.current?.querySelector('[data-panel="animals"]') ?? null; select(entry.id); window.setTimeout(() => card.current?.querySelector<HTMLElement>('button')?.focus()) }}>
          <strong>{entry.name}{entry.count > 1 ? ` ×${entry.count}` : ''}</strong><small>{entry.zone}</small>
        </button>)}</div>
      </section>}
      {panel === 'settings' && <section className="panel" aria-label="Settings">
        <PanelTitle title="Settings" onClose={() => setPanel(null)} />
        <div className="setting-row">
          <button className="text-button boxed" onClick={() => setPaused(value => !value)}>{paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}{paused ? 'Play' : 'Pause'}</button>
          {document.fullscreenEnabled && <button className="text-button boxed" onClick={() => void toggleFullscreen()}>{fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>}
        </div>
        <Slider id="population" name="Fish" value={population} min={3} max={ROSTER.length} step={1} text={String(population)} onChange={value => change({ population: value })} />
        <Slider id="current" name="Water current" value={current} min={0} max={1.6} step={0.1} text={current < 0.15 ? 'Still' : current < 0.8 ? 'Gentle' : current > 1.2 ? 'Strong' : 'Medium'} onChange={value => change({ current: value })} />
        <Slider id="light" name="Brightness" value={light} min={0.6} max={1.3} step={0.05} text={`${Math.round(light * 100)}%`} onChange={value => change({ light: value })} />
        <button className="text-button" onClick={() => change({ current: defaults.current, light: defaults.light, population: defaults.population })}>Reset sliders</button>
        {!coarse && <p className="keys"><kbd>E</kbd> feed <kbd>Space</kbd> pause <kbd>M</kbd> sound <kbd>F</kbd> fullscreen <kbd>H</kbd> hide controls</p>}
        <p className="credit">Filter recording by <a href="https://freesound.org/people/DudeAwesome/sounds/386023/" target="_blank" rel="noreferrer">DudeAwesome</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, edited into a loop.</p>
      </section>}
      <nav className="toolbar" aria-label="Aquarium controls">
        <button className="tool feed" onClick={feed} aria-label="Feed the fish"><Utensils /><span>Feed</span></button>
        {tab('light', 'Light', activeMood.icon, `Light: ${activeMood.name}`)}
        {tab('animals', 'Animals', Fish)}
        <button className="tool" onClick={() => change({ sound: !sound })} aria-pressed={sound} aria-label="Sound" disabled={audioStatus === 'unavailable'}>{sound ? <Volume2 /> : <VolumeX />}<span>{audioStatus === 'unavailable' ? 'No sound' : sound ? 'Sound' : 'Muted'}</span></button>
        {tab('settings', 'Settings', SlidersHorizontal)}
      </nav>
    </div>
    <div className="toast" role="status">{notice && <span>{notice}</span>}</div>
  </main>
}

function PanelTitle({ title, onClose }: { title: string; onClose: () => void }) {
  return <div className="panel-title"><h2>{title}</h2><button className="round" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}><X /></button></div>
}
function Slider({ id, name, text, onChange, ...range }: { id: string; name: string; text: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return <div className="slider"><label htmlFor={id}>{name}<output htmlFor={id}>{text}</output></label>
    <input id={id} type="range" {...range} aria-valuetext={text} onChange={event => onChange(Number(event.target.value))} /></div>
}
