// Scripted movement shared by the player and the passers-by: walking to a spot, sitting on a bench,
// getting on and off the bicycle. Each script yields the same "body" the animation rig understands.
import { wrap } from "./rig.js"
const { sin, cos, min, max, abs, hypot, atan2, exp } = Math
const clamp = (v, a, b) => max(a, min(b, v)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }

// Walk p towards a point without the collision solver, for the last metre up to a bench or the bicycle.
export function approach(p, x, z, dt, pace = 1.15, stop = true) {
  const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz)
  if (d < 0.05) { p.speed *= exp(-dt * 12); if (p.speed < 0.1) p.speed = 0; p.turn = 0; return !stop || p.speed === 0 }
  const off = wrap(atan2(dx, dz) - p.yaw), turn = clamp(off * 7, -4.2, 4.2)
  p.turn += (turn - p.turn) * (1 - exp(-dt * 12))
  p.yaw = wrap(p.yaw + clamp(p.turn * dt, -abs(off), abs(off)))
  // Slow down gradually the further there is to turn, rather than all at once.
  const want = (stop ? min(pace, d * 3 + 0.14) : pace) * (1 - 0.85 * smooth((abs(off) - 0.7) / 0.6))
  p.speed += clamp(want - p.speed, -3.6 * dt, 2.7 * dt)
  // Close in on the point exactly even while the last bit of turning happens.
  const m = min(d, p.speed * dt), k = d < 0.35 ? 1 : 0
  p.x += (k ? dx / d : sin(p.yaw)) * m; p.z += (k ? dz / d : cos(p.yaw)) * m
  return !stop && d < 0.3
}
// Face a direction with captured turning steps.
export class Turn {
  constructor(rig, p, yaw) {
    this.from = p.yaw; this.by = wrap(yaw - p.yaw); this.rig = rig; this.t = 0
    const big = abs(this.by) > 2.1, name = `turn${this.by > 0 ? "L" : "R"}${big ? "2" : ""}`, c = rig.clips.clips[name]
    if (abs(this.by) > 0.5) { rig.play(name, 1.25); this.clip = c; this.a = c.turn[c.from ?? 0]; this.b = c.turn[c.to ?? c.frames - 1] }
  }
  step(p, dt) {
    this.t += dt
    let k
    if (this.clip) { const a = this.rig.action, f = a?.name === this.clip.name ? a.frame : 1e9, i = min(this.clip.frames - 1, Math.floor(f)); k = f > 1e8 ? 1 : clamp((this.clip.turn[i] - this.a) / (this.b - this.a), 0, 1) }
    else k = smooth(this.t / 0.35)
    p.speed = 0; p.turn = 0
    p.yaw = wrap(this.from + this.by * k)
    this.k = k
    return k >= 1
  }
}

export const REACH = 0.4 // hips behind the ankles once seated
export class Sitting {
  // bench: { x, y, z, yaw }, side: metres along the seat, p: { x, z, yaw, speed, turn }
  constructor(bench, side, rig, p, instant = false) {
    Object.assign(this, { bench, side, rig, p, stage: "walk", time: 0 })
    const at = (x, z) => [bench.x + cos(bench.yaw) * x + sin(bench.yaw) * z, bench.z - sin(bench.yaw) * x + cos(bench.yaw) * z]
    this.feet = at(side, REACH - 0.05)
    const dx = p.x - bench.x, dz = p.z - bench.z, lx = cos(bench.yaw) * dx - sin(bench.yaw) * dz, lz = sin(bench.yaw) * dx + cos(bench.yaw) * dz
    this.path = [at(side, 0.56)]
    // Coming from behind: around the nearer end of the bench first.
    if (lz < 0.45) { const s = Math.sign(lx || 1) * 1.35; this.path.unshift(at(s, 0.75)); if (abs(lx) < 1.2) this.path.unshift(at(s, -0.5)) }
    this.exit = at(side, 1.04) // far enough to be clear of the seat, the last 30 cm are not walked
    const c = rig.clips.clips[rig.set === "f" ? "fseat" : "seat"]
    this.hip = [0, c.hips[0][1] + bench.y * 0, -REACH]
    if (instant) { this.stage = "seated"; Object.assign(p, { x: this.feet[0], z: this.feet[1], yaw: bench.yaw, speed: 0, turn: 0 }) }
  }
  get seated() { return this.stage === "seated" }
  rise() { if (this.stage === "seated") { this.stage = "up"; this.rig.play("standup", 1.1) } else if (this.stage === "walk") this.stage = "done" }
  step(dt) {
    const p = this.p; this.time += dt
    if (this.stage === "walk") {
      if (this.time > 9) this.stage = "done"
      const [x, z] = this.path[0]
      if (approach(p, x, z, dt, 1.15, this.path.length === 1)) { this.path.shift(); if (!this.path.length) { this.stage = "turn"; this.turn = new Turn(this.rig, p, this.bench.yaw); this.at = [p.x, p.z] } }
    } else if (this.stage === "turn") {
      const done = this.turn.step(p, dt), k = smooth(this.turn.k)
      p.x = this.at[0] + (this.feet[0] - this.at[0]) * k; p.z = this.at[1] + (this.feet[1] - this.at[1]) * k
      if (done) { this.stage = "down"; this.rig.play("sitdown", 1.15) }
    } else if (this.stage === "down") { if (this.rig.action?.name !== "sitdown") this.stage = "seated" }
    else if (this.stage === "up") { if (this.rig.action?.name !== "standup") { this.stage = "leave"; this.time = 0 } }
    else if (this.stage === "leave") { if (approach(p, ...this.exit, dt, 1.1, false) || this.time > 2) this.stage = "done" }
    const sitting = this.stage === "down" || this.stage === "seated" || this.stage === "up"
    return { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, turn: p.turn, sit: sitting ? { hip: this.hip } : null }
  }
}

// Getting on: walk to the left of the bicycle, take the handlebar, swing the right leg over, sit down.
export const MOUNT = 1.7
export class Boarding {
  constructor(bike, rig, p, world) {
    Object.assign(this, { bike, rig, p, stage: "walk", time: 0, u: 0 })
    const s = sin(bike.yaw), c = cos(bike.yaw), spot = (x, z) => [x + c * 0.44 - s * 0.02, z - s * 0.44 - c * 0.02], room = (x, z) => world.free(...spot(x, z), 0.27)
    // Leaning too close to a wall: pull the bicycle out first, until there is room to stand on its left.
    this.from = this.to = [bike.x, bike.z]
    if (!room(bike.x, bike.z)) for (let d = 0.1; d < 1.5 && this.to === this.from; d += 0.1) for (const [a, b] of [[-1, 0], [-0.7, 0.7], [-0.7, -0.7], [0, 1], [0, -1]]) {
      const x = bike.x + (c * a + s * b) * d, z = bike.z + (c * b - s * a) * d
      if (world.free(x, z, 0.42) && room(x, z)) { this.to = [x, z]; break }
    }
    this.spot = spot(...this.to); bike = { x: this.to[0], z: this.to[1], yaw: bike.yaw }
    // Walk around the bicycle when standing on its right.
    const dx = p.x - bike.x, dz = p.z - bike.z, right = -(dx * c - dz * s), ahead = dx * s + dz * c
    this.path = [this.spot]
    if (right > -0.1) {
      const round = (e) => { const w = [[bike.x + c * 0.55 + s * e, bike.z - s * 0.55 + c * e]]; if (abs(ahead) < 1.1) w.unshift([bike.x - c * 0.6 + s * e, bike.z + s * 0.6 + c * e]); return w }
      const way = (ahead > 0 ? [1.35, -1.35] : [-1.35, 1.35]).map(round).find((w) => w.every(([x, z]) => world.free(x, z, 0.2)))
      if (way) this.path.unshift(...way)
    }
  }
  step(dt) {
    const p = this.p; this.time += dt
    if (this.to !== this.from && this.stage !== "swing") { const k = min(1, this.time / 0.9), e = k * k * (3 - 2 * k); this.bike.x = this.from[0] + (this.to[0] - this.from[0]) * e; this.bike.z = this.from[1] + (this.to[1] - this.from[1]) * e; if (k < 1) return { x: p.x, z: p.z, yaw: p.yaw, speed: 0, turn: 0 } }
    if (this.stage === "walk") {
      if (!this.path.length || this.time > 7) this.stage = "swing"
      else if (approach(p, ...this.path[0], dt, 1.25, this.path.length === 1)) { this.path.shift(); if (!this.path.length) { this.stage = "turn"; this.turn = new Turn(this.rig, p, this.bike.yaw) } }
    } else if (this.stage === "turn") { if (this.turn.step(p, dt)) this.stage = "swing" }
    if (this.stage === "swing") { this.u = min(1, this.u + dt / MOUNT); return null }
    return { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, turn: p.turn }
  }
}
