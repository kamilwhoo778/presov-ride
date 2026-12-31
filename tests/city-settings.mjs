// The settings hooks without a browser: a stage at 0 silences its echo too, and "Automaticky" turns step-down back on.
import assert from "node:assert/strict"

globalThis.location = { search: "?lite=1" }
const listeners = {}, ids = {
  menu: { classList: { contains: () => false }, dataset: {}, querySelectorAll: () => [] },
  quality: { value: "medium" }, reset: { addEventListener() {} }, credits: {},
}
globalThis.document = {
  getElementById: (id) => ids[id] ?? null, querySelectorAll: () => [], hidden: false,
  addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
  createElement: () => ({}), body: { appendChild() {}, classList: { toggle() {} } },
}
globalThis.MutationObserver = class { observe() {} }
globalThis.fetch = () => Promise.reject(new Error("offline"))

// A Web Audio graph that only records its connections.
const sources = []
class Node {
  constructor(kind) { this.kind = kind; this.to = []; this.gain = { value: 1, setTargetAtTime(v) { this.value = v } } }
  connect(n) { this.to.push(n); return n }
  start() {} stop() {}
}
const param = () => ({ value: 0, setTargetAtTime() {} })
class Context {
  constructor() { this.sampleRate = 1000; this.currentTime = 0; this.destination = new Node("destination"); this.listener = {} }
  createGain() { return new Node("gain") }
  createConvolver() { return new Node("convolver") }
  createBiquadFilter() { return Object.assign(new Node("filter"), { frequency: param(), Q: param() }) }
  createDynamicsCompressor() { return Object.assign(new Node("compressor"), { threshold: param(), ratio: param() }) }
  createPanner() { return Object.assign(new Node("panner"), { positionX: param(), positionY: param(), positionZ: param() }) }
  createBufferSource() { const s = Object.assign(new Node("source"), { playbackRate: param() }); sources.push(s); return s }
  createBuffer(ch, length) { return { getChannelData: () => new Float32Array(length) } }
  resume() {}
}
globalThis.window = { AudioContext: Context }

const { Sound } = await import("../dist/city/src/audio.js")
const { attach, DEFAULTS } = await import("../dist/city/src/settings.js")
const { initMenu } = await import("../dist/city/src/menu.js")

// Every way from a node to the speakers passes a gain set to 0.
const silent = (n) => n.kind === "destination" ? false : n.kind === "gain" && n.gain.value === 0 ? true : n.to.every(silent)
const view = { level: "medium", q: { scale: 1 }, scale: 1, levels: [], setLevel(name) { this.level = name; this.levels.push(name) }, setScale() {} }
const game = { view, eye: { look() {} }, input: { look: [0, 0] }, app: { on() {} } }

let values = { ...DEFAULTS, voice: 0, effects: 0 }
const sound = new Sound(); sound.start()
attach({ ...game, sound }, () => values)()
const buffer = { duration: 1, sampleRate: 1000, getChannelData: () => new Float32Array(1000) }
sound.buffers.set("sounds/steps", { ready: buffer }); sound.buffers.set("voices/a", Promise.resolve(buffer))
let first = sources.length
sound.shot("steps", { room: 0.5 })
assert(sources.length > first && sources.slice(first).every(silent), "effects at 0 still reach the speakers (echo)")
first = sources.length
sound.say(["a", "Dobrý deň."])
await new Promise((r) => setTimeout(r, 0))
assert(sources.length > first && sources.slice(first).every(silent), "voices at 0 still reach the speakers (echo)")
// At full volume the same sounds are heard again.
values = { ...DEFAULTS }; attach({ ...game, sound }, () => values)()
assert(!sources.slice(first).every(silent), "voices at 100 are silent")

// "Automaticky" after a fixed tier: saved as no choice, back to the device guess, step-down on again.
const stored = new Map([["quality", "high"]]), store = { get: (k) => stored.get(k) ?? null, set: (k, v) => stored.set(k, v) }
let auto = false
initMenu({ ...game, sound: new Sound(), auto: () => { auto = true } }, store)
ids.quality.value = "auto"
for (const fn of listeners.change) fn({ target: ids.quality, stopPropagation() {} })
assert.equal(auto, true, "step-down not turned back on")
assert.equal(stored.get("quality"), "")
assert.equal(view.levels.at(-1), "low")
console.log("city-settings ok")
