// The warm-up under the loading screen: a full bus pool, phones made, sounds fetched, and every
// entity and mesh shown to the compiler and drawn once, then put back exactly as it was.
import assert from "node:assert/strict"
import fs from "node:fs"
import { warmUp, compile, pass, plain, ON_ROAD, PER_FRAME } from "../dist/city/src/warmup.js"

// A scene graph shaped like the engine's: forEach visits parents before children; a child is only on when its parents are.
class Node {
  constructor(name, on = true, meshes = 0) { this.name = name; this.own = on; this.parent = null; this.children = []; this.render = meshes ? { meshInstances: Array.from({ length: meshes }, () => ({ cull: true })) } : null }
  get enabled() { return this.own && (!this.parent || this.parent.enabled) }
  set enabled(v) { this.own = v }
  add(c) { c.parent = this; this.children.push(c); return c }
  forEach(f) { f(this); for (const c of this.children) c.forEach(f) }
  findComponents() { const out = []; this.forEach((n) => n.render && out.push(n.render)); return out }
}
function fakeApp() {
  const root = new Node("root"), events = {}, app = { root, graphicsDevice: { shaders: [], extParallelShaderCompile: {} }, log: [] }
  app.on = (k, f) => { events[k] = f }; app.off = (k) => { delete events[k] }
  // What the engine would see: which meshes take part, and whether any is still culled.
  const seen = (what) => { const on = []; root.forEach((n) => n.enabled && n.render && on.push(...n.render.meshInstances)); app.log.push({ what, on: on.length, culled: on.filter((m) => m.cull).length }) }
  app.precompile = async () => { seen("precompile"); events["precompile:progress"]?.(0.5); app.graphicsDevice.shaders.push({}, {}) }
  app.render = () => seen("render")
  return app
}

{ // compile: shows everything, then puts back every switch, a child's own switch under a closed parent included.
  const app = fakeApp(), r = app.root, room = r.add(new Node("inside", false, 3)), wall = room.add(new Node("wall", true, 2)), shut = room.add(new Node("door", false, 1))
  const plants = r.add(new Node("plants", false, 1)), street = r.add(new Node("street", true, 4))
  street.render.meshInstances[0].cull = false
  const shares = []
  await compile(app, (k) => shares.push(k))
  assert.deepEqual(app.log, [{ what: "precompile", on: 11, culled: 0 }, { what: "render", on: 11, culled: 0 }])
  assert.equal(room.own, false); assert.equal(wall.own, true); assert.equal(shut.own, false); assert.equal(plants.own, false); assert.equal(street.own, true)
  assert.deepEqual(street.render.meshInstances.map((m) => m.cull), [false, true, true, true])
  assert.ok(room.render.meshInstances.every((m) => m.cull))
  assert.deepEqual(shares, [0.45, 1])
}

{ // warmUp: everything play would make the first time it is needed is made here, the city compiling while the
  // interiors are still being built.
  const app = fakeApp(), calls = []
  let built = 0, open
  const rooms = new Promise((ok) => { open = ok })
  const transit = { pool: { true: [{}, {}], false: [{}] }, build: () => { built++; return { root: { enabled: true } } } }
  const crowd = { list: [{ role: "phone" }, { role: "walk" }, { role: "phone" }], handset: (p) => { p.made = true } }
  const sound = { prefetch: async () => { calls.push("sounds") } }, quests = { load: async () => { calls.push("quests") } }
  let switched = 0
  const blur = () => { switched++; app.log.push({ what: "blur" }); return () => { switched-- } }
  const shown = []
  const going = warmUp({ app, rooms, transit, crowd, sound, quests, steps: [blur, plain], show: (k) => shown.push(k) })
  for (let i = 0; i < 5; i++) await null
  assert.deepEqual(app.log.map((l) => l.what), ["precompile", "render"], "the city compiles before the interiors are in")
  open(); const out = await going
  assert.deepEqual(app.log.map((l) => l.what), ["precompile", "render", "blur", "precompile", "render", "precompile", "render"])
  assert.deepEqual(calls.sort(), ["quests", "sounds"])
  assert.equal(transit.pool.true.length, ON_ROAD); assert.equal(transit.pool.false.length, ON_ROAD); assert.equal(built, 3)
  assert.ok([...transit.pool.true, ...transit.pool.false].filter((v) => v.root).every((v) => v.root.enabled === false))
  assert.deepEqual(crowd.list.map((p) => !!p.made), [true, false, true])
  assert.equal(switched, 0, "every step is undone")
  assert.equal(out.programs, 6); assert.equal(out.steps.length, 3)
  assert.ok(shown.every((k, i) => k >= (shown[i - 1] ?? 0) && k <= 1), "the bar only moves forward"); assert.equal(shown.at(-1), 1)
}

{ // Without KHR_parallel_shader_compile (Safari): a few materials per frame, each batch drawn on its own, then all.
  const app = fakeApp(), r = app.root; delete app.graphicsDevice.extParallelShaderCompile
  const mats = Array.from({ length: 6 }, (_, i) => ({ id: i })), node = r.add(new Node("street", true, 10))
  node.render.meshInstances.forEach((mi, i) => { mi.material = mats[i % 6]; mi.visible = i !== 9 })
  const seen = []
  app.precompile = async () => { seen.push(node.render.meshInstances.filter((m) => m.visible).map((m) => m.material.id)) }
  const took = await compile(app)
  assert.equal(took.batches, Math.ceil(6 / PER_FRAME))
  assert.deepEqual(seen.map((ids) => [...new Set(ids)].sort()), [[0, 1, 2, 3], [4, 5]])
  assert.ok(!seen.flat().includes(undefined))
  assert.equal(app.log.filter((l) => l.what === "render").length, took.batches + 1, "each batch is drawn, then everything")
  assert.deepEqual(node.render.meshInstances.map((m) => m.visible), node.render.meshInstances.map((_, i) => i !== 9), "visibility is put back")
}

{ // pass: a step is undone even when compiling fails.
  const app = fakeApp(); let on = false
  app.precompile = async () => { throw new Error("lost") }
  await assert.rejects(pass(app, () => { on = true; return () => { on = false } }), /lost/)
  assert.equal(on, false)
}

{ // Nothing in play builds an inside again: the phone path that used to free and rebuild rooms is off once all are kept.
  const src = fs.readFileSync(new URL("../dist/city/src/inside.js", import.meta.url), "utf8")
  assert.match(src, /this\.lite && !this\.keep && q\.root/)
  assert.match(src, /this\.keep = !\(this\.lite && this\.safe\)/, "only a phone that was ended for memory keeps the smaller set")
  const main = fs.readFileSync(new URL("../dist/city/src/main.js", import.meta.url), "utf8")
  // The menu comes up before the warm-up ends; Play and window.ready wait for it.
  assert.ok(main.indexOf('document.body.classList.add("loaded")') < main.indexOf("await warmUp("), "the menu does not wait for the warm-up")
  assert.match(main, /if \(!warmed\) \{[^}]*await ready/, "Play waits for what is left")
  assert.ok(main.indexOf("await ready\n") < main.indexOf("window.ready = true"), "window.ready means playable")
}
console.log("city-warmup: ok")
