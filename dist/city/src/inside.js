// Buildings with an inside: builds every room before play (buildAll), shows it only when the player comes
// near, and tells light, sound and people where the player is.
import * as pc from "../lib/playcanvas.min.mjs"
import * as church from "./church.js"
import * as novum from "./novum.js"
import { toMesh } from "./render.js"

export class Interiors {
  constructor({ app, city, shops, world, mats, sight, safe, lite }) {
    Object.assign(this, { app, world, mats, sight, safe, lite, scope: app.graphicsDevice.scope, list: [], mix: 0 })
    this.add(city.buildings.find((b) => b.nr === "141"), church.plan, (b) => church.build(b.windows), (m) => {
      const sun = !safe
      m.room("r-wall", { set: "plaster", metres: 4, sun }); m.room("r-rib", { sun, pattern: "c *= 0.9 + 0.16 * roomHash1(floor(at.xz * 2.2) + floor(at.y * 2.2));" }); m.room("r-flat", { sun }); m.room("r-metal", { sun })
      m.room("r-gold", { sun, pattern: "vec3 r = reflect(view, n); float s = 0.0; for (int i = 0; i < 3; i++) { vec3 l = i == 0 ? vec3(0.35, 0.72, 0.6) : i == 1 ? vec3(-0.8, 0.45, 0.4) : vec3(0.1, 0.2, -0.97); s += pow(saturate(dot(r, l)), 14.0); } c = c * (0.55 + 0.4 * saturate(r.y + 0.4) + 2.6 * s);" })
      m.room("r-stone", { set: "granite", metres: 2.2, sun, pattern: "if (abs(n.y) < 0.6) { float k = seam(at.y / 0.62, 0.012); c *= mix(vec3(1.0), vec3(0.62, 0.58, 0.54), k) * (0.9 + 0.2 * roomHash1(vec2(floor(at.y / 0.62), floor(atan(n.x, n.z) * 1.3)))); }" })
      m.room("r-floor", { set: "slabs", metres: 3.2, turn: 0.06, sun, pattern: "vec2 t = g / vec2(0.92, 0.61); t.x += 0.5 * mod(floor(t.y), 2.0); float j = max(seam(t.x, 0.008), seam(t.y, 0.012)); c *= (0.84 + 0.3 * roomHash1(floor(t))) * mix(vec3(1.0), vec3(0.5, 0.47, 0.44), j);" })
      const pane = (warm) => `vec2 w = vec2(q.x + q.y * 0.62, q.x - q.y * 0.62) / 0.17; float lead = max(seam(w.x, 0.05), seam(w.y, 0.05)); vec3 tint = mix(vec3(0.93, 0.95, 0.9), roomHash1(floor(w) + 3.0) > 0.5 ? vec3(1.0, 0.88, 0.62) : vec3(0.72, 0.88, 0.84), 0.35 + 0.4 * roomHash1(floor(w))); c = tint * (0.8 + 0.4 * roomHash1(floor(w) * 1.7)) * ${warm ? "vec3(1.75, 1.6, 1.36)" : "vec3(0.95, 1.04, 1.14)"} * mix(1.0, 0.05, lead);`
      m.room("r-glass", { pattern: pane(false) }); m.room("r-glass-sun", { pattern: pane(true) })
      m.room("glow-flame", { pattern: "c = vec3(6.5, 3.9, 1.4);" }); m.room("glow-crystal", { pattern: "c = vec3(0.5, 0.5, 0.52) + 2.6 * pow(roomHash1(floor(at.xz * 70.0) + floor(view.xy * 14.0)), 6.0);" })
      m.printed("r-picture", church.pictures(lite ? 0.5 : 1), { vertex: 3 })
    })
    if (shops) { let set; this.add(city.buildings.find((b) => b.id === 82412536), (r) => novum.plan(r, shops), (b, room) => novum.build(room.tenants, set.uv, lite), (m, room) => { set = novum.boards(room.tenants, lite ? 0.5 : 1); room.signUV = set.uv; novum.materials(m, set.canvas) }) }
  }
  add(b, plan, build, materials) {
    if (!b) return
    const room = this.world.addRoom(plan(b.r), b); b.hollow = true
    const q = { b, room, build, materials, root: null, items: [], veil: null }; this.list.push(q)
    // What the open door shows as long as the inside is not there: the dim hall behind it.
    if (room.veil) {
      const { a, b: c, y0, y1, tone } = room.veil, mesh = new pc.Mesh(this.app.graphicsDevice), m = new pc.StandardMaterial(); m.diffuse.set(0, 0, 0); m.specular.set(0, 0, 0); m.emissive.set(...tone); m.useLighting = m.useSkybox = false; m.cull = pc.CULLFACE_NONE; m.update()
      mesh.setPositions([a[0], y0, a[1], c[0], y0, c[1], c[0], y1, c[1], a[0], y1, a[1]]); mesh.setNormals([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]); mesh.setIndices([0, 1, 2, 0, 2, 3]); mesh.update()
      q.veil = new pc.Entity("veil"); q.veil.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, m)], castShadows: false, receiveShadows: false }); this.app.root.addChild(q.veil)
    }
  }
  prepare(q) {
    if (!q.prepared) { q.materials(this.mats, q.room); q.prepared = true }
  }
  prefetch(q) {
    if (q.failed || q.worker || q.parts || typeof Worker === "undefined") return
    this.prepare(q)
    let settle
    q.fetched = new Promise((ok) => { settle = ok })
    const fail = () => { q.worker?.terminate(); q.worker = null; q.failed = true; settle() }
    try {
      const worker = q.worker = new Worker(new URL("./interior-worker.js", import.meta.url), { type: "module" })
      worker.onerror = fail
      worker.onmessage = ({ data }) => {
        worker.terminate()
        if (q.worker === worker) { q.worker = null; q.parts = data }
        settle()
      }
      worker.postMessage(q.room.tenants ? { tenants: q.room.tenants, uv: q.room.signUV, lite: this.lite } : { windows: q.b.windows })
    } catch { fail() }
  }
  // Every inside is built behind the main menu and kept, also on phones and tablets, so that nothing is built while
  // playing: the shapes in a worker, the upload a few milliseconds per frame so that the menu stays responsive.
  // shortcut: a phone or tablet whose last visit the browser ended (safe level, device.js watchdog) keeps the old,
  // smaller set: only the inside next to `at` (the spawn) now, the others built near their door and freed 68 m away.
  async buildAll(at) {
    this.keep = !(this.lite && this.safe)
    const frame = () => new Promise((ok) => requestAnimationFrame(ok))
    await Promise.all(this.list.filter((q) => this.keep || !at || q.room.near(at.x, at.z, 42)).map(async (q) => {
      this.prefetch(q); await q.fetched
      do this.make(q, performance.now() + 6); while (q.parts && (await frame(), true))
    }))
  }
  // Upload a little at a time behind the closed doorway. First load and
  // teleports must still be able to finish the interior synchronously.
  make(q, deadline = Infinity) {
    this.prepare(q)
    if (!q.root) {
      q.worker?.terminate(); q.worker = null
      q.parts ??= q.build(q.b, q.room).entries()
      q.root = new pc.Entity(`inside ${q.room.id}`); q.root.enabled = false; this.app.root.addChild(q.root)
    }
    while (q.parts.length) {
      const { material, mesh } = q.parts.pop()
      const e = new pc.Entity(material), mi = new pc.MeshInstance(toMesh(this.app.graphicsDevice, mesh), this.mats.get(material)), sun = q.room.tone === "church" && !this.safe
      e.addComponent("render", { meshInstances: [mi], castShadows: sun && (material === "r-stone" || material === "r-flat"), receiveShadows: sun }); q.root.addChild(e); q.items.push(this.sight.watch(mi, { still: false }))
      if (performance.now() >= deadline && q.parts.length) return
    }
    q.parts = null
  }
  // Called once per frame; returns the room the player is in.
  update(dt, hero) {
    const here = hero.riding || hero.aboard ? null : this.world.rooms.find((r) => !r.open && r.view(hero.x, hero.z, hero.level)) || null
    for (const q of this.list) {
      const near = q.room.near(hero.x, hero.z, this.lite ? 14 : 30)
      if (near && (!q.root || q.parts)) this.make(q)
      else if (!near && q.parts) this.make(q, performance.now() + 1.25)
      else if (!q.root && q.room.near(hero.x, hero.z, this.lite ? 52 : 75)) this.prefetch(q)
      if (q.root && q.root.enabled !== near) q.root.enabled = near
      if (q.veil && q.veil.enabled === near) q.veil.enabled = !near
      // Phones give the memory back once the player has gone for good.
      if (this.lite && !this.keep && q.root && !q.room.near(hero.x, hero.z, 68)) { this.sight.forget(q.items); const old = q.items.map((i) => (i.mi || i.item || i).mesh); for (const m of old) for (const v of [m.vertexBuffer, ...m.indexBuffer]) if (v) v.storage = { byteLength: v.numBytes || v.numIndices * (v.format === pc.INDEXFORMAT_UINT32 ? 4 : 2) } // so that the engine counts what it frees
        q.items = []; q.parts = null; q.root.destroy(); q.root = null }
    }
    this.mix += ((here ? 1 : 0) - this.mix) * (1 - Math.exp(-dt * 3)); if (here) this.last = here
    this.scope.resolve("uWithin").setValue(this.mix); this.scope.resolve("uWithinSun").setValue(this.mix)
    const g = this.last?.glow || [0, 0, 0, 0]; this.scope.resolve("uRoomGlow").setValue([g[0], g[1], g[2], this.last ? 1 : 0])
    return here
  }
}
