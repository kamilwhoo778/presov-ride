// The warm-up under the loading screen: a full bus pool, phones made, sounds fetched, and every
// entity and mesh shown to the compiler and drawn once, then put back exactly as it was.
import assert from "node:assert/strict"
import fs from "node:fs"
import { warmUp, compile, ON_ROAD } from "../dist/city/src/warmup.js"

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
  const root = new Node("root"), events = {}, app = { root, graphicsDevice: { shaders: [] }, log: [] }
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

{ // warmUp: everything play would make the first time it is needed is made here.
  const app = fakeApp(), calls = []
  let built = 0
  const transit = { pool: { true: [{}, {}], false: [{}] }, build: () => { built++; return { root: { enabled: true } } } }
  const crowd = { list: [{ role: "phone" }, { role: "walk" }, { role: "phone" }], handset: (p) => { p.made = true } }
  const sound = { prefetch: async () => { calls.push("sounds") } }, quests = { load: async () => { calls.push("quests") } }
  let switched = 0
  const variants = [() => { switched++; return () => { switched-- } }]
  const shown = []
  const out = await warmUp({ app, transit, crowd, sound, quests, variants, show: (phase, k) => shown.push([phase, k]) })
  assert.deepEqual(calls.sort(), ["quests", "sounds"])
  assert.equal(transit.pool.true.length, ON_ROAD); assert.equal(transit.pool.false.length, ON_ROAD); assert.equal(built, 3)
  assert.ok([...transit.pool.true, ...transit.pool.false].filter((v) => v.root).every((v) => v.root.enabled === false))
  assert.deepEqual(crowd.list.map((p) => !!p.made), [true, false, true])
  assert.equal(switched, 0, "every variant is undone")
  assert.equal(app.log.filter((l) => l.what === "precompile").length, 2, "the plain view and each variant are compiled")
  assert.equal(out.programs, 4)
  assert.deepEqual([...new Set(shown.map(([p]) => p))], ["shaders", "sounds"])
  for (const phase of ["shaders", "sounds"]) { const ks = shown.filter(([p]) => p === phase).map(([, k]) => k); assert.ok(ks.every((k, i) => k >= (ks[i - 1] ?? 0) && k <= 1), `${phase} only moves forward`); assert.equal(ks.at(-1), 1) }
}

{ // Nothing in play builds an inside again: the phone path that used to free and rebuild rooms is off once all are kept.
  const src = fs.readFileSync(new URL("../dist/city/src/inside.js", import.meta.url), "utf8")
  assert.match(src, /this\.lite && !this\.keep && q\.root/)
  const main = fs.readFileSync(new URL("../dist/city/src/main.js", import.meta.url), "utf8")
  assert.ok(main.indexOf("await warmUp(") < main.indexOf('$("start").disabled = false'), "the start button waits for the warm-up")
}
console.log("city-warmup: ok")
