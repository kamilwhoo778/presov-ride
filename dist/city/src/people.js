// The people of the street. Everyone has a name, a voice and something to do: strolling, sitting on a bench,
// walking or chatting in pairs, talking on the phone, jogging, cycling, waiting for the trolleybus and riding it.
// All of them can be spoken to and notice what the player does.
import * as pc from "../lib/playcanvas.min.mjs"
import { onBank } from "./terrain.js"
import { LINE } from "./florian.js"
import { wrap } from "./rig.js"
import { Walker } from "./player.js"
import { Bike } from "./bike.js"
import { BikeModel } from "./avatar.js"
import { Sitting } from "./moves.js"
import { random } from "./geometry.js"
import { Mind } from "./mind.js"

const { hypot, atan2, max, min, abs, sin, cos, exp } = Math
export const SEATS = [-0.48, 0.48]
// Who does what. Pairs come first and always talk about their own things: [conversation, what they do].
const PAIRS = [[0, "chat"], [2, "bench"], [6, "chat"], [7, "pair"], [5, "chat"], [1, "pair"], [4, "bench"], [3, "pair"]]
const SINGLES = [["katka", "phone"], ["tomas", "jog"], ["zuzana", "sit"], ["anna", "stop"], ["peter", "cycle"], ["marek", "stop"], ["jan", "sit"], ["jozef", "phone"], ["maria", "stop"], ["eva", "sit"], ["filip", "jog"], ["katka", "stop"], ["marek", "cycle"], ["stefan", "sit"], ["milan", "stop"], ["simona", "phone"]]
const WALKERS = ["lucia", "stefan", "jana", "filip", "maria", "peter", "simona", "milan", "eva", "jozef", "katka", "jan", "zuzana", "marek", "anna", "tomas"]
// Clothes: a tint and a turn of the hue, skin stays as it is.
const TONES = [[1, 1, 1, 0], [0.62, 0.66, 0.8, 0], [0.92, 0.74, 0.62, 0.35], [0.5, 0.5, 0.52, 0], [0.72, 0.86, 0.7, -0.5], [1.05, 0.95, 0.8, 0.6], [0.75, 0.6, 0.66, -0.9], [0.85, 0.9, 1.05, 1.1]]
const NEAR = 32, GONE = 95

export class Crowd {
  constructor(cast, book, world, city, benches, count, sound, store) {
    Object.assign(this, { world, cast, book, sound, benches: benches.map((b) => ({ ...b, taken: [null, null] })), r: random(19), list: [], time: 0, bark: 4, eye: null, store, memory: JSON.parse(store?.get("people") || "{}") })
    // Where trolleybuses drive, in cells of a metre: the kerbs further out are not modelled, so height alone won't tell.
    this.lanes = new Set()
    for (const t of Object.values(city.transit || {})) for (const [x, z] of t.p) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i * i + j * j < 9) this.lanes.add(Math.round(x + i) * 1e4 + Math.round(z + j))
    // Walkable spots along the promenade and both pavements.
    this.nodes = []
    for (const line of city.axis) for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1])
      for (let d = 0; d < l; d += 6) for (const o of [-9, -3.5, 0, 3.5, 9]) {
        const x = a[0] + ((b[0] - a[0]) * d) / l - ((b[1] - a[1]) / l) * o, z = a[1] + ((b[1] - a[1]) * d) / l + ((b[0] - a[0]) / l) * o
        if (!this.driven(x, z) && !onBank(x, z) && world.free(x, z, 0.7)) this.nodes.push([x, z])
      }
    }
    // Through the town hall and down Floriánova to the gate.
    const lane = [[24, 102.5], [18.2, 105.4], ...LINE, [-159.9, 191.2]]
    for (let i = 0; i < lane.length - 1; i++) {
      const [a, b] = [lane[i], lane[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1])
      for (let d = 0; d < l; d += 5) for (const o of [-1.5, 0.2, 1.6]) { const x = a[0] + ((b[0] - a[0]) * d - (b[1] - a[1]) * o) / l, z = a[1] + ((b[1] - a[1]) * d + (b[0] - a[0]) * o) / l; if (world.inBounds(x, z) && world.free(x, z, 0.5)) this.nodes.push([x, z]) }
    }
    // And beside the streets the trolleybuses take, as far as the last stop.
    const cells = new Set(this.nodes.map(([x, z]) => Math.round(x / 4) * 1e4 + Math.round(z / 4)))
    for (const { p } of Object.values(city.transit || {})) for (let i = 0, d = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]); if (!l) continue
      for (; d < l; d += 6) for (const o of [-14, -10, -6.5, 6.5, 10, 14]) {
        const x = a[0] + ((b[0] - a[0]) * d) / l - ((b[1] - a[1]) / l) * o, z = a[1] + ((b[1] - a[1]) * d) / l + ((b[0] - a[0]) / l) * o, cell = Math.round(x / 4) * 1e4 + Math.round(z / 4)
        if (!cells.has(cell) && !this.driven(x, z) && !onBank(x, z) && world.height(x, z) > -0.05 && world.free(x, z, 0.7)) { cells.add(cell); this.nodes.push([x, z]) }
      }
      d -= l
    }
    this.stops = Object.values(city.transit || {}).flatMap((t) => t.stops.map(([, name, x, z]) => ({ name, x, z })))
    const seen = {}, add = (who, role) => {
      const me = book.people[who], i = this.list.length, n = (seen[who] = (seen[who] ?? -1) + 1), names = book.names[me.voice].map((x) => x[0]), at = names.indexOf(me.name)
      const p = { who, me, role, name: names[(at + n) % names.length], avatar: cast.create(me.model, { seed: 2 + i * 1.7, vary: 1, size: 0.955 + ((i * 7) % 11) * 0.0085, tone: TONES[(n * 3 + (n ? i : 0)) % TONES.length] }), walker: new Walker(world), goal: null, pace: 0.62 + this.r() * 0.3, tick: i * 7, greeted: -99, wait: 0, late: 0, stared: 0 }
      this.list.push(p); return p
    }
    for (const [k, role] of PAIRS) { const chat = book.chats[k], [a, b] = chat.who.map((w) => add(w, role)); a.mate = b; b.mate = a; a.lead = true; a.chat = chat; b.pace = a.pace = 0.55 + this.r() * 0.15 }
    for (const [who, role] of SINGLES) add(who, role)
    for (let i = 0; this.list.length < count; i++) add(WALKERS[i % WALKERS.length], "walk")
    this.settle(this.list[0], 66.5, 109.5, 0, 9)
    // Most are near the start, the rest are spread along the whole street.
    this.list.forEach((p, i) => { if (i > 1) this.settle(p, 58, 100, 6, i % 4 ? 48 : 90) })
  }
  // Places inside a building: nodes [x, z, floor] to walk between and seats.
  addRoom(room) { (this.rooms ??= []).push(room); for (const b of room.benches || []) this.benches.push({ ...b, inn: room, taken: [null, null] }) }
  // Shortly before the player comes in, some of those who are far away or out of sight take their places inside.
  fill(room, hero) {
    const n = room.crowd || 12, away = (p) => hypot(p.walker.x - hero.x, p.walker.z - hero.z), free = this.list.filter((p) => !p.room && !p.inside && !p.step && !p.sitGoal && !["cycle", "stop", "jog"].includes(p.role) && (!p.mate || p.lead) && away(p) > 14 && !(away(p) < 60 && this.sees(p.walker.x, p.walker.z))).sort((a, b) => away(b) - away(a))
    let k = this.list.filter((p) => p.room === room).length; this.blind = true
    for (const p of free) { if (k >= n) break; p.settled = true; this.settle(p, hero.x, hero.z, 0, 200, room); k += p.mate ? 2 : 1 }
    this.blind = false
  }
  clear(ax, az, bx, bz, r = 0.45) { const l = hypot(bx - ax, bz - az), n = Math.ceil(l / 0.8); for (let i = 1; i <= n; i++) if (!this.world.free(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, r)) return false; return true }
  driven(x, z) { return this.world.height(x, z) < 0 || this.lanes.has(Math.round(x) * 1e4 + Math.round(z)) }
  // Share of a way that runs along the carriageway: crossing it is fine, walking on it is not.
  road(ax, az, bx, bz) { let n = 0; for (let i = 1; i < 10; i++) if (this.driven(ax + ((bx - ax) * i) / 10, az + ((bz - az) * i) / 10)) n++; return n > 2 ? n / 9 : 0 }
  // Nobody appears out of thin air in front of the camera.
  sees(x, z) { if (this.blind || !this.eye || this.time < 1) return false; const { p, f } = this.eye, dx = x - p[0], dz = z - p[2]; return (dx * f[0] + dz * f[2]) / (hypot(dx, dz) || 1) / (hypot(f[0], f[2]) || 1) > 0.5 }
  ring(x, z, near, far) { const at = this.within, floor = this.world.level; return (at ? at.nodes : this.nodes).filter((n) => { if (at && (n[2] || 0) !== floor) return false; const d = hypot(n[0] - x, n[1] - z); return d >= near && d <= far }) }
  spot(px, pz, near, far) {
    const ring = this.ring(px, pz, near, far)
    for (let k = 0; k < 80 && ring.length; k++) { const n = ring[Math.floor(this.r() * ring.length)], d = hypot(n[0] - px, n[1] - pz); if (d >= near && d <= far && !(d < 75 && this.sees(n[0], n[1])) && !this.list.some((o) => hypot(o.walker.x - n[0], o.walker.z - n[1]) < 3)) return n }
    return null
  }
  seat(px, pz, near, far, both, hidden) {
    const list = this.benches.filter((b) => { if ((b.inn || null) !== (this.within || null) || (b.level || 0) !== this.world.level) return false; const d = hypot(b.x - px, b.z - pz); return d >= near && d <= far && !(hidden && d < 75 && this.sees(b.x, b.z)) && (both ? !b.taken[0] && !b.taken[1] : !b.taken[0] || !b.taken[1]) && this.world.free(b.x + sin(b.yaw) * 0.9, b.z + cos(b.yaw) * 0.9, 0.3) })
    return list[Math.floor(this.r() * list.length)] || null
  }
  leave(p) { if (p.bench) { p.bench.taken[p.slot] = null; p.bench = p.sitting = null } if (p.block) p.block = null }
  sit(p, bench, slot, instant) { this.leave(p); bench.taken[slot] = p; p.bench = bench; p.slot = slot; p.sitting = new Sitting(bench, SEATS[slot], p.avatar.rig, p.walker, instant); p.until = this.time + 25 + this.r() * 40 }
  // Put somebody where their role belongs, out of the player's sight.
  settle(p, px, pz, near, far, room = null) {
    if (p.mate && !p.lead) return
    const w = this.world, was = w.level, inn = this.within; this.within = room; w.level = room ? Math.floor(this.r() * room.floors.length) : 0
    for (const o of p.mate ? [p, p.mate] : [p]) { o.room = room; o.level = w.level }
    this.place(p, px, pz, near, far); w.level = was; this.within = inn
  }
  place(p, px, pz, near, far) {
    const q = p.mate; this.leave(p); if (q) this.leave(q)
    if (p.role === "bench" || p.role === "sit") {
      const b = this.seat(px, pz, near, far, true, true)
      if (b) { this.sit(p, b, 0, true); if (q) this.sit(q, b, 1, true); p.until = q ? 1e9 : this.time + 30 + this.r() * 40; if (q) q.until = 1e9; this.fresh(p); if (q) this.fresh(q); return }
    }
    if (p.role === "stop") { const w = this.platform(px, pz, p); if (w) { p.walker = new Walker(this.world, ...w); p.spotted = w; this.fresh(p); return } }
    const n = this.spot(px, pz, near, far) || this.spot(px, pz, near, far * 1.5); if (!n) return
    p.gy = undefined
    if (q) {
      const a = this.r() * 6.28
      for (const [who, s] of [[p, 1], [q, -1]]) { Object.assign(who.walker, { x: n[0] + sin(a) * 0.52 * s, z: n[1] + cos(a) * 0.52 * s, yaw: a + (s > 0 ? Math.PI : 0), speed: 0, turn: 0 }); this.fresh(who) }
      return
    }
    if (p.role === "cycle") {
      p.goal = null; p.bike ??= new Bike(this.world); Object.assign(p.bike, { x: n[0], z: n[1], yaw: this.r() * 6.28, speed: 3 }); p.bike.old = p.bike.snap(); p.walker.x = n[0]; p.walker.z = n[1]
      if (!p.model) { p.model = "loading"; BikeModel.load(this.cast.app, this.cast.materials).then((m) => { p.model = m }) }
    } else Object.assign(p, { walker: new Walker(this.world, n[0], n[1], this.r() * 6.28) })
    p.goal = null; p.stuck = 0; this.fresh(p)
  }
  // Somewhere to wait on the pavement of the nearest stop, facing the road: [x, z, yaw].
  platform(px, pz, p) {
    const near = [...this.stops].sort((a, b) => hypot(a.x - px, a.z - pz) - hypot(b.x - px, b.z - pz)), i = this.list.filter((o) => o.role === "stop").indexOf(p), s = near[i % 2]; if (!s) return null
    for (let k = 0; k < 90; k++) {
      const a = this.r() * 6.28, d = 1.6 + this.r() * 5.5, x = s.x + sin(a) * d, z = s.z + cos(a) * d
      if (this.world.height(x, z) < 0 || this.world.height(x + (s.x - x) * 0.25, z + (s.z - z) * 0.25) < -0.2 || !this.world.free(x, z, 0.4) || this.list.some((o) => o !== p && hypot(o.walker.x - x, o.walker.z - z) < 0.9)) continue
      p.stop = s; return [x, z, atan2(s.x - x, s.z - z) + (this.r() - 0.5) * 0.7]
    }
    return null
  }
  fresh(p) { p.avatar.rig.transition(0.01); p.avatar.rig.last.speed = 0; for (const f of p.avatar.rig.feet) { f.locked = false; f.off = [0, 0, 0]; f.prev = null; f.step = null } p.late = 0 }
  next(p, near = 6, far = 34) {
    const w = p.role === "cycle" ? p.bike : p.walker, ahead = [sin(w.yaw), cos(w.yaw)]
    let best = null, score = -1e9
    const ring = this.ring(w.x, w.z, near, far)
    for (let k = 0; k < 26 && ring.length; k++) {
      const n = ring[Math.floor(this.r() * ring.length)], dx = n[0] - w.x, dz = n[1] - w.z, d = hypot(dx, dz)
      if (d < near || d > far) continue
      const s = (dx * ahead[0] + dz * ahead[1]) / d + this.r() * 0.7 + (this.clear(w.x, w.z, n[0], n[1]) ? 1.5 : 0) - this.road(w.x, w.z, n[0], n[1]) * 3.5
      if (s > score) { score = s; best = n }
    }
    p.goal = best; p.stuck = 0
  }
  mouth(p) { return p.line && !p.line.done ? p.line.mouth : null }
  say(p, line, wave) {
    if (p.line && !p.line.done) return
    p.line = this.sound.say(line, () => { const h = p.avatar.bones["Bip01 Head"].getPosition(); return [h.x, h.y, h.z] }, p)
    if (wave) p.avatar.rig.gesture(p.avatar.rig.set === "f" ? "fwave" : "wave", { mask: "right" })
    this.feel(p, line[2] || "", 1.5 + line[1].length * 0.075)
    if (line[2] === "laugh" && !p.sitting && p.walker.speed < 0.3) p.avatar.rig.gesture(p.avatar.rig.set === "f" ? "flaugh" : "laugh", { mask: "upper", weight: 0.85 })
    return p.line
  }
  // A feeling shows for a while: in the face, the head and the shoulders.
  feel(p, what, seconds) { p.feels = what; p.feelsUntil = this.time + seconds }
  emote(p, body, speaking, listening) {
    const e = (p.feelsUntil > this.time && p.feels) || (p.moodUntil > this.time && p.mood) || "", t = this.time + p.pace * 50
    p.avatar.mood = e; if (body.speed > 0.4) return
    let pitch = 0, yaw = 0, bow = 0
    if (e === "joy") pitch = speaking ? 0.07 * sin(t * 5.2) : 0
    else if (e === "laugh") { pitch = -0.08 + 0.09 * abs(sin(t * 8.5)); bow = 0.03 + 0.03 * sin(t * 8.5) }
    else if (e === "sad" || e === "sigh") { pitch = 0.17 + 0.03 * sin(t * 1.3); bow = e === "sad" ? 0.1 : 0.06 }
    else if (e === "angry") { pitch = 0.05 + (speaking ? 0.06 * sin(t * 7.5) : 0); yaw = speaking ? 0.05 * sin(t * 5) : 0; bow = 0.05 }
    else if (e === "fear") { yaw = 0.05 * sin(t * 9); bow = -0.03 }
    else if (e === "surprise") { pitch = -0.1; bow = -0.05 }
    else if (e === "tender") pitch = 0.05 + 0.05 * sin(t * 2.4)
    else if (e === "shy") { yaw = 0.42 * (sin(t * 0.7) > 0 ? 1 : -1); pitch = 0.16 }
    // Whoever listens nods now and then.
    if (listening && !speaking && (t % 3.1) < 0.95) pitch += 0.11 * sin(((t % 3.1) / 0.95) * 6.283) ** 2
    body.lookPitch = (body.lookPitch || 0) + pitch; body.lookYaw = (body.lookYaw || 0) + yaw; body.bow = bow
  }
  // Somebody was run into: those nearby turn round, one of them says something.
  stir(victim, hero) {
    let near = null, best = 8
    for (const o of this.list) { if (o === victim || o.role === "cycle" || o.inside) continue; const e = hypot(o.walker.x - victim.walker.x, o.walker.z - victim.walker.z); if (e > 9) continue; o.alert = 3; if (e < best && o.walker.speed < 2 && o.role !== "phone") { best = e; near = o } }
    if (near) this.witness = { p: near, at: this.time + 1.7 }
  }
  hush(p) { this.sound.stop(p.line); p.line = null }
  nearest(x, z, yaw, reach = 2.4) {
    let best = null, d = reach
    for (const p of this.list) { if (p.role === "cycle" || p.inside || p.step || (p.level || 0) !== this.world.level) continue; const e = hypot(p.walker.x - x, p.walker.z - z), f = abs(wrap(atan2(p.walker.x - x, p.walker.z - z) - yaw)); if (e + max(0, f - 1) * 0.5 < d) { d = e + max(0, f - 1) * 0.5; best = p } }
    return best && { p: best, d }
  }
  common(p, key) { const l = this.book.say[p.me.voice][key]; return l[Math.floor(this.r() * l.length)] }
  // A bell makes people look and step aside, and the closest one says so.
  bell(hero) { let best = null, d = 7; for (const p of this.list) { const e = hypot(p.walker.x - hero.x, p.walker.z - hero.z); if (e < 11) p.alert = 1.6; if (e < d && !p.bike && !p.inside) { best = p; d = e } } if (best && this.bark < 3) { this.bark = 5; this.say(best, this.common(best, "ring")) } }
  // Whoever sees the player wave waves back.
  wave(hero) {
    let n = 0
    for (const p of [...this.list].sort((a, b) => hypot(a.walker.x - hero.x, a.walker.z - hero.z) - hypot(b.walker.x - hero.x, b.walker.z - hero.z))) {
      const d = hypot(p.walker.x - hero.x, p.walker.z - hero.z); if (d > 13 || n > 2) break
      if (p.bike || p.inside || abs(wrap(atan2(hero.x - p.walker.x, hero.z - p.walker.z) - p.walker.yaw)) > 1.5) continue
      p.alert = 3; p.answer = 0.45 + n * 0.35 + this.r() * 0.3; p.answerWith = n++ ? null : p.me.greet[p.tick % 2]
    }
  }
  remember(p) { return (this.memory[`${p.who}-${p.name}`] ??= {}) }
  save() { this.store?.set("people", JSON.stringify(this.memory)) }
  // How often somebody has to be redrawn: always when close, seldom when far away or behind the camera.
  rate(d, w) {
    if (d < 9) return 1
    let seen = true
    if (this.eye) { const x = w.x - this.eye.p[0], z = w.z - this.eye.p[2], l = hypot(x, z) || 1, f = this.eye.f, k = hypot(f[0], f[2]) || 1; seen = (x * f[0] + z * f[2]) / l / k > 0.45 }
    return seen ? (d < 24 ? 1 : d < 45 ? 2 : d < 80 ? 3 : 5) : d < 30 ? 6 : 12
  }
  update(dt, hero, partner) {
    this.time += dt; this.bark -= dt
    let near = 0, moved = 0
    for (const r of this.rooms || []) { const by = r.near(hero.x, hero.z, 14) && !hero.riding; if (by && !r.busy) this.fill(r, hero); r.busy = by }
    for (const p of this.list) {
      this.world.level = p.level || 0; this.within = p.room || null
      if (p.role === "cycle") { this.cycle(p, dt, hero); continue }
      const w = p.walker, d = hypot(w.x - hero.x, w.z - hero.z)
      if (p.inside && this.aboard(p, hero)) continue
      if (d < 22) near++
      // One move per frame: finding a new place is the costliest step of the crowd, and the rest wait a frame far away.
      if (d > GONE && (!p.mate || p.lead) && !(p.role === "stop" && p.stop && hypot(p.stop.x - hero.x, p.stop.z - hero.z) > GONE - 20 && p.settled) && !moved++) { this.settle(p, hero.x, hero.z, NEAR, GONE - 15, p.room && hero.room === p.room ? p.room : null); p.settled = true; continue }
      const at = wrap(atan2(hero.x - w.x, hero.z - w.z) - w.yaw), talking = p === partner, still = talking || (p.mate && p.mate === partner)
      let body
      if (p.step) body = this.board(p, dt)
      else if (p.sitting) {
        if (p.sitting.seated && this.time > p.until && !talking) p.sitting.rise()
        body = p.sitting.step(dt)
        if (p.sitting.stage === "done") { this.leave(p); w.old = null; w.px = w.x; w.pz = w.z; w.pyaw = w.yaw; w.rest = 0; p.goal = null }
      } else if (!(p.shooed > 0) && (still || (p.mate && p.role !== "pair") || p.role === "phone" || (p.role === "stop" && !p.goal))) {
        // Standing still, but turning towards whoever is being talked to, or a little towards what is being pointed at.
        let want = talking ? w.yaw + at : p.mate ? atan2(p.mate.walker.x - w.x, p.mate.walker.z - w.z) : p.spotted ? p.spotted[2] : w.yaw
        if (p.point) { const o = wrap(atan2(p.point[0] - w.x, p.point[1] - w.z) - want); want += max(-1.1, min(1.1, o)) * 0.8 }
        const off = wrap(want - w.yaw), k = abs(off) > 0.25 ? max(-2.6, min(2.6, off * 4)) : 0
        p.spin = (p.spin || 0) + (k - (p.spin || 0)) * (1 - exp(-dt * 8)); w.yaw = wrap(w.yaw + p.spin * dt); w.speed = 0; w.px = w.x; w.pz = w.z; w.pyaw = w.yaw
        body = { x: w.x, z: w.z, yaw: w.yaw, speed: 0, turn: p.spin }
        if (p.role === "stop") this.hop(p)
      } else {
        // After a slow frame, people far away or out of sight catch up by at most a 30th of a second: their 120 Hz
        // walking steps would otherwise pile up and make the next frame slow too.
        const step = this.rate(d, w) > 2 ? Math.min(dt, 1 / 30) : dt
        body = p.role === "pair" && !p.lead ? this.along(p, step) : this.stroll(p, step, hero, d)
      }
      const speaking = !!p.line && !p.line.done
      if (p.mate && p.lead) this.converse(p, dt, d, partner)
      const other = p.mate && !talking ? p.mate : null
      if (body.speed < 0.2) {
        body.talking = speaking || (other && !(other.line && !other.line.done) && p.silentTurn) ? 1 + (p.tick & 256 ? 1 : 0) : 0
        body.listening = !body.talking && !!(talking || other)
      }
      if (p.role === "phone" && !talking) { body.pose = "phone"; this.phone(p, dt, d) }
      if (p.handset) p.handset.enabled = body.pose === "phone"
      if (body.sit) { if (body.talking) p.avatar.rig.gesture(p.avatar.rig.set === "f" ? "ftalk" : "talk", { mask: "right", loop: true, weight: 0.8 }); else p.avatar.rig.rest() }
      const face = other ? wrap(atan2(other.walker.x - w.x, other.walker.z - w.z) - w.yaw) : null, gaze = p.point && p.pointFor > 1.1 ? wrap(atan2(p.point[0] - w.x, p.point[1] - w.z) - w.yaw) : at
      const looks = p.role !== "pair" || ((p.tick >> 7) + (p.lead ? 1 : 0)) % 3 > 0
      body.lookYaw = talking || p.alert > 0 || (d < 4.5 && !other && abs(at) < 1.7) ? max(-1.2, min(1.2, gaze)) * 0.8 : face !== null && looks ? max(-1.1, min(1.1, face)) * 0.75 : body.lookYaw || (p.role === "stop" ? sin(this.time * 0.3 + p.pace * 40) * 0.6 : 0)
      p.alert = max(0, (p.alert || 0) - dt)
      if (p.answer > 0 && (p.answer -= dt) <= 0) { if (p.answerWith) this.say(p, p.answerWith); p.avatar.rig.gesture(p.avatar.rig.set === "f" ? "fwave" : "wave", { mask: "right" }) }
      this.emote(p, body, speaking, talking)
      if (this.witness?.p === p && this.time > this.witness.at) { this.witness = null; if (!speaking) this.say(p, this.common(p, "witness")) }
      if (p.recoil > 0) { p.recoil -= dt; const v = p.recoil * 4 * dt, x = w.x - sin(w.yaw) * v * cos(at) - 0, z = w.z - cos(w.yaw) * v * cos(at); if (this.world.free(x, z, 0.3)) { w.x = w.px = x; w.z = w.pz = z } }
      this.react(p, d, at, hero, talking || (still && !!partner), speaking, dt)
      const g = (p.step ? p.step.y : 0) + this.world.height(body.x, body.z); p.gy = (p.gy ?? g) + (g - (p.gy ?? g)) * (1 - exp(-dt * 11)); if (abs(g - p.gy) > 0.45 && !p.step) p.gy = g
      body.y = p.gy
      if (p.point) { p.pointFor -= dt; if (p.pointFor <= 0) p.point = null }
      if (p.point) body.point = [p.point[0], p.point[1]]
      // Far away or unseen people move at a lower rate, nobody can tell.
      p.tick++; p.late += dt
      if (d > 40 !== p.plain) { p.plain = d > 40; p.avatar.shadows(!p.plain) }
      const sight = this.cast.app.sight; if (sight && p.tick % 3 === 0) { p.covered = d > 8 && (p.room || hero.room ? (p.room || null) !== hero.room && d > 16 : sight.covered(w.x, w.z, 0.5, body.y + 1.9)); p.avatar.cover(p.covered) }
      if (p.tick % (p.covered ? 12 : this.rate(d, w))) continue
      p.avatar.mouth = this.mouth(p); p.avatar.happy = p.happy > this.time ? 1 : 0
      p.avatar.update(p.late, body, d < 16); p.late = 0
      if (d < 14 && body.speed > 0.4) p.avatar.rig.feet.forEach((f, k) => { if (f.locked && !p[`f${k}`]) this.sound.step(body.speed * 0.8, [w.x, 0, w.z]); p[`f${k}`] = f.locked })
    }
    this.near = near; this.within = null
  }
  // Walking side by side with a friend.
  along(p, dt) {
    const w = p.walker, m = p.mate.walker, s = p.side || (p.side = this.r() < 0.5 ? 1 : -1), ahead = 0.35 + m.speed * 0.45, x = m.x - cos(m.yaw) * 0.72 * s + sin(m.yaw) * ahead, z = m.z + sin(m.yaw) * 0.72 * s + cos(m.yaw) * ahead, dx = x - w.x, dz = z - w.z, d = hypot(dx, dz)
    if (d > 9) { const q = this.world.nearestFree(m.x - sin(m.yaw) * 0.9, m.z - cos(m.yaw) * 0.9, 0.35); w.x = w.px = q.x; w.z = w.pz = q.z; this.fresh(p) }
    if (d < 0.6 && m.speed < 0.15) return w.step(dt, { x: 0, z: 0 })
    const k = min(1, max(0.2, p.pace + (d - ahead) * 0.8)); return w.step(dt, { x: (dx / (d || 1)) * k, z: (dz / (d || 1)) * k, run: d > 4, accel: 2, decel: 2.8 })
  }
  // Waiting for the trolleybus: when the doors open some walk over to them.
  hop(p) {
    if (this.time < (p.tried || 0)) return
    p.tried = this.time + 0.4
    const q = this.transit?.door(p.walker.x, p.walker.z, 13); if (!q || p.missed === q.v) return
    if (this.r() < 0.3) { p.missed = q.v; return }
    const lane = p.walker, l = hypot(q.x - lane.x, q.z - lane.z); if (l / 1.2 > q.v.drive.dwell - q.v.drive.wait) { p.missed = q.v; return }
    p.step = { v: q.v, q: q.q, u: 0, out: false, y: 0 }; if (this.heard(p)) this.bark = 3
  }
  heard(p) { return !p.line || p.line.done }
  // Up the step and inside, or the other way round.
  board(p, dt) {
    const s = p.step, w = p.walker, at = (z) => s.v.drive.place(s.q.centre, z, s.q.back), [ox, oz] = at(s.out ? 3.1 : 1.8), [ix, iz] = at(0.5)
    const [tx, tz] = s.u ? (s.out ? [ox, oz] : [ix, iz]) : [ox, oz], dx = tx - w.x, dz = tz - w.z, d = hypot(dx, dz), off = wrap(atan2(dx, dz) - w.yaw)
    w.yaw = wrap(w.yaw + max(-5 * dt, min(5 * dt, off))); w.speed += (1.15 * (abs(off) > 1 ? 0.2 : 1) - w.speed) * (1 - exp(-dt * 6)); const m = min(d, w.speed * dt); w.x += (dx / (d || 1)) * m; w.z += (dz / (d || 1)) * m; w.px = w.x; w.pz = w.z; w.pyaw = w.yaw
    const deep = hypot(w.x - ix, w.z - iz); s.y = max(0, min(1, (1.5 - deep) / 0.5)) * 0.3
    if (d < 0.12) {
      if (s.out) { p.step = null; p.goal = null; this.next(p, 5, 25); p.back = this.time + 20 + this.r() * 25 }
      else if (!s.u) s.u = 1
      else { p.step = null; p.inside = s.v; p.since = this.time; p.avatar.show(false) }
    } else if (s.v.drive.open < 0.35 && !s.u) { p.step = null; p.missed = s.v; p.goal = null }
    return { x: w.x, z: w.z, yaw: w.yaw, speed: w.speed, turn: 0 }
  }
  // Out of sight in the vehicle until some other one opens its doors, then they get off.
  aboard(p, hero) {
    const t = this.transit, v = t?.list.find((v) => v !== p.inside && v.drive.state === "open" && v.drive.open > 0.9 && (v.off ?? 0) < 3 + (v.drive.stop || 0) * 3)
    if (v && this.time > p.since + 6) {
      const doors = v.doors.filter((q) => q.w > 0), q = doors[(v.off = (v.off ?? 0) + 1) % doors.length], [x, z] = v.drive.place(q.centre, 0.5, q.back), [ox, oz] = v.drive.place(q.centre, 3, q.back)
      if (this.world.height(ox, oz) >= 0) { p.walker = new Walker(this.world, x, z, atan2(ox - x, oz - z)); p.inside = null; p.step = { v, q, u: 1, out: true, y: 0.3 }; p.gy = undefined; p.avatar.show(true); this.fresh(p); return true }
    }
    if (this.time > p.since + 75) { p.inside = null; p.avatar.show(true); p.role = "walk"; this.settle(p, hero.x, hero.z, NEAR, GONE - 15); p.role = "stop"; this.next(p); p.back = this.time + 15 }
    return true
  }
  stroll(p, dt, hero, d) {
    const w = p.walker
    // Back to the stop after a walk.
    if (p.role === "stop" && this.time > (p.back || 0) && p.goal && !p.toStop) { const s = this.platform(w.x, w.z, p); if (s && hypot(s[0] - w.x, s[1] - w.z) < 45) { p.toStop = s; p.goal = [s[0], s[1]] } else p.back = this.time + 20 }
    if (p.toStop && hypot(p.toStop[0] - w.x, p.toStop[1] - w.z) < 0.7) { p.spotted = p.toStop; p.toStop = p.goal = null; return w.step(dt, { x: 0, z: 0 }) }
    if (p.toStop) { /* the goal stays */ } else if (p.sitGoal) {
      const b = p.sitGoal
      if (b.taken[p.slotGoal] && b.taken[p.slotGoal] !== p) p.sitGoal = null
      else if (hypot(b.x - w.x, b.z - w.z) < 2.4) { p.sitGoal = null; this.sit(p, b, p.slotGoal); return p.sitting.step(0) }
    } else if (!p.goal || hypot(p.goal[0] - w.x, p.goal[1] - w.z) < 1.2) {
      const b = p.role !== "jog" && p.role !== "stop" && !p.mate && this.r() < 0.3 ? this.seat(w.x, w.z, 4, 26, true) : null
      if (b && this.clear(w.x, w.z, b.x + sin(b.yaw) * 1.4, b.z + cos(b.yaw) * 1.4)) { p.sitGoal = b; p.slotGoal = this.r() < 0.5 ? 0 : 1; p.goal = [b.x + sin(b.yaw) * 1.4, b.z + cos(b.yaw) * 1.4] } else this.next(p)
    }
    let x = 0, z = 0
    if (p.goal) { const l = hypot(p.goal[0] - w.x, p.goal[1] - w.z) || 1; x = (p.goal[0] - w.x) / l; z = (p.goal[1] - w.z) / l }
    // Step aside for whoever comes the other way, wider for a bicycle that rang its bell.
    for (let i = 0; i <= this.list.length; i++) {
      const o = i === this.list.length ? { walker: hero, hero: true } : this.list[i]
      const q = o.role === "cycle" ? o.bike : o.walker; if (!q || q === w || o.inside || o === p.mate) continue
      const ex = q.x - w.x, ez = q.z - w.z, far = o.hero && hero.riding ? 4.5 + (p.alert > 0 ? 3 : 0) : 2.4
      if (ex * ex + ez * ez >= far * far) continue
      const e = hypot(ex, ez)
      if (e < far && e > 0.01 && ex * x + ez * z > -0.3 * e) { const k = (far - e) / far, side = ex * z - ez * x > 0 ? -1 : 1; x += z * side * k * 1.4; z -= x * side * k * 1.4 }
    }
    if (p.shooed > 0) { p.shooed -= dt; const [sx, sz, sy] = p.shoo, s = (w.x - sx) * cos(sy) - (w.z - sz) * sin(sy) > 0 ? 1 : -1; x = cos(sy) * s; z = -sin(sy) * s; p.alert = 1 }
    // The way ahead is eased in, so stepping round somebody is a curve rather than a jerk of the head and feet.
    if (x || z) { const h = hypot(x, z), e = 1 - exp(-dt * 5); p.dx = (p.dx ?? x / h) + (x / h - (p.dx ?? x / h)) * e; p.dz = (p.dz ?? z / h) + (z / h - (p.dz ?? z / h)) * e; x = p.dx; z = p.dz }
    const l = hypot(x, z) || 1
    // Nobody steps off the kerb in front of a trolleybus.
    if (p.tick % 6 === 0) p.halt = !!this.transit?.list.length && !this.driven(w.x, w.z) && [0.8, 1.7].some((k) => this.driven(w.x + (x / l) * k, w.z + (z / l) * k)) && this.transit.coming(w.x + (x / l) * 2.5, w.z + (z / l) * 2.5)
    // Nobody keeps one speed for long, and setting off or stopping takes a step or two.
    const jog = p.role === "jog", pace = p.halt ? 0 : p.pace * (1 + 0.07 * sin(this.time * 0.23 + p.pace * 40) + 0.04 * sin(this.time * 0.61 + p.pace * 97))
    const body = w.step(dt, { x: (x / l) * pace, z: (z / l) * pace, run: jog, accel: jog ? 2.6 : 1.5, decel: jog ? 4 : 2.6 })
    p.stuck = w.speed < 0.25 && !p.halt ? (p.stuck || 0) + dt : 0
    if (p.stuck > 1.2) { p.goal = p.sitGoal = p.toStop = null; w.yaw = wrap(w.yaw + 2) }
    return body
  }
  // Two friends take turns. The words are only spoken when the player can hear them.
  converse(p, dt, d, partner) {
    const q = p.mate, busy = partner === p || partner === q
    const speaking = (p.line && !p.line.done) || (q.line && !q.line.done)
    if (busy || d > 15 || !p.chat) {
      if (!busy && speaking && d > 19) { this.hush(p); this.hush(q) }
      p.turnFor = (p.turnFor || 0) - dt; if (p.turnFor < 0) { p.silentTurn = !p.silentTurn; q.silentTurn = !p.silentTurn; p.turnFor = 2.5 + this.r() * 3 }
      if (busy) p.silentTurn = q.silentTurn = false
      p.wait = 1; return
    }
    p.silentTurn = q.silentTurn = false
    if (speaking) { p.wait = 0.25 + this.r() * 0.3; return }
    p.wait -= dt; if (p.wait > 0) return
    p.said = (p.said ?? -1) + 1
    if (p.said >= p.chat.lines.length) { p.said = -1; p.wait = 14; return }
    const [who, ...line] = p.chat.lines[p.said]; this.say(who ? q : p, line)
    if (p.chat.lines[p.said + 1]) this.sound.preload([p.chat.lines[p.said + 1].slice(1)])
  }
  // The phone in the hand: made under the loading screen (warmup.js), shown only while the pose is "phone".
  handset(p) {
    if (p.handset) return
    p.handset = new pc.Entity("phone"); p.handset.addComponent("render", { type: "box", castShadows: false })
    const m = new pc.StandardMaterial(); m.diffuse = new pc.Color(0.02, 0.02, 0.025); m.gloss = 0.8; m.useFog = true; m.update(); p.handset.render.material = m
    p.handset.setLocalScale(0.15, 0.072, 0.009)
    p.avatar.bones["Bip01 R Hand"].addChild(p.handset); p.handset.setLocalPosition(0.105, 0.035, 0.01)
    p.handset.enabled = false
  }
  phone(p, dt, d) {
    this.handset(p)
    const lines = this.book.phone[p.who]
    if (!lines || d > 13 || (p.line && !p.line.done)) return
    p.wait -= dt; if (p.wait > 0) return
    p.said = ((p.said ?? -1) + 1) % lines.length; this.say(p, lines[p.said]); p.wait = p.said === lines.length - 1 ? 20 : 2.2 + this.r() * 2
  }
  // Short remarks about what the player is doing, never more than one voice at a time.
  react(p, d, at, hero, talking, speaking, dt) {
    // Being stared at makes anybody uneasy.
    p.stared = !talking && d < 2.7 && !hero.riding && hero.speed < 0.2 && !hero.sitting && abs(at) < 1.6 && abs(wrap(atan2(p.walker.x - hero.x, p.walker.z - hero.z) - hero.yaw)) < 0.5 ? p.stared + dt : 0
    if (talking || speaking || hero.aboard || this.bark > 0 || p.step || (p.mate && p.line && !p.line.done)) return
    const say = (line, wait, wave) => { this.say(p, line, wave); this.bark = wait }
    if (hero.riding && d < 2.6 && hero.speed > 3.2) { say(p.me.bike, 6); p.alert = 2 }
    else if (!hero.riding && d < 0.75 && hero.speed > 2.6) {
      const more = this.time - (p.hit ?? -99) < 30; p.hit = this.time; say(this.common(p, more ? "crashmore" : "crash"), 5); p.alert = 3; p.recoil = 0.32; p.mood = "angry"; p.moodUntil = this.time + (more ? 25 : 8); this.stir(p, hero)
    }
    else if (!hero.riding && d < 0.75 && hero.speed > 1 && !p.sitting) say(p.me.mind, 5)
    else if (!hero.riding && d < 3 && hero.speed > 3 && abs(at) < 1.3) { say(this.common(p, "rush"), 14); p.alert = 2 }
    else if (hero.sitting?.seated && p.bench && p.bench === hero.bench && p.beside !== hero.sitting) { p.beside = hero.sitting; say(this.common(p, "besides"), 7); p.alert = 3 }
    else if (p.stared > 4.5 && this.time - (p.asked || -99) > 40) { p.asked = this.time; say(this.common(p, "stare"), 9); p.alert = 4 }
    else if (!hero.riding && d < 3.4 && abs(at) < 1.1 && this.time - p.greeted > 90 && p.role !== "phone" && !p.mate) { p.greeted = this.time; say(p.me.greet[p.tick % 2], 7, this.r() < 0.55 && !p.sitting) }
  }
  cycle(p, dt, hero) {
    const b = p.bike, d = hypot(b.x - hero.x, b.z - hero.z)
    if (d > GONE) return this.settle(p, hero.x, hero.z, NEAR, GONE - 15)
    if (!p.goal || hypot(p.goal[0] - b.x, p.goal[1] - b.z) < 4) this.next(p, 12, 60)
    const g = p.goal || [b.x + sin(b.yaw) * 9, b.z + cos(b.yaw) * 9], off = wrap(atan2(g[0] - b.x, g[1] - b.z) - b.yaw)
    let brake = 0, veer = 0
    // Look where the wheel is going and pick the clear way nearest to the goal.
    if (p.tick % 5 === 0 || p.detour === undefined) {
      const reach = 2.4 + b.speed * 0.5; p.detour = null
      for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.7, -1.7, 2.5, -2.5]) { const y = b.yaw + off + a; if (this.clear(b.x, b.z, b.x + sin(y) * reach, b.z + cos(y) * reach, 0.5)) { p.detour = a; break } }
      p.blocked = !this.clear(b.x, b.z, b.x + sin(b.yaw) * (1.3 + b.speed * 0.35), b.z + cos(b.yaw) * (1.3 + b.speed * 0.35), 0.35)
    }
    if (p.blocked) brake = b.speed > 1.2 ? 0.8 : 0
    for (const o of [...this.list, { walker: hero, role: hero.riding ? "cycle" : "" }]) { if (o === p || o.inside) continue; const ex = o.walker.x - b.x, ez = o.walker.z - b.z, along = ex * sin(b.yaw) + ez * cos(b.yaw), left = ex * cos(b.yaw) - ez * sin(b.yaw), side = abs(left), wide = o.role === "cycle" ? 1.7 : 1.15
      // Ride around people and bicycles in good time; two bicycles never share the same ground.
      if (along > -1 && along < 8 && side < wide) veer -= (left > 0 || (left === 0 && o.role === "cycle") ? 1 : -1) * (1 - side / wide) * (1 - max(0, along) / 9) * 1.5
      if (o.role === "cycle" && o.bike && hypot(ex, ez) < 1.7) { const e = hypot(ex, ez) || 1, k = min(1.7 - e, dt * 1.2), x = b.x - (ex / e) * k, z = b.z - (ez / e) * k; if (this.world.free(x, z, 0.35)) { b.x = x; b.z = z } }
      if (along > 0.15 && along < 5 && side < (b.speed < 0.5 ? 0.5 : 0.9)) { brake = along < 2.6 ? 1 : 0.35; if (p.stuck > 0.5 && o.role && !o.sitting && !o.step && o.role !== "cycle") { o.shooed = 1.2; o.shoo = [b.x, b.z, b.yaw] } if (!p.rang || this.time - p.rang > 6) { p.rang = this.time; if (d < 30) this.sound.bell([b.x, 1, b.z]); o.alert = 1.6 } } }
    p.stuck = b.speed < 0.4 ? (p.stuck || 0) + dt : 0; if (p.stuck > 1) { p.stuck = 0; p.around = 1.2; if ((p.tries = (p.tries || 0) + 1) % 2 === 0) p.goal = null; if (p.tries % 3 === 1) p.side = Math.sign(wrap(off + (p.detour || 0))) || 1 }
    if (p.around > 0) { const k = min(p.around, dt * 1.4); p.around -= k; b.yaw = wrap(b.yaw + k * p.side) } // turns the bicycle round with a foot on the ground
    const s = b.step(dt, { gas: b.speed < 4.2 ? 0.55 : 0, brake, steer: max(-1, min(1, -(wrap(off + (p.detour || 0)) + veer) * 1.4)) })
    p.walker.x = b.x; p.walker.z = b.z
    if (!p.model || p.model === "loading") { p.avatar.show(false); return }
    p.down = max(0, min(1, (p.down || 0) + (s.speed < 0.5 ? dt : -dt) * 3)); s.down = p.down; s.lean -= 0.12 * p.down
    p.model.update(s); p.tick++; p.late += dt; p.avatar.show(true)
    if (p.tick % this.rate(d, b)) return
    const at = wrap(atan2(hero.x - s.x, hero.z - s.z) - s.yaw)
    p.avatar.update(p.late, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, turn: s.turn, effort: s.effort, ride: p.model.ride(s, d < 12 && abs(at) < 1.4 ? at * 0.6 : 0) }, d < 16); p.late = 0
  }
}

// A conversation with the player. The other person answers what is said, asks back, points the way,
// gets impatient with silence and remembers the player next time.
export class Talk {
  constructor(p, crowd, hero, mood = {}) {
    Object.assign(this, { p, crowd, hero, over: false, queue: [], wait: 0.3, silent: 0, choices: null, caption: null, changed: true, spoken: 0 })
    crowd.hush(p); if (p.mate) crowd.hush(p.mate)
    this.mind = new Mind(p.me, p.name, crowd.book, crowd.remember(p)); p.greeted = crowd.time; p.asked = crowd.time
    p.avatar.rig.rest(); this.voice(this.mind.greet({ ...mood, x: hero.walker.x, z: hero.walker.z })); crowd.save()
  }
  get heroLine() { return this.line && this.mine && !this.line.done ? this.line : null }
  get listening() { return !this.over && !this.queue.length && (!this.line || this.line.done) }
  voice(lines) { for (const l of lines) this.queue.push({ line: l }); this.crowd.sound.preload(lines) }
  // The player says one of the choices.
  choose(i) { const c = this.choices?.[i]; if (c && this.listening) { this.picked = i; this.tell(c[0], c[1]) } }
  tell(told, line) {
    const c = this.crowd, w = this.hero.walker, me = this.p.walker
    this.choices = null; this.changed = true; this.silent = this.spoken = 0; this.wait = 0
    this.queue.push({ line, mine: true })
    const away = c.transit?.list.some((v) => hypot(v.drive.A[0] - w.x, v.drive.A[1] - w.z) < 220 && v.drive.lane.length - v.drive.s > 120)
    const r = this.mind.reply(told, { x: w.x, z: w.z, yaw: atan2(me.x - w.x, me.z - w.z), coming: away })
    this.voice(r.lines); this.queue[1].act = r; this.last = r.over
    c.save()
  }
  act(r) {
    const { p, crowd } = this, rig = p.avatar.rig, f = rig.set === "f" ? "f" : ""
    if (r.smile) p.happy = crowd.time + 5
    if (r.feeling) { p.mood = r.feeling; p.moodUntil = crowd.time + 16 }
    if (r.intent === "rude") for (const o of crowd.list) if (o !== p && hypot(o.walker.x - p.walker.x, o.walker.z - p.walker.z) < 7) o.alert = 2.5
    if (r.place) { p.point = r.place.at; p.pointFor = 4.6 }
    else if (r.shrug) rig.gesture(f + "shrug", { mask: "upper" })
    else if (r.wave && !p.sitting) rig.gesture(f + "wave", { mask: "right" })
  }
  // Returns the subtitle, or null when there is nothing to show.
  step(dt) {
    if (this.line && !this.line.done) return this.caption
    this.wait -= dt
    if (this.wait > 0) return this.caption
    const q = this.queue.shift()
    if (q) {
      this.mine = !!q.mine; this.wait = q.mine ? 0.4 : 0.16
      if (q.act) { this.act(q.act); this.where = q.act.place?.name }
      this.line = q.mine ? this.crowd.sound.say(q.line) : this.crowd.say(this.p, q.line) || this.line
      this.caption = [q.mine ? "Ty" : this.p.name, q.line[1]]
      if (this.where && !q.mine && !this.queue.length) { this.caption[1] += ` (${this.where})`; this.where = null }
      return this.caption
    }
    if (this.last) { this.over = true; this.said = true; return this.caption }
    if (!this.choices) { this.choices = this.mind.choices(); this.changed = true; this.crowd.sound.preload(this.choices.map((c) => c[1])) }
    this.silent += dt; if (this.silent > 4) this.caption = null
    if (this.silent > 14 + this.spoken * 4) { this.silent = 0; if (this.spoken++ > 1) { this.voice([this.p.me.bye]); this.last = true } else { this.voice([this.mind.pick("quiet")]); this.act({ shrug: this.spoken > 1 }) } }
    return this.caption
  }
  end(bye) {
    this.crowd.sound.stop(this.heroLine)
    if (!this.said) { this.crowd.hush(this.p); this.crowd.say(this.p, bye ? this.p.me.bye : this.mind.pick("leaving"), bye && !this.p.sitting) }
    this.over = true; this.p.point = null; this.crowd.bark = 8
  }
}
