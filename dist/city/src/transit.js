// Trolleybuses and buses on Hlavná: real lines, real stops, and the way such a vehicle moves. The front axle follows the
// lane, the axles behind it are dragged along (so the rear cuts corners just as an 18 m vehicle does), acceleration
// comes and goes smoothly, the body nods, leans, and kneels towards the kerb at stops.
import * as pc from "../lib/playcanvas.min.mjs"
import { AXLE, DOOR, WHEEL, front, rear, leaf, wheel, fold, TEXT } from "./coach.js"
import { toMesh } from "./render.js"
import { wrap } from "./rig.js"

const { hypot, atan2, sin, cos, max, min, abs, sqrt, sign, PI, exp } = Math
// Lines that really use the main street, by the way they leave it in the north, with their final stops.
const LINES = {
  "north-west": [["4", "Sídlisko III"], ["8", "Sídlisko III"], ["38", "Sídlisko III"], ["2", "Obrancov mieru"]], "north-east": [["1", "Šebastová"], ["7", "Budovateľská"]],
  "south-west": [["4", "Pod Šalgovíkom"], ["8", "Sibírska"], ["2", "Budovateľská"]], "south-east": [["1", "Solivar"], ["7", "Širpo"]],
}
const BUSES = { "north-west": [["32", "Sibírska"], ["45", "Veľký Šariš"], ["11", "Rúrky"]], "north-east": [["28", "Ľubotice"], ["41", "Surdok"]], "south-west": [["11", "Solivar"], ["39", "Švábska"], ["45", "Delňa"]], "south-east": [["28", "Delňa"], ["17", "Širpo"]] }
const LIMIT = 10.2, GAIN = 1.15, BRAKE = 1.05, JERK = 0.95

// The lane as a curve measured in metres. No engine here, so tests can drive on it.
export class Lane {
  constructor({ p, stops }) {
    this.p = p; this.stops = stops; this.at = [0]
    for (let i = 1; i < p.length; i++) this.at.push(this.at[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
    this.length = this.at[this.at.length - 1]
    const yaw = p.map((q, i) => { const a = p[max(0, i - 1)], b = p[min(p.length - 1, i + 1)]; return atan2(b[0] - a[0], b[1] - a[1]) })
    this.yaw = yaw; this.bend = yaw.map((_, i) => { let k = 0; for (let j = max(1, i - 2); j <= min(p.length - 1, i + 2); j++) k = max(k, abs(wrap(yaw[j] - yaw[j - 1])) / max(0.5, this.at[j] - this.at[j - 1])); return k })
  }
  index(s) { let lo = 0, hi = this.at.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.at[m] <= s) lo = m; else hi = m - 1 } return lo }
  point(s) { const i = this.index(max(0, min(this.length, s))), t = (s - this.at[i]) / (this.at[i + 1] - this.at[i]), a = this.p[i], b = this.p[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, this.yaw[i] + wrap(this.yaw[i + 1] - this.yaw[i]) * max(0, min(1, t))] }
  curve(s) { return this.bend[this.index(max(0, min(this.length, s)))] }
}
// How the vehicle drives. Pure state, stepped at a fixed rate.
export class Drive {
  constructor(lane, long, s = 0) {
    Object.assign(this, { lane, long, s, v: LIMIT * 0.8, a: 0, rest: 0, spin: 0, nod: 0, nodV: 0, roll: 0, rollV: 0, kneel: 0, open: 0, wait: 0, stop: 0, state: "drive", gap: 1e9 })
    while (lane.stops[this.stop] && lane.stops[this.stop][0] < s + 20) this.stop++
    const A = lane.point(s); this.A = [A[0], A[1]]; const B = lane.point(s - AXLE.wheelbase), J = lane.point(s - AXLE.joint - AXLE.trailer)
    this.yaw = atan2(this.A[0] - B[0], this.A[1] - B[1]); this.J = this.joint(); this.C = [J[0], J[1]]; this.yaw2 = atan2(this.J[0] - J[0], this.J[1] - J[1]); this.steer = 0
  }
  joint() { return [this.A[0] - sin(this.yaw) * AXLE.joint, this.A[1] - cos(this.yaw) * AXLE.joint] }
  // The door in front meets the head of the platform.
  get next() { const q = this.lane.stops[this.stop]; return q ? q[0] + 1.2 - this.s : 1e9 }
  update(dt) { this.rest += min(dt, 0.25); while (this.rest >= 1 / 60) { this.rest -= 1 / 60; this.tick(1 / 60) } }
  tick(dt) {
    const L = this.lane
    let want = LIMIT
    for (let d = 0; d < 46; d += 3) { const k = L.curve(this.s + d); if (k > 0.004) want = min(want, sqrt(sqrt(1.15 / k) ** 2 + 2 * BRAKE * 0.8 * max(0, d - 2))) }
    const halt = min(this.next, this.gap)
    if (halt < 90) want = min(want, halt < 0.15 ? 0 : sqrt(2 * (halt === this.gap && halt < 12 ? 1.9 : BRAKE * 0.82) * max(0, halt - 0.1)))
    if (this.state !== "drive") want = 0
    // Smooth pedals: the acceleration itself may only change so fast, unless somebody steps into the road.
    const hard = this.gap < max(3, this.v * this.v / 3.4), pull = max(hard ? -5.2 : -BRAKE * 1.35, min(GAIN * (1 - this.v / 17), (want - this.v) * 1.6)), j = (hard ? 14 : JERK * (this.v < 1.2 && pull < 0 ? 2.6 : 1.25)) * dt
    this.a += max(-j, min(j, pull - this.a))
    const v = this.v; this.v = max(0, this.v + this.a * dt)
    if (!this.v) this.a = max(0, this.a)
    const real = (this.v - v) / dt, step = this.v * dt
    this.s += step; this.spin += step / WHEEL
    // Kinematics of the axles that are dragged along.
    const A = L.point(this.s), old = this.yaw, B = [this.A[0] - sin(this.yaw) * AXLE.wheelbase, this.A[1] - cos(this.yaw) * AXLE.wheelbase]
    this.A = [A[0], A[1]]; if (step) this.yaw = atan2(A[0] - B[0], A[1] - B[1])
    this.steer += (wrap(A[2] - this.yaw) - this.steer) * min(1, dt * 6)
    this.J = this.joint(); if (step) this.yaw2 = atan2(this.J[0] - this.C[0], this.J[1] - this.C[1])
    this.C = [this.J[0] - sin(this.yaw2) * AXLE.trailer, this.J[1] - cos(this.yaw2) * AXLE.trailer]
    this.turn = wrap(this.yaw - old) / dt
    // Air springs: about 1.1 Hz with moderate damping.
    const w = 7.2, z = 0.42
    this.nodV += (-w * w * (this.nod - real * 0.0062) - 2 * z * w * this.nodV) * dt; this.nod += this.nodV * dt
    this.rollV += (-w * w * (this.roll - this.v * this.turn * 0.017) - 2 * z * w * this.rollV) * dt; this.roll += this.rollV * dt
    this.wait += dt
    const go = (state) => { this.state = state; this.wait = 0; this.event = state }
    if (this.state === "drive") { if (this.next < 0.5 && this.v < 0.04) go("kneel") }
    else if (this.state === "kneel") { this.kneel = min(1, this.kneel + dt / 1.5); if (this.wait > 1.1) go("open") }
    else if (this.state === "open") { this.open = min(1, this.open + dt / 1.5); if (this.wait > this.dwell) go("warn") }
    else if (this.state === "warn") { if (this.wait > 1.4) go("close") }
    else if (this.state === "close") { this.open = max(0, this.open - dt / 1.7); if (!this.open) go("rise") }
    else if (this.state === "rise") { this.kneel = max(0, this.kneel - dt / 1.3); if (this.wait > 1.2) { this.stop++; go("drive") } }
  }
  dwell = 9
  // World position of a point in one of the two bodies: x forward, z right.
  place(x, z, back = false) { const [o, y] = back ? [this.J, this.yaw2] : [this.A, this.yaw]; return [o[0] + sin(y) * x - cos(y) * z, o[1] + cos(y) * x + sin(y) * z] }
  boxes() { const f = (o, y, a, b) => ({ x: o[0] + (sin(y) * (a + b)) / 2, z: o[1] + (cos(y) * (a + b)) / 2, s: sin(y), c: cos(y), l: (a - b) / 2, w: 1.27 }); return this.long ? [f(this.A, this.yaw, 2.7, -7.2), f(this.J, this.yaw2, 0.5, -7.6)] : [f(this.A, this.yaw, 2.7, -9.3)] }
}

function sheet(line, goal, number, trolley) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512
  const g = c.getContext("2d"), row = (n) => TEXT[n][0] * 512
  const led = (x, y, w, h, words, size) => {
    g.fillStyle = "#070707"; g.fillRect(x, y, w, h); g.fillStyle = "#ffab2e"; g.textBaseline = "middle"
    let at = x + 14; for (const [t, k, room] of words) { g.font = `bold ${size * k}px "Arial Narrow", Arial, sans-serif`; g.fillText(t, at, y + h / 2 + 4, room); at += min(room, g.measureText(t).width) + 34 }
    // Rows and columns of lamps.
    g.fillStyle = "rgba(0,0,0,.55)"; for (let i = x; i < x + w; i += 4) g.fillRect(i, y, 1.3, h); for (let j = y; j < y + h; j += 4) g.fillRect(x, j, w, 1.3)
  }
  led(0, row("front"), 1024, 128, [[line, 1, 190], [goal.toUpperCase(), 0.86, 760]], 118); led(0, row("side"), 1024, 128, [[line, 1, 190], [goal.toUpperCase(), 0.8, 760]], 112); led(0, row("back"), 0.28 * 1024, 128, [[line, 1, 240]], 118)
  const box = (n, paint) => { const [t, , w, u = 0] = TEXT[n]; g.save(); g.translate(u * 1024, t * 512); g.beginPath(); g.rect(0, 0, w * 1024, 128); g.clip(); paint(w * 1024); g.restore() }
  box("number", (w) => { g.fillStyle = "#1a1113"; g.fillRect(0, 0, w, 128); g.fillStyle = "#f2c21c"; g.font = "bold 112px Georgia, serif"; g.textAlign = "center"; g.fillText(number, w / 2 + 14, 70); g.save(); g.translate(26, 64); g.rotate(-PI / 2); g.font = "bold 30px Arial"; g.fillText("DPMP", 0, 4); g.restore(); g.textAlign = "left" })
  box("label", (w) => { g.fillStyle = "#f4f4ee"; g.fillRect(0, 0, w, 128); g.strokeStyle = "#333"; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, 122); g.fillStyle = "#222"; g.font = "bold 34px Arial"; g.fillText("DOPRAVNÝ PODNIK", 20, 34); g.fillText("MESTA PREŠOV", 20, 70); g.font = "24px Arial"; g.fillText("akciová spoločnosť", 20, 104) })
  box("plate", (w) => { g.fillStyle = "#fafafa"; g.fillRect(0, 0, w, 128); g.fillStyle = "#1b3fa0"; g.fillRect(0, 0, 40, 128); g.fillStyle = "#111"; g.font = "bold 96px Arial"; g.fillText("PO " + number + "MH", 56, 70, w - 70) })
  box("signs", (w) => { g.fillStyle = "#d0312a"; g.fillRect(0, 0, w, 128); for (let k = 0; k < 3; k++) { const x = 70 + k * 136; g.fillStyle = "#fff"; g.beginPath(); g.arc(x, 64, 60, 0, 7); g.fill(); g.fillStyle = "#1d4fb8"; g.beginPath(); g.arc(x, 64, 55, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineWidth = 9; g.beginPath(); g.arc(x - (k === 2 ? 10 : 2), 30, k === 2 ? 0 : 8, 0, 7); g.fill(); g.beginPath(); if (k === 0) { g.moveTo(x - 4, 42); g.lineTo(x - 4, 68); g.lineTo(x + 18, 68); g.lineTo(x + 26, 90); g.moveTo(x + 14, 86); g.arc(x - 4, 80, 20, 0.3, 4.4) } else if (k === 1) { g.moveTo(x, 42); g.lineTo(x, 70); g.lineTo(x - 12, 100); g.moveTo(x, 70); g.lineTo(x + 12, 100); g.moveTo(x, 50); g.lineTo(x + 22, 66); g.lineTo(x + 28, 100) } else { g.arc(x - 4, 60, 24, PI, 0); g.lineTo(x - 28, 60); g.moveTo(x + 20, 60); g.lineTo(x + 32, 46); g.moveTo(x - 10, 92); g.arc(x - 16, 92, 6, 0, 7); g.moveTo(x + 18, 92); g.arc(x + 12, 92, 6, 0, 7) } g.stroke() } })
  void trolley
  return c
}

export class Transit {
  constructor(app, mats, city, world, sound) {
    Object.assign(this, { app, world, sound, list: [], wait: 6, count: 0, mats, wires: [] })
    this.lanes = Object.fromEntries(Object.entries(city.transit).map(([k, v]) => [k, new Lane(v)]))
    const p = (o) => mats.plain(o), inside = p({ gloss: 0.35 })
    this.look = { coach: p({ gloss: 0.88 }), gloss: p({ gloss: 0.93 }), inside, chrome: p({ gloss: 0.9, metalness: 0.9 }), rubber: p({ gloss: 0.3 }), light: p({ gloss: 0.3, emissive: [0.55, 0.52, 0.45] }), head: p({ gloss: 0.9, emissive: [1.1, 1.05, 0.95] }), lamp: p({ gloss: 0.85, emissive: [0.12, 0.05, 0.01] }) }
    // The street is mirrored in clean paint and glass.
    for (const k of ["coach", "gloss"]) { this.look[k].reflectivity = k === "coach" ? 0.8 : 1.1; this.look[k].update() }
    const pane = (this.look.pane = p({ gloss: 0.97 })); pane.opacity = 0.8; pane.blendType = pc.BLEND_NORMAL; pane.opacityFadesSpecular = false; pane.depthWrite = false; pane.reflectivity = 1.25; pane.update()
    this.pool = { true: [], false: [] }
    const d = app.graphicsDevice, parts = (m) => Object.entries(m).filter(([, g]) => g.index.length).map(([k, g]) => [k, toMesh(d, g)])
    this.shape = { leaf: { 1: parts(leaf(1)), "-1": parts(leaf(-1)) }, wheel: { front: parts(wheel(1)), twin: parts(wheel(1, true)) }, fold: parts(fold()) }
    this.make = { true: () => [front(true), rear()], false: () => [front(false)] }; this.parts = parts
  }
  node(parent, parts, own) {
    const e = new pc.Entity("coach"); e.addComponent("render", { meshInstances: parts.map(([k, m]) => new pc.MeshInstance(m, own?.[k] || this.look[k])), castShadows: true, receiveShadows: true })
    parent.addChild(e); return e
  }
  build(long) {
    this.bodies ??= {}; const shape = (this.bodies[long] ??= this.make[long]().map((b) => ({ ...b, parts: this.parts(b.mesh) })))
    const v = { long, root: new pc.Entity("vehicle"), doors: [], wheels: [], own: {} }
    this.app.root.addChild(v.root)
    v.own.brake = this.mats.plain({ gloss: 0.85, emissive: [0.12, 0.01, 0.01] })
    v.map = new pc.Texture(this.app.graphicsDevice, { width: 1024, height: 512, format: pc.PIXELFORMAT_SRGBA8, mipmaps: true, anisotropy: 8, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE })
    for (const k of ["texts", "display"]) { const m = (v.own[k] = this.mats.plain({ gloss: 0.6 })); m.diffuseVertexColor = false; m.diffuseMap = v.map; if (k === "display") { m.emissiveMap = v.map; m.emissive.set(1.5, 1.5, 1.5) } m.update() }
    v.bodies = shape.map((b, i) => {
      const e = this.node(v.root, b.parts, v.own)
      for (const x of b.doors) for (const w of [1, -1]) { const q = this.node(e, this.shape.leaf[w]); v.doors.push({ e: q, x: x - w * DOOR.leaf, w, back: !!i, centre: x }) }
      return e
    })
    const axles = [[0, false, true], [-AXLE.wheelbase, false, false]].concat(long ? [[-AXLE.trailer, true, false]] : [])
    for (const [x, back, steer] of axles) for (const s of [-1, 1]) v.wheels.push({ e: this.node(v.root, this.shape.wheel[steer ? "front" : "twin"]), x, back, steer, s })
    v.folds = long ? Array.from({ length: 15 }, () => this.node(v.root, this.shape.fold)) : []
    if (long) {
      const pole = new pc.StandardMaterial(); pole.diffuse = new pc.Color(0.85, 0.62, 0.05); pole.gloss = 0.6; pole.useFog = true; pole.update()
      v.poles = [-1, 1].map((s) => { const e = new pc.Entity("pole"); e.addComponent("render", { type: "cylinder", castShadows: true }); e.render.material = pole; v.root.addChild(e); return { e, s, at: null } })
    }
    return v
  }
  launch(way, trolley, s = 0) {
    const lines = (trolley ? LINES : BUSES)[way], [line, goal] = lines[this.count % lines.length], number = String(trolley ? 805 + (this.count % 6) : 540 + (this.count % 9))
    const v = this.pool[trolley].pop() || this.build(trolley)
    v.map.setSource(sheet(line, goal, number, trolley)); v.root.enabled = true
    Object.assign(v, { drive: new Drive(this.lanes[way], trolley, s), line, goal, way, trolley, number, horn: 0, blocked: 0, voice: this.sound.vehicle?.(trolley) }); v.drive.dwell = 7 + (this.count % 3) * 2
    this.count++; this.list.push(v); return v
  }
  retire(v) { v.root.enabled = false; v.voice?.stop(); v.voice = null; this.pool[v.trolley].push(v); this.list.splice(this.list.indexOf(v), 1) }
  // Is a vehicle about to pass here? Pedestrians wait for it at the kerb.
  coming(x, z) {
    for (const v of this.list) { const d = v.drive; if (d.v < 0.6) continue; for (let k = -6; k < 10 + d.v * 3.2; k += 3) { const p = d.lane.point(d.s + k); if (hypot(p[0] - x, p[1] - z) < 2.9) return true } }
    return false
  }
  // Open doors near a point: { v, x, z, d }.
  door(x, z, reach) {
    let best = null
    for (const v of this.list) if (v.drive.state === "open" && v.drive.open > 0.8) for (const q of v.doors) if (q.w > 0) { const p = v.drive.place(q.centre, 1.75, q.back), d = hypot(p[0] - x, p[1] - z); if (d < reach && (!best || d < best.d)) best = { v, x: p[0], z: p[1], d, q } }
    return best
  }
  update(dt, hero, people) {
    this.wait -= dt
    if (this.wait < 0 && this.list.length < 3) {
      const ways = ["south-west", "north-west", "south-east", "north-east"], way = ways[this.count % 4], trolley = this.count % 3 !== 2
      // The first one is already on its way when the player arrives.
      if (!this.list.some((v) => v.way === way && v.drive.s < 60)) this.launch(way, trolley, this.count ? 14 : 330)
      this.wait = 34 + ((this.count * 17) % 30)
    }
    this.world.movers = []
    for (const v of [...this.list]) {
      const d = v.drive
      // Look along the lane for anyone in the way.
      let gap = 1e9
      const nose = 2.7, reach = 6 + d.v * d.v / 2 + d.v * 1.2, see = (x, z, r) => { if (hypot(x - d.A[0], z - d.A[1]) > reach + 6) return; for (let k = nose; k < nose + reach; k += 0.8) { const p = d.lane.point(d.s + k), off = hypot(p[0] - x, p[1] - z); if (off < 1.35 + r) { gap = min(gap, k - nose - 1.1); return } } }
      see(hero.x, hero.z, 0.45); if (!hero.riding && hero.bike) see(hero.bike.x, hero.bike.z, 0.5)
      for (const p of people) if (p.walker && !p.inside) see(p.walker.x, p.walker.z, 0.3)
      for (const o of this.list) if (o !== v) { const b = o.drive.boxes().pop(); see(b.x - b.s * b.l, b.z - b.c * b.l, 0.9) }
      d.gap = max(0, gap)
      v.blocked = gap < 2.5 && d.v < 0.3 && d.state === "drive" ? v.blocked + dt : 0
      if (v.blocked > 3 && (v.horn -= dt) < 0) { v.horn = 7; this.sound.horn?.([d.A[0], 1.5, d.A[1]]) }
      d.event = null; d.update(dt)
      if (d.event && hypot(d.A[0] - hero.x, d.A[1] - hero.z) < 60) this.sound.door?.(d.event, [d.A[0], 1.4, d.A[1]])
      if (d.s > d.lane.length - 4) { this.retire(v); continue }
      this.pose(v); v.voice?.update([d.A[0], 1.2, d.A[1]], d.v, d.a, d.state)
      this.world.movers.push(...d.boxes())
    }
  }
  pose(v) {
    const d = v.drive, base = this.world.height(d.A[0], d.A[1]) < 0 ? -0.12 : -0.12, deg = 180 / PI, kneel = d.kneel * 0.052
    // Bodies ride on their springs; wheels stay on the road.
    const put = (e, o, yaw, nod, side) => { e.setPosition(o[0], base - d.kneel * 0.034, o[1]); const q = new pc.Quat().setFromEulerAngles(0, (yaw - PI / 2) * deg, 0), r = new pc.Quat().setFromEulerAngles((d.roll * side + kneel) * deg, 0, nod * deg); e.setRotation(q.mul(r)) }
    put(v.bodies[0], d.A, d.yaw, d.nod, 1); if (v.long) put(v.bodies[1], d.J, d.yaw2, d.nod * 0.5, 0.8)
    for (const w of v.wheels) { const [x, z] = d.place(w.x, w.s * 1.225, w.back), yaw = (w.back ? d.yaw2 : d.yaw) + (w.steer ? d.steer : 0); w.e.setPosition(x, base + WHEEL, z); const q = new pc.Quat().setFromEulerAngles(0, (yaw - PI / 2) * deg + (w.s < 0 ? 180 : 0), 0); w.e.setRotation(q.mul(new pc.Quat().setFromEulerAngles(0, 0, -w.s * ((d.spin * deg) % 360)))) }
    // Doors swing out a hand's breadth first and then slide aside.
    const o = d.open, out = min(1, o * 3.2) * 0.085, slide = max(0, (o - 0.18) / 0.82); const e = slide * slide * (3 - 2 * slide) * DOOR.leaf * 0.97
    for (const q of v.doors) q.e.setLocalPosition(q.x - q.w * e, 0, out)
    if (v.long) {
      const a = d.place(-7.17, 0), b = d.place(-0.53, 0, true), n = v.folds.length, turn = wrap(d.yaw2 - d.yaw)
      v.folds.forEach((f, i) => { const t = i / (n - 1), y = d.yaw + turn * t, bow = sin(t * PI) * abs(turn) * 0.02; f.setPosition(a[0] + (b[0] - a[0]) * t, base + 0.0 - bow, a[1] + (b[1] - a[1]) * t); f.setEulerAngles(0, (y - PI / 2) * deg, 0) })
      this.reach(v, base)
    }
    const on = d.a < -0.25 || d.v < 0.05 ? 1 : 0; if (v.bright !== on) { v.bright = on; v.own.brake.emissive.set(on ? 3.2 : 0.18, on ? 0.12 : 0.01, on ? 0.08 : 0.01); v.own.brake.update() }
  }
  // Poles: from their springs on the roof back to the pair of wires over the lane.
  reach(v, base) {
    const d = v.drive, S = 6.15
    for (const p of v.poles) {
      const [x, z] = d.place(-3.55, p.s * 0.3, true), y = base + 3.5, tail = d.s - AXLE.joint - 3.55, q = d.lane.point(tail - S * 0.93), n = [-cos(q[2]), sin(q[2])]
      const t = [q[0] + n[0] * p.s * 0.3, 5.72, q[1] + n[1] * p.s * 0.3], D = [t[0] - x, t[1] - y, t[2] - z], l = hypot(...D)
      p.e.setLocalScale(0.055, l, 0.055); p.e.setPosition(x + D[0] / 2, y + D[1] / 2, z + D[2] / 2)
      p.e.setRotation(new pc.Quat().setFromDirections(pc.Vec3.UP, new pc.Vec3(D[0] / l, D[1] / l, D[2] / l)))
    }
  }
}
