// Trolleybuses and buses on Hlavná: real lines and real stops. How they move is in drive.js, what they look like in coach.js.
import * as pc from "../lib/playcanvas.min.mjs"
import { AXLE, DOOR, WHEEL, front, rear, leaf, wheel, fold, TEXT } from "./coach.js"
import { toMesh } from "./render.js"
import { wrap } from "./rig.js"
import { Lane, Drive } from "./drive.js"
import { terminus } from "./ride.js"

const { hypot, atan2, sin, cos, max, min, abs, sqrt, sign, PI, exp } = Math
// Lines that really use the main street, by the way they leave it in the north, with their final stops.
const LINES = {
  "north-west": [["4", "Sídlisko III"], ["8", "Sídlisko III"], ["38", "Sídlisko III"], ["2", "Obrancov mieru"]], "north-east": [["1", "Šebastová"], ["7", "Budovateľská"]],
  "south-west": [["4", "Pod Šalgovíkom"], ["8", "Sibírska"], ["2", "Budovateľská"]], "south-east": [["1", "Solivar"], ["7", "Širpo"]],
}
const BUSES = { "north-west": [["32", "Sibírska"], ["45", "Veľký Šariš"], ["11", "Rúrky"]], "north-east": [["28", "Ľubotice"], ["41", "Surdok"]], "south-west": [["11", "Solivar"], ["39", "Švábska"], ["45", "Delňa"]], "south-east": [["28", "Delňa"], ["17", "Širpo"]] }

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
    for (const l of Object.values(this.lanes)) l.end = terminus(l, world)
    const p = (o) => mats.plain(o), inside = p({ gloss: 0.35 })
    this.look = { coach: p({ gloss: 0.88 }), gloss: p({ gloss: 0.93 }), inside, chrome: p({ gloss: 0.9, metalness: 0.9 }), rubber: p({ gloss: 0.3 }), light: p({ gloss: 0.3, emissive: [0.55, 0.52, 0.45] }), head: p({ gloss: 0.9, emissive: [1.1, 1.05, 0.95] }), lamp: p({ gloss: 0.85, emissive: [0.12, 0.05, 0.01] }) }
    // The street is mirrored in clean paint and glass.
    for (const k of ["coach", "gloss"]) { this.look[k].reflectivity = k === "coach" ? 0.8 : 1.1; this.look[k].update() }
    const pane = (this.look.pane = p({ gloss: 0.97 })); pane.opacity = 0.8; pane.blendType = pc.BLEND_NORMAL; pane.opacityFadesSpecular = false; pane.depthWrite = false; pane.reflectivity = 1.25; pane.update()
    this.pool = { true: [], false: [] }
    const d = app.graphicsDevice, parts = (m) => Object.entries(m).filter(([, g]) => g.index.length).map(([k, g]) => [k, toMesh(d, g)])
    this.shape = { leaf: { 1: parts(leaf(1)), "-1": parts(leaf(-1)) }, wheel: { front: parts(wheel(1)), twin: parts(wheel(1, true)) }, fold: parts(fold()) }
    this.make = { true: () => [front(true), rear()], false: () => [front(false)] }; this.parts = parts
    // Two trolleybuses and a bus wait ready, so that one turning up never costs a visible pause.
    this.pool.true.push(this.build(true), this.build(true)); this.pool.false.push(this.build(false))
    for (const v of [...this.pool.true, ...this.pool.false]) v.root.enabled = false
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
    v.off = 0; v.gone = false; this.count++; this.list.push(v); return v
  }
  retire(v) { v.gone = true; v.root.enabled = false; v.voice?.stop(); v.voice = null; this.pool[v.trolley].push(v); this.list.splice(this.list.indexOf(v), 1) }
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
      const nose = 2.7, reach = 6 + d.v * d.v / 2 + d.v * 1.2, see = (x, z, r, who = null) => { if (hypot(x - d.A[0], z - d.A[1]) > reach + 6) return; for (let k = nose; k < nose + reach; k += 0.8) { const p = d.lane.point(d.s + k), off = hypot(p[0] - x, p[1] - z); if (off < 1.35 + r) { if (k - nose - 1.1 < gap) { gap = k - nose - 1.1; v.before = who } return } } }
      if (!hero.aboard) see(hero.x, hero.z, 0.45); if (!hero.riding && hero.bike) see(hero.bike.x, hero.bike.z, 0.5)
      for (const p of people) if (p.walker && !p.inside && !p.step) see(p.walker.x, p.walker.z, 0.3, p)
      for (const o of this.list) if (o !== v) { const b = o.drive.boxes().pop(); see(b.x - b.s * b.l, b.z - b.c * b.l, 0.9) }
      d.gap = max(0, gap)
      v.blocked = gap < 2.5 && d.v < 0.3 && d.state === "drive" ? v.blocked + dt : 0
      if (v.blocked > 3 && (v.horn -= dt) < 0) { v.horn = 7; this.sound.horn?.([d.A[0], 1.5, d.A[1]]) }
      // Whoever dawdles in front gets out of the way.
      if (v.blocked > 1.5 && v.before) { v.before.shoo = [d.A[0], d.A[1], d.yaw]; v.before.shooed = 2.5 }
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
    put(v.bodies[0], d.view.A, d.view.yaw, d.nod, 1); if (v.long) put(v.bodies[1], d.view.J, d.view.yaw2, d.nod * 0.5, 0.8)
    for (const w of v.wheels) { const [x, z] = d.at(w.x, w.s * 1.225, w.back), yaw = (w.back ? d.view.yaw2 : d.view.yaw) + (w.steer ? d.steer : 0); w.e.setPosition(x, base + WHEEL, z); const q = new pc.Quat().setFromEulerAngles(0, (yaw - PI / 2) * deg + (w.s < 0 ? 180 : 0), 0); w.e.setRotation(q.mul(new pc.Quat().setFromEulerAngles(0, 0, -w.s * ((d.spin * deg) % 360)))) }
    // Doors swing out a hand's breadth first and then slide aside.
    const o = d.open, out = min(1, o * 3.2) * 0.085, slide = max(0, (o - 0.18) / 0.82); const e = slide * slide * (3 - 2 * slide) * DOOR.leaf * 0.97
    for (const q of v.doors) q.e.setLocalPosition(q.x - q.w * e, 0, out)
    if (v.long) {
      const a = d.at(-7.17, 0), b = d.at(-0.53, 0, true), n = v.folds.length, turn = wrap(d.view.yaw2 - d.view.yaw)
      v.folds.forEach((f, i) => { const t = i / (n - 1), y = d.view.yaw + turn * t, bow = sin(t * PI) * abs(turn) * 0.02; f.setPosition(a[0] + (b[0] - a[0]) * t, base + 0.0 - bow, a[1] + (b[1] - a[1]) * t); f.setEulerAngles(0, (y - PI / 2) * deg, 0) })
      this.reach(v, base)
    }
    const on = d.a < -0.25 || d.v < 0.05 ? 1 : 0; if (v.bright !== on) { v.bright = on; v.own.brake.emissive.set(on ? 3.2 : 0.18, on ? 0.12 : 0.01, on ? 0.08 : 0.01); v.own.brake.update() }
  }
  // Poles: from their springs on the roof back to the pair of wires over the lane.
  reach(v, base) {
    const d = v.drive, S = 6.15
    for (const p of v.poles) {
      const [x, z] = d.at(-3.55, p.s * 0.3, true), y = base + 3.5, tail = d.view.s - AXLE.joint - 3.55, q = d.lane.point(tail - S * 0.93), n = [-cos(q[2]), sin(q[2])]
      const t = [q[0] + n[0] * p.s * 0.3, 5.72, q[1] + n[1] * p.s * 0.3], D = [t[0] - x, t[1] - y, t[2] - z], l = hypot(...D)
      p.e.setLocalScale(0.055, l, 0.055); p.e.setPosition(x + D[0] / 2, y + D[1] / 2, z + D[2] / 2)
      p.e.setRotation(new pc.Quat().setFromDirections(pc.Vec3.UP, new pc.Vec3(D[0] / l, D[1] / l, D[2] / l)))
    }
  }
}
