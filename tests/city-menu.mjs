import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { DEFAULTS, KEY, clean, load, save, turn } from "../dist/city/src/settings.js"

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m } }

// Defaults change nothing in the game.
assert.deepEqual(load(memory()), { ...DEFAULTS })
assert.deepEqual(turn(0.2, -0.1, DEFAULTS), [0.2, -0.1])

// Saved values survive a reload; bad values fall back or are clamped.
const s = memory()
save({ ...DEFAULTS, master: 40, invert: true, scale: 70 }, s)
assert.equal(load(s).master, 40)
assert.equal(load(s).invert, true)
assert.equal(load(s).scale, 70)
assert.deepEqual(clean({ master: 900, scale: 10, fps: "yes", sensitivity: NaN, extra: 1 }), { ...DEFAULTS, master: 100, scale: 50 })
s.setItem(KEY, "{broken")
assert.deepEqual(load(s), { ...DEFAULTS })
assert.deepEqual(load({ getItem() { throw new Error("blocked") } }), { ...DEFAULTS })

// Sensitivity scales both axes, invert flips only Y.
assert.deepEqual(turn(1, 1, { ...DEFAULTS, sensitivity: 200, invert: true }), [2, -2])

// The page keeps every element main.js looks up, and the menu has its four entries.
const html = readFileSync(new URL("../dist/city/index.html", import.meta.url), "utf8")
for (const id of ["menu", "shade", "shut", "close", "gear", "quality", "sound", "music", "start", "cover", "bar", "track", "error", "reset", "credits"]) assert.match(html, new RegExp(`id="${id}"`), id)
for (const page of ["main", "settings", "controls", "credits"]) assert.match(html, new RegExp(`data-page="${page}"`), page)
for (const k of Object.keys(DEFAULTS)) assert.match(html, new RegExp(`data-set="${k}"`), k)
for (const tier of ["auto", "safe", "low", "medium", "high"]) assert.match(html, new RegExp(`<option value="${tier}"`), tier)
console.log("city-menu ok")
