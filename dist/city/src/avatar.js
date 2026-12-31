// A person on screen: skinned model, animation rig, face, and the bicycle.
import * as pc from "../lib/playcanvas.min.mjs"
import { fit, take } from "./device.js"
import { Rig, qaxis, qmul, qrot, qnlerp, wrap } from "./rig.js"

const load = (app, url) => take(() => new Promise((ok, no) => app.assets.loadFromUrl(fit(url), "container", (e, a) => (e ? no(new Error(`${url}: ${e}`)) : (a.resource.textures?.forEach((t) => t.resource?.setReleaseSourceAfterUpload()), ok(a.resource))))))
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10)

const BALD = new Set(["m13", "m14", "m16", "m17"]) // no separate hair mesh
export class Cast {
  constructor(app, materials, clips, height) { Object.assign(this, { app, materials, clips, height, models: new Map() }) }
  async load(name, hero = false) {
    const model = await load(this.app, `./assets/people/${name}.glb`), mats = await this.materials.person("./assets/people", name, hero, !BALD.has(name))
    this.models.set(name, { model, mats })
  }
  create(name, options = {}) { return new Avatar(this, name, options) }
}

// Smile (below zero the corners drop), brows, narrowed eyes, open mouth, heavy lids.
const FEELINGS = {
  calm: [0.35, 0.12, 0.12, 0, 0], joy: [2.3, 0.3, 0.75, 0.2, 0], laugh: [2.7, 0.3, 1.2, 0.75, 0], sad: [-0.8, 0.5, 0.06, 0, 0.24], sigh: [-0.3, 0.3, 0.05, 0.04, 0.3],
  angry: [-0.7, -0.5, 0.5, 0.1, 0], fear: [-0.12, 0.85, -0.22, 0.12, 0], surprise: [0.12, 0.95, -0.25, 0.16, 0], tender: [1.3, 0.36, 0.22, 0, 0.06], shy: [1.2, 0.3, 0.2, 0, 0.14],
}
export class Avatar {
  constructor(cast, name, { seed = 1, size = 1, tone = null, vary = 0 } = {}) {
    const { model, mats } = cast.models.get(name), female = name[0] === "f"
    this.entity = model.instantiateRenderEntity({ castShadows: true, receiveShadows: true })
    this.entity.name = name
    this.meshes = this.entity.findComponents("render").flatMap((r) => r.meshInstances)
    for (const mi of this.meshes) { const part = mi.material.name; mi.part = part; mi.material = mats[part] || mats.body }
    // One box around the pelvis instead of one built from 80 bone boxes per mesh, cameras and shadows. A set box also
    // lets the engine skin only the people that are drawn.
    this.box = new pc.BoundingBox(new pc.Vec3(0, -1e4, 0), new pc.Vec3(1.1, 1.3, 1.1))
    for (const mi of this.meshes) { mi.setCustomAabb(this.box); mi._updateAabbFunc = (aabb) => { aabb.copy(this.box); return aabb } }
    this.sights = cast.app.sight && this.meshes.map((mi) => cast.app.sight.watch(mi, { still: false, shade: 1 }))
    // People far away get a new pose only every few frames. In between their bone palette is the same, so it is not
    // rebuilt and uploaded again for every mesh in every frame.
    this.posed = 0
    for (const mi of this.meshes) {
      const s = mi.skinInstance; if (!s) continue
      const build = s.updateMatrixPalette.bind(s); let done = -1
      s.updateMatrixPalette = (node, frame) => { if (done === this.posed) return; done = this.posed; build(node, frame) }
    }
    this.bones = {}
    const offsets = {}, parents = {}
    const visit = (e, parent) => {
      const p = e.getLocalPosition()
      offsets[e.name] = [p.x * size, p.y * size, p.z * size]
      if (parent) parents[e.name] = parent.name
      if (e.name.startsWith("Bip01")) this.bones[e.name] = e
      for (const c of e.children) if (c instanceof pc.Entity) visit(c, e)
    }
    visit(this.entity, null)
    this.rig = new Rig(cast.clips, offsets, parents, { set: female ? "f" : "m", seed, height: cast.height, vary })
    // Everything above the pelvis becomes identity: the rig works in world space.
    for (let e = this.bones["Bip01 Pelvis"].parent; e; e = e === this.entity ? null : e.parent) { e.setLocalPosition(0, 0, 0); e.setLocalRotation(0, 0, 0, 1); e.setLocalScale(1, 1, 1) }
    // Taller and shorter people: the skeleton scales from the pelvis, the rig already works with scaled bones.
    this.bones["Bip01 Pelvis"].setLocalScale(size, size, size)
    if (tone) for (const mi of this.meshes) if (mi.part === "body") mi.setParameter("uTone", tone)
    this.morphs = this.meshes.map((m) => m.morphInstance).filter(Boolean)
    this.time = seed * 1.7
    this.blinkAt = 1 + seed
    this.saccade = { at: 0, yaw: 0, pitch: 0 }
    this.now = {}
    this.mix = 1
    cast.app.root.addChild(this.entity)
  }
  show(on) { this.shown = on; this.enable() }
  // Behind houses and beyond the reach of their shadows people are neither drawn nor cast anything: the engine then
  // skips them whole, bones included.
  away(on) { this.gone = on; this.enable() }
  enable() { const on = this.shown !== false && !this.gone; if (this.entity.enabled !== on) this.entity.enabled = on }
  // Behind houses nothing of a person is drawn; their shadow stays.
  cover(on) { if (this.sights) for (const s of this.sights) s.hidden = on }
  shadows(on) { for (const m of this.meshes) m.castShadow = on }
  hideHead(on) { for (const m of this.meshes) if (m.part !== "body") m.visible = !on }
  morph(name, v) { for (const m of this.morphs) { try { m.setWeight(name, v) } catch { /* this face has no such shape */ } } }
  // Blend from the pose on screen to whatever comes next, for getting on and off the bicycle.
  crossfade(seconds) { this.from = { ...this.now }; this.fromRoot = this.root; this.mix = 0; this.mixTime = seconds; this.fromBase = this.lastBase }
  update(dt, body, close = true) {
    this.time += dt
    this.rig.update(dt, body)
    if (this.mix < 1) this.mix = Math.min(1, this.mix + dt / this.mixTime)
    const k = ease(this.mix), base = [body.x, body.y || 0, body.z], inv = qaxis(0, 1, 0, -body.yaw), turn = qaxis(0, 1, 0, body.yaw)
    // Getting on or off moves the point the pose is measured from (beside the bicycle, on it): keep the body where it was.
    if (this.fromBase && this.fromRoot) {
      const o = this.fromBase, w = qrot(qaxis(0, 1, 0, o.yaw), this.fromRoot.p).map((v, i) => v + o.p[i] - base[i])
      if (Math.hypot(w[0], w[2]) < 2.5) this.fromRoot = { p: qrot(inv, w), q: qmul(inv, qmul(qaxis(0, 1, 0, o.yaw), this.fromRoot.q)) }
    }
    this.fromBase = null; this.lastBase = { p: base, yaw: body.yaw }
    this.rig.locals((name, q, p) => {
      if (p) {
        let rel = qrot(inv, [p[0] - base[0], p[1] - base[1], p[2] - base[2]]), rq = qmul(inv, q)
        if (k < 1 && this.fromRoot) { rel = rel.map((v, i) => this.fromRoot.p[i] + (v - this.fromRoot.p[i]) * k); rel[1] += Math.sin(k * Math.PI) * 0.06; rq = qnlerp(this.fromRoot.q, rq, k) }
        if (this.mix >= 1 || !this.fromRoot) this.root = { p: rel, q: rq }
        q = qmul(turn, rq); p = qrot(turn, rel).map((v, i) => v + base[i])
        this.bones[name].setLocalPosition(p[0], p[1], p[2])
        this.box.center.set(p[0], p[1] + 0.1, p[2])
      } else if (k < 1 && this.from?.[name]) q = qnlerp(this.from[name], q, k)
      if (this.mix >= 1 || !this.from) this.now[name] = q
      this.bones[name].setLocalRotation(q[0], q[1], q[2], q[3])
    })
    this.posed++
    if (close) this.face(body)
  }
  face(body) {
    if (this.time > this.blinkAt + 0.2) this.blinkAt = this.time + (Math.sin(this.time * 91) > 0.82 ? 0.12 : 1.8 + 2.6 * Math.abs(Math.sin(this.time * 37)))
    const b = this.time - this.blinkAt, lid = b < 0 ? 0 : b < 0.07 ? b / 0.07 : Math.max(0, 1 - (b - 0.07) / 0.13)
    this.morph("blinkL", lid); this.morph("blinkR", lid)
    const effort = Math.min(1, (body.effort || 0) * 0.5 + body.speed / 9), want = FEELINGS[this.mood] || (this.happy ? FEELINGS.joy : FEELINGS.calm), f = (this.felt ??= [...FEELINGS.calm])
    want.forEach((v, i) => { f[i] += (v - f[i]) * 0.09 })
    const [glad, brow, squint, open, droop] = f, smile = glad + 0.07 * Math.sin(this.time * 0.23), m = this.mouth
    if (droop > 0.02) { this.morph("blinkL", Math.max(lid, droop)); this.morph("blinkR", Math.max(lid, droop)) }
    this.morph("squintL", squint + effort * 0.18); this.morph("squintR", squint * 0.92 + effort * 0.18)
    this.morph("smileL", smile + (m ? m.wide * 0.25 : 0)); this.morph("smileR", smile * 0.88 + (m ? m.wide * 0.25 : 0))
    this.morph("funnel", m ? m.round * 0.6 : 0); this.morph("pucker", m ? m.round * 0.45 : glad < 0 ? 0.12 : 0)
    this.morph("jaw", m ? m.open * (0.6 + open) : effort * 0.1 * (0.6 + 0.4 * Math.sin(this.time * 2.4)) + open * 0.45)
    // Brows rise with stressed syllables.
    this.beat = (this.beat || 0) + ((m ? m.open : 0) - (this.beat || 0)) * 0.12
    this.morph("browUp", brow + 0.06 * Math.sin(this.time * 0.41) + this.beat * 0.35)
  }
  bone(name) { const p = this.bones[name].getPosition(); return [p.x, p.y, p.z] }
}

// ---- Bicycle. Model space: forward +X, up +Y, right +Z; the frame node carries everything else.
export const PARKED = -0.13
const AXIS = (() => { const l = Math.hypot(0.34, 0.94); return [-0.34 / l, 0.94 / l, 0] })()
const SEAT = [-0.335, 1.005, 0], GRIP = [0.2575, 1.021, 0.2145] /* wrists: the bar lies across the palm */, SOLE = [-0.05, 0.105, 0]
export class BikeModel {
  static async load(app, mats) {
    const model = await load(app, "./assets/bike.glb"), b = new BikeModel()
    b.entity = model.instantiateRenderEntity({ castShadows: true, receiveShadows: true })
    b.node = {}
    for (const n of ["frame", "fork", "front", "rear", "crank", "left", "right", "sprocket"]) { b.node[n] = b.entity.name === n ? b.entity : b.entity.findByName(n); const p = b.node[n].getLocalPosition(); b.node[n].home = [p.x, p.y, p.z] }
    for (const r of b.entity.findComponents("render")) for (const mi of r.meshInstances) { mi.material.useFog = true; mi.material.update() }
    // The alloy mesh contains both the spokes and the rim. Limit rim growth to 2 mm.
    const alloy = new Set()
    for (const wheel of [b.node.front, b.node.rear]) for (const mi of wheel.render?.meshInstances || []) {
      if (mi.material.name === "Alloy") alloy.add(mi.material)
    }
    for (const material of alloy) {
      material.bumpiness = 0.32
      material.gloss = material.glossInvert ? 0.52 : 0.48
      mats.thin(material, 0.0009, 0.002)
    }
    b.root = new pc.Entity("bike")
    b.root.addChild(b.entity)
    app.root.addChild(b.root)
    return b
  }
  update(s, parked = false) {
    // Yaw first, then slope, then lean about the ground line.
    this.q = qmul(qmul(qaxis(0, 1, 0, s.yaw - Math.PI / 2), qaxis(0, 0, 1, s.pitch || 0)), qaxis(1, 0, 0, parked ? PARKED : s.lean))
    this.p = [s.x, s.y, s.z]; this.yaw = s.yaw
    this.root.setLocalPosition(...this.p); this.root.setLocalRotation(...this.q)
    const set = (n, q) => this.node[n].setLocalRotation(...q)
    this.fork = qaxis(...AXIS, parked ? 0.35 : -s.steer)
    set("fork", this.fork); set("front", qaxis(0, 0, 1, -s.spin)); set("rear", qaxis(0, 0, 1, -s.spin)); set("sprocket", qaxis(0, 0, 1, -s.crank * 2.2)); set("crank", qaxis(0, 0, 1, -s.crank))
    this.tilt = [0.1, 0.1].map((v, k) => v - 0.24 * Math.cos(s.crank + (k ? 0 : Math.PI) - 0.5))
    set("left", qaxis(0, 0, 1, s.crank - this.tilt[0])); set("right", qaxis(0, 0, 1, s.crank - this.tilt[1]))
  }
  world(p) { const f = this.node.frame.home, v = qrot(this.q, [p[0] + f[0], p[1] + f[1], p[2] + f[2]]); return v.map((x, i) => x + this.p[i]) }
  raw(p) { return qrot(this.q, p).map((x, i) => x + this.p[i]) }
  // Points on the ground plane beside the bicycle: forward, up, right.
  flat(p) { const q = qaxis(0, 1, 0, this.yaw - Math.PI / 2), v = qrot(q, p); return [v[0] + this.p[0], v[1] + this.p[1], v[2] + this.p[2]] }
  boarding(r, u) {
    return Object.assign(r, { mount: u, beside: this.flat([-0.02, 0.93, -0.44]), astride: this.flat([-0.16, 0.95, -0.12]), start: this.flat([-0.02, 0.085, -0.36]), over: [this.flat([-0.6, 0.42, -0.42]), this.flat([-0.92, 1.02, -0.12]), this.flat([-0.66, 0.92, 0.32]), this.flat([-0.2, 0.42, 0.3])] })
  }
  // Contact points for the rider.
  ride(s, look) {
    const F = this.node.fork.home, C = this.node.crank.home, spin = qaxis(0, 0, 1, -s.crank)
    const grips = [-1, 1].map((side) => { const g = qrot(this.fork, [GRIP[0] - F[0], GRIP[1] - F[1], GRIP[2] * side - F[2]]); return this.world([g[0] + F[0], g[1] + F[1], g[2] + F[2]]) })
    const pedals = ["left", "right"].map((n, k) => { const h = qrot(spin, this.node[n].home), a = qrot(qaxis(0, 0, 1, -this.tilt[k]), SOLE); return this.world([C[0] + h[0] + a[0], C[1] + h[1] + a[1], C[2] + h[2] + (k ? 0.035 : -0.035)]) })
    const face = qmul(this.q, qaxis(0, 1, 0, Math.PI / 2)), bob = 0.006 * s.effort * Math.sin(s.crank * 2)
    return { seat: this.raw([SEAT[0], SEAT[1] + bob, SEAT[2]]), q: face, bend: 0.17 + 0.09 * s.effort, steer: -s.steer, look, lean: s.lean, pedals, grips, foot: this.tilt, down: s.down || 0, ground: this.flat([-0.14, 0.085, -0.34]), hands: qmul(face, qaxis(0, 1, 0, -s.steer)) }
  }
}
