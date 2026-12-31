// Player settings: defaults, saving in the browser and applying them to the running game through its own functions.
export const KEY = "presov-settings"
export const DEFAULTS = Object.freeze({ scale: 100, fps: false, master: 100, music: 100, voice: 100, effects: 100, sensitivity: 100, invert: false, stick: 100, subtitles: true })
const RANGES = { scale: [50, 100], master: [0, 100], music: [0, 100], voice: [0, 100], effects: [0, 100], sensitivity: [25, 300], stick: [70, 140] }

// Keeps known keys, right types and allowed ranges; anything else falls back to the default.
export function clean(raw) {
  const out = { ...DEFAULTS }
  if (!raw || typeof raw !== "object") return out
  for (const k of Object.keys(DEFAULTS)) {
    const v = raw[k]
    if (typeof DEFAULTS[k] === "boolean") { if (typeof v === "boolean") out[k] = v }
    else if (Number.isFinite(v)) { const [lo, hi] = RANGES[k]; out[k] = Math.round(Math.max(lo, Math.min(hi, v))) }
  }
  return out
}
export function load(storage = globalThis.localStorage) {
  try { return clean(JSON.parse(storage?.getItem(KEY) || "null")) } catch { return { ...DEFAULTS } }
}
export function save(values, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(clean(values))) } catch { /* private window */ }
}

// Look turn after sensitivity and invert Y.
export const turn = (dx, dy, s) => [dx * s.sensitivity / 100, dy * s.sensitivity / 100 * (s.invert ? -1 : 1)]

// Wires the settings into the game objects. Each hook wraps an existing function; with the defaults nothing changes.
export function attach({ view, sound, eye, input, app }, get) {
  // Render scale: a cap on the tier's own scale, kept when the tier changes.
  const setLevel = view.setLevel.bind(view)
  const cap = () => { const k = get().scale / 100; if (k >= 1) return; view.q = { ...view.q, scale: view.q.scale * k }; view.setScale(Math.min(view.scale, view.q.scale)) }
  view.setLevel = (name) => { setLevel(name); cap() }
  // Sound: the master level replaces the fixed 0.8, the others scale their own stage.
  const start = sound.start.bind(sound)
  sound.start = () => { const r = start(); audio(); return r }
  const audio = () => {
    const s = get(); sound.level = 0.8 * s.master / 100
    if (!sound.ctx) return
    const t = sound.ctx.currentTime, set = (node, v) => node?.gain.setTargetAtTime(v, t, 0.05)
    if (!sound.off) set(sound.out, sound.level)
    set(sound.songs?.gain, s.music / 100); set(sound.voice, s.voice / 100); set(sound.voiceRoom, s.voice / 100); set(sound.fx, s.effects / 100); set(sound.fxRoom, s.effects / 100)
  }
  // Looking around: only the player's own mouse or finger movement, never scripted turns.
  const look = eye.look.bind(eye)
  eye.look = (dx, dy) => (dx || dy) && dx === input.look[0] && dy === input.look[1] ? look(...turn(dx, dy, get())) : look(dx, dy)
  // FPS counter, the same measure as ?fps.
  const meter = document.createElement("output"), samples = []
  meter.id = "fps"; meter.hidden = true; document.body.appendChild(meter)
  let last = 0, elapsed = 0
  app.on("postrender", () => {
    if (meter.hidden) return
    const now = performance.now(), ms = now - last; last = now
    if (document.hidden || ms > 1000) { samples.length = elapsed = 0; return }
    samples.push(ms); elapsed += ms
    if (elapsed < 1000) return
    samples.sort((a, b) => a - b)
    meter.textContent = Math.round(samples.length * 1000 / elapsed) + " FPS · P95 " + samples[Math.ceil(samples.length * 0.95) - 1].toFixed(1) + " ms"
    samples.length = elapsed = 0
  })
  const stick = document.getElementById("stick")
  let applied = 100
  return function apply() {
    const s = get()
    // Re-applying the tier makes a new cap take effect at once.
    if (s.scale !== applied) { applied = s.scale; view.setLevel(view.level) }
    audio()
    meter.hidden = !s.fps || new URLSearchParams(location.search).has("fps")
    const size = s.stick === 100 ? "" : `calc(var(--stick) * ${s.stick / 100})`
    if (stick) { stick.style.width = size; stick.style.height = size }
    document.body.classList.toggle("nosubs", !s.subtitles)
  }
}
