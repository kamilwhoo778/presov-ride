// The people of the street. Everyone has a name, a voice and something to do: strolling, sitting on a bench,
// chatting in pairs, talking on the phone, jogging, cycling. All of them can be spoken to.
import * as pc from "../lib/playcanvas.min.mjs"
import { onBank } from "./terrain.js"
import { wrap } from "./rig.js"
import { Walker } from "./player.js"
import { Bike } from "./bike.js"
import { BikeModel } from "./avatar.js"
import { Sitting } from "./moves.js"
import { random } from "./geometry.js"

const { hypot, atan2, max, min, abs, sin, cos, exp } = Math
export const SEATS = [-0.48, 0.48]
// Who does what; the first ones are always there, later ones join on faster computers.
const ROLES = [["jozef", "chat"], ["anna", "chat"], ["tomas", "jog"], ["lucia", "walk"], ["milan", "bench"], ["maria", "bench"], ["katka", "phone"], ["peter", "walk"], ["zuzana", "sit"], ["peter", "cycle"], ["lucia", "walk"], ["milan", "walk"], ["anna", "walk"], ["zuzana", "walk"], ["maria", "walk"], ["jozef", "walk"]]

export class Crowd {
  constructor(cast, book, world, city, benches, count, sound) {
    Object.assign(this, { world, cast, book, sound, benches: benches.map((b) => ({ ...b, taken: [null, null] })), r: random(19), list: [], time: 0, bark: 4 })
    // Walkable spots along the promenade and both pavements.
    this.nodes = []
    for (const line of city.axis) for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1])
      for (let d = 0; d < l; d += 6) for (const o of [-9, -3.5, 0, 3.5, 9]) {
        const x = a[0] + ((b[0] - a[0]) * d) / l - ((b[1] - a[1]) / l) * o, z = a[1] + ((b[1] - a[1]) * d) / l + ((b[0] - a[0]) / l) * o
        if (world.height(x, z) >= 0 && !onBank(x, z) && world.free(x, z, 0.7)) this.nodes.push([x, z])
      }
    }
    ROLES.slice(0, count).forEach(([who, role], i) => {
      const me = book.people[who]
      const p = { who, me, role, avatar: cast.create(me.model, { seed: 2 + i * 1.7 }), walker: new Walker(world), goal: null, pace: 0.62 + this.r() * 0.3, tick: i, greeted: -99, topic: 0, wait: 0, late: 0 }
      this.list.push(p)
    })
    const by = (role) => this.list.filter((p) => p.role === role)
    for (const role of ["chat", "bench"]) { const [a, b] = by(role); if (a && b) { a.mate = b; b.mate = a; a.lead = true; const c = book.chats.find((c) => c.who[0] === a.who && c.who[1] === b.who); a.chat = c } else if (a) a.role = "walk" }
    this.settle(this.list[0], 66.5, 109.5, 0, 9)
    for (const p of this.list) if (p !== this.list[0] && p !== this.list[1]) this.settle(p, 58, 100, 6, 60)
  }
  clear(ax, az, bx, bz, r = 0.45) { const l = hypot(bx - ax, bz - az), n = Math.ceil(l / 0.8); for (let i = 1; i <= n; i++) if (!this.world.free(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, r)) return false; return true }
  spot(px, pz, near, far) {
    for (let k = 0; k < 80; k++) { const n = this.nodes[Math.floor(this.r() * this.nodes.length)], d = hypot(n[0] - px, n[1] - pz); if (d >= near && d <= far && !this.list.some((o) => hypot(o.walker.x - n[0], o.walker.z - n[1]) < 3)) return n }
    return null
  }
  seat(px, pz, near, far, both) {
    const list = this.benches.filter((b) => { const d = hypot(b.x - px, b.z - pz); return d >= near && d <= far && (both ? !b.taken[0] && !b.taken[1] : !b.taken[0] || !b.taken[1]) && this.world.free(b.x + sin(b.yaw) * 0.9, b.z + cos(b.yaw) * 0.9, 0.3) })
    return list[Math.floor(this.r() * list.length)] || null
  }
  leave(p) { if (p.bench) { p.bench.taken[p.slot] = null; p.bench = p.sitting = null } if (p.block) p.block = null }
  sit(p, bench, slot, instant) { this.leave(p); bench.taken[slot] = p; p.bench = bench; p.slot = slot; p.sitting = new Sitting(bench, SEATS[slot], p.avatar.rig, p.walker, instant); p.until = this.time + 25 + this.r() * 40 }
  // Put somebody where their role belongs, out of the player's sight.
  settle(p, px, pz, near, far) {
    if (p.mate && !p.lead) return
    const q = p.mate; this.leave(p); if (q) this.leave(q)
    if (p.role === "bench" || p.role === "sit") {
      const b = this.seat(px, pz, near, far, true)
      if (b) { this.sit(p, b, 0, true); if (q) this.sit(q, b, 1, true); p.until = q ? 1e9 : this.time + 30 + this.r() * 40; if (q) q.until = 1e9; this.fresh(p); if (q) this.fresh(q); return }
    }
    const n = this.spot(px, pz, near, far); if (!n) return
    if (q) {
      const a = this.r() * 6.28
      for (const [who, s] of [[p, 1], [q, -1]]) { Object.assign(who.walker, { x: n[0] + sin(a) * 0.52 * s, z: n[1] + cos(a) * 0.52 * s, yaw: a + (s > 0 ? Math.PI : 0), speed: 0, turn: 0 }); this.fresh(who) }
      return
    }
    if (p.role === "cycle") {
      p.bike ??= new Bike(this.world); Object.assign(p.bike, { x: n[0], z: n[1], yaw: this.r() * 6.28, speed: 3 }); p.bike.old = p.bike.snap(); p.walker.x = n[0]; p.walker.z = n[1]
      if (!p.model) { p.model = "loading"; BikeModel.load(this.cast.app).then((m) => { p.model = m }) }
    } else Object.assign(p, { walker: new Walker(this.world, n[0], n[1], this.r() * 6.28) })
    p.goal = null; p.stuck = 0; this.fresh(p)
  }
  fresh(p) { p.avatar.rig.transition(0.01); p.avatar.rig.last.speed = 0; for (const f of p.avatar.rig.feet) { f.locked = false; f.off = [0, 0, 0]; f.prev = null } }
  next(p, near = 6, far = 34) {
    const w = p.role === "cycle" ? p.bike : p.walker, ahead = [sin(w.yaw), cos(w.yaw)]
    let best = null, score = -1e9
    for (let k = 0; k < 26; k++) {
      const n = this.nodes[Math.floor(this.r() * this.nodes.length)], dx = n[0] - w.x, dz = n[1] - w.z, d = hypot(dx, dz)
      if (d < near || d > far) continue
      const s = (dx * ahead[0] + dz * ahead[1]) / d + this.r() * 0.7 + (this.clear(w.x, w.z, n[0], n[1]) ? 1.5 : 0)
      if (s > score) { score = s; best = n }
    }
    p.goal = best; p.stuck = 0
  }
  mouth(p) { return p.line && !p.line.done ? p.line.mouth : null }
  say(p, line, wave) {
    if (p.line && !p.line.done) return
    p.line = this.sound.say(line, () => { const h = p.avatar.bones["Bip01 Head"].getPosition(); return [h.x, h.y, h.z] })
    if (wave) p.avatar.rig.gesture(p.avatar.rig.set === "f" ? "fwave" : "wave", { mask: "right" })
    return p.line
  }
  hush(p) { this.sound.stop(p.line); p.line = null }
  nearest(x, z, yaw, reach = 2.4) {
    let best = null, d = reach
    for (const p of this.list) { if (p.role === "cycle") continue; const e = hypot(p.walker.x - x, p.walker.z - z), f = abs(wrap(atan2(p.walker.x - x, p.walker.z - z) - yaw)); if (e + max(0, f - 1) * 0.5 < d) { d = e + max(0, f - 1) * 0.5; best = p } }
    return best && { p: best, d }
  }
  bell(hero) { for (const p of this.list) if (hypot(p.walker.x - hero.x, p.walker.z - hero.z) < 11) p.alert = 1.6 }
  update(dt, hero, partner) {
    this.time += dt; this.bark -= dt
    let near = 0
    for (const p of this.list) {
      if (p.role === "cycle") { this.cycle(p, dt, hero); continue }
      const w = p.walker, d = hypot(w.x - hero.x, w.z - hero.z)
      if (d < 22) near++
      if (d > 95 && (!p.mate || p.lead)) { this.settle(p, hero.x, hero.z, 45, 80); continue }
      const at = wrap(atan2(hero.x - w.x, hero.z - w.z) - w.yaw), talking = p === partner
      let body
      if (p.sitting) {
        if (p.sitting.seated && this.time > p.until && !talking) p.sitting.rise()
        body = p.sitting.step(dt)
        if (p.sitting.stage === "done") { this.leave(p); w.old = null; w.px = w.x; w.pz = w.z; w.pyaw = w.yaw; w.rest = 0; p.goal = null }
      } else if (talking || p.mate || p.role === "phone") {
        // Standing still, but turning towards whoever is being talked to.
        const want = talking ? w.yaw + at : p.mate ? atan2(p.mate.walker.x - w.x, p.mate.walker.z - w.z) : w.yaw, off = wrap(want - w.yaw), k = abs(off) > 0.25 ? max(-2.6, min(2.6, off * 4)) : 0
        p.spin = (p.spin || 0) + (k - (p.spin || 0)) * (1 - exp(-dt * 8)); w.yaw = wrap(w.yaw + p.spin * dt); w.speed = 0; w.px = w.x; w.pz = w.z; w.pyaw = w.yaw
        body = { x: w.x, z: w.z, yaw: w.yaw, speed: 0, turn: p.spin }
      } else body = this.stroll(p, dt, hero, d)
      const speaking = !!p.line && !p.line.done
      if (p.mate && p.lead) this.converse(p, dt, d, partner)
      const other = p.mate && !talking ? p.mate : null
      body.talking = speaking || (other && !(other.line && !other.line.done) && p.silentTurn) ? 1 + (p.tick & 256 ? 1 : 0) : 0
      body.listening = !body.talking && !!(talking || other)
      if (p.role === "phone" && !talking) { body.pose = p.avatar.rig.set === "f" ? "phone" : "phone"; this.phone(p, dt, d) }
      if (p.handset) p.handset.enabled = body.pose === "phone"
      if (body.sit) { if (body.talking) p.avatar.rig.gesture(p.avatar.rig.set === "f" ? "ftalk" : "talk", { mask: "right", loop: true, weight: 0.8 }); else p.avatar.rig.rest() }
      const face = other ? wrap(atan2(other.walker.x - w.x, other.walker.z - w.z) - w.yaw) : null
      body.lookYaw = talking || p.alert > 0 || (d < 4.5 && !other && abs(at) < 1.7) ? max(-1.2, min(1.2, at)) * 0.8 : face !== null ? face * 0.75 : body.lookYaw || 0
      p.alert = max(0, (p.alert || 0) - dt)
      this.react(p, d, at, hero, talking, speaking)
      const g = this.world.height(body.x, body.z); p.gy = (p.gy ?? g) + (g - (p.gy ?? g)) * (1 - exp(-dt * 11)); if (d > 40) p.gy = g
      body.y = p.gy
      // Far away people move at half rate, nobody can tell.
      p.tick++; p.late += dt
      if (d > 45 && p.tick % 2) continue
      p.avatar.mouth = this.mouth(p)
      p.avatar.update(p.late, body); p.late = 0
      if (d < 14 && body.speed > 0.4) p.avatar.rig.feet.forEach((f, k) => { if (f.locked && !p[`f${k}`]) this.sound.step(body.speed * 0.8, [w.x, 0, w.z]); p[`f${k}`] = f.locked })
    }
    this.near = near
  }
  stroll(p, dt, hero, d) {
    const w = p.walker
    if (p.sitGoal) {
      const b = p.sitGoal
      if (b.taken[p.slotGoal] && b.taken[p.slotGoal] !== p) p.sitGoal = null
      else if (hypot(b.x - w.x, b.z - w.z) < 2.4) { p.sitGoal = null; this.sit(p, b, p.slotGoal); return p.sitting.step(0) }
    } else if (!p.goal || hypot(p.goal[0] - w.x, p.goal[1] - w.z) < 1.2) {
      const b = p.role !== "jog" && this.r() < 0.3 ? this.seat(w.x, w.z, 4, 26, true) : null
      if (b && this.clear(w.x, w.z, b.x + sin(b.yaw) * 1.4, b.z + cos(b.yaw) * 1.4)) { p.sitGoal = b; p.slotGoal = this.r() < 0.5 ? 0 : 1; p.goal = [b.x + sin(b.yaw) * 1.4, b.z + cos(b.yaw) * 1.4] } else this.next(p)
    }
    let x = 0, z = 0
    if (p.goal) { const l = hypot(p.goal[0] - w.x, p.goal[1] - w.z) || 1; x = (p.goal[0] - w.x) / l; z = (p.goal[1] - w.z) / l }
    // Step aside for whoever comes the other way, wider for a bicycle that rang its bell.
    for (const o of [...this.list, { walker: hero, hero: true }]) {
      const q = o.role === "cycle" ? o.bike : o.walker; if (!q || q === w) continue
      const ex = q.x - w.x, ez = q.z - w.z, e = hypot(ex, ez), far = o.hero && hero.riding ? 4.5 + (p.alert > 0 ? 3 : 0) : 2.4
      if (e < far && e > 0.01 && ex * x + ez * z > -0.3 * e) { const k = (far - e) / far, side = ex * z - ez * x > 0 ? -1 : 1; x += z * side * k * 1.4; z -= x * side * k * 1.4 }
    }
    const l = hypot(x, z) || 1, body = w.step(dt, { x: (x / l) * p.pace, z: (z / l) * p.pace, run: p.role === "jog" })
    p.stuck = w.speed < 0.25 ? (p.stuck || 0) + dt : 0
    if (p.stuck > 1.2) { p.goal = p.sitGoal = null; w.yaw = wrap(w.yaw + 2) }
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
  phone(p, dt, d) {
    if (!p.handset) {
      p.handset = new pc.Entity("phone"); p.handset.addComponent("render", { type: "box", castShadows: false })
      const m = new pc.StandardMaterial(); m.diffuse = new pc.Color(0.02, 0.02, 0.025); m.gloss = 0.8; m.useFog = true; m.update(); p.handset.render.material = m
      p.handset.setLocalScale(0.15, 0.072, 0.009)
      p.avatar.bones["Bip01 R Hand"].addChild(p.handset); p.handset.setLocalPosition(0.105, 0.035, 0.01)
    }
    const lines = this.book.phone[p.who]
    if (!lines || d > 13 || (p.line && !p.line.done)) return
    p.wait -= dt; if (p.wait > 0) return
    p.said = ((p.said ?? -1) + 1) % lines.length; this.say(p, lines[p.said]); p.wait = p.said === lines.length - 1 ? 20 : 2.2 + this.r() * 2
  }
  // Short remarks about what the player is doing, never more than one voice at a time.
  react(p, d, at, hero, talking, speaking) {
    if (talking || speaking || this.bark > 0 || (p.mate && p.line && !p.line.done)) return
    if (hero.riding && d < 2.6 && hero.speed > 3.2) { this.say(p, p.me.bike); this.bark = 6; p.alert = 2 }
    else if (!hero.riding && d < 0.75 && hero.speed > 1 && !p.sitting) { this.say(p, p.me.mind); this.bark = 5 }
    else if (!hero.riding && d < 3.4 && abs(at) < 1.1 && this.time - p.greeted > 90 && p.role !== "phone" && !p.mate) { p.greeted = this.time; this.say(p, p.me.greet[p.tick % 2], this.r() < 0.55 && !p.sitting); this.bark = 7 }
  }
  cycle(p, dt, hero) {
    const b = p.bike, d = hypot(b.x - hero.x, b.z - hero.z)
    if (d > 110) return this.settle(p, hero.x, hero.z, 50, 85)
    if (!p.goal || hypot(p.goal[0] - b.x, p.goal[1] - b.z) < 4) this.next(p, 12, 60)
    const g = p.goal || [b.x + sin(b.yaw) * 9, b.z + cos(b.yaw) * 9], off = wrap(atan2(g[0] - b.x, g[1] - b.z) - b.yaw)
    let brake = 0
    for (const o of [...this.list, { walker: hero }]) { if (o === p) continue; const ex = o.walker.x - b.x, ez = o.walker.z - b.z, along = ex * sin(b.yaw) + ez * cos(b.yaw), side = abs(ex * cos(b.yaw) - ez * sin(b.yaw)); if (along > 0 && along < 5 && side < 0.9) { brake = along < 2.6 ? 1 : 0.35; if (!p.rang || this.time - p.rang > 6) { p.rang = this.time; if (d < 30) this.sound.bell([b.x, 1, b.z]); o.alert = 1.6 } } }
    p.stuck = b.speed < 0.4 ? (p.stuck || 0) + dt : 0; if (p.stuck > 2.5) { p.goal = null; p.stuck = 0; b.yaw = wrap(b.yaw + 1.6) }
    const s = b.step(dt, { gas: b.speed < 4.2 ? 0.55 : 0, brake, steer: max(-1, min(1, -off * 1.4)) })
    p.walker.x = b.x; p.walker.z = b.z
    if (!p.model || p.model === "loading") { p.avatar.show(false); return }
    p.down = max(0, min(1, (p.down || 0) + (s.speed < 0.5 ? dt : -dt) * 3)); s.down = p.down; s.lean -= 0.12 * p.down
    p.avatar.show(true); p.model.update(s)
    const at = wrap(atan2(hero.x - s.x, hero.z - s.z) - s.yaw)
    p.avatar.update(dt, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, turn: s.turn, effort: s.effort, ride: p.model.ride(s, d < 12 && abs(at) < 1.4 ? at * 0.6 : 0) })
  }
}

// A conversation with the player: lines alternate, both look at each other.
export class Talk {
  constructor(p, crowd, hero) {
    Object.assign(this, { p, crowd, hero, i: -1, wait: 0.35, over: false })
    crowd.hush(p); if (p.mate) crowd.hush(p.mate)
    this.lines = p.me.talk[p.topic % p.me.talk.length]; p.topic++
    crowd.sound.preload(this.lines.map((l) => l.slice(1))); p.greeted = crowd.time
    p.avatar.rig.rest()
  }
  get heroLine() { return this.now && !this.now[0] && !this.line.done ? this.line : null }
  // Returns the subtitle, or null when it is over.
  step(dt) {
    if (this.now && !this.line.done) return this.caption
    this.wait -= dt
    if (this.wait > 0) return this.caption
    this.i++; this.wait = 0.28
    this.now = this.lines[this.i]
    if (!this.now) { this.over = true; return null }
    const [who, ...line] = this.now
    if (who) this.line = this.crowd.say(this.p, line) || this.line
    else this.line = this.crowd.sound.say(line)
    this.caption = [who ? this.p.me.name : "Ty", line[1]]
    return this.caption
  }
  end(bye) { if (this.over && bye) this.crowd.say(this.p, this.p.me.bye, !this.p.sitting); else if (!this.over) { this.crowd.hush(this.p); this.crowd.sound.stop(this.heroLine) } this.over = true; this.crowd.bark = 8 }
}
