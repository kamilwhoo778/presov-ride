// Free-roam bicycle. Units and turning limits follow Motion Lab's solver.
import { wrap } from "./rig.js"
import { STEP } from "./player.js"
export const WHEELBASE = 1.117, WHEEL = 0.34, RADIUS = 0.42
const DEVELOPMENT = 4.6 // metres per crank revolution

export class Bike {
  constructor(world, x = 0, z = 0, yaw = 0) {
    this.world = world
    Object.assign(this, { x, z, yaw, speed: 0, steer: 0, lean: 0, leanV: 0, crank: 0, spin: 0, rest: 0, impact: 0, effort: 0, edge: 0, turn: 0 })
    this.y = this.yf = this.yr = world.height(x, z)
    this.old = this.snap()
  }
  snap() { return { x: this.x, z: this.z, yaw: this.yaw, lean: this.lean, steer: this.steer, crank: this.crank, spin: this.spin } }
  // input: { gas 0..1, brake 0..1, steer -1..1 (right positive) }
  step(dt, input) {
    this.rest += Math.min(dt, 0.1)
    while (this.rest >= STEP) { this.rest -= STEP; this.old = this.snap(); this.tick(input) }
    const a = this.rest / STEP, o = this.old, mix = (k) => o[k] + (this[k] - o[k]) * a
    const yaw = o.yaw + wrap(this.yaw - o.yaw) * a, x = mix("x"), z = mix("z"), s = Math.sin(yaw), c = Math.cos(yaw), k = 1 - Math.exp(-Math.min(dt, 0.1) * (8 + this.speed * 6))
    this.yf += (this.world.height(x + s * 0.56, z + c * 0.56) - this.yf) * k
    this.yr += (this.world.height(x - s * 0.56, z - c * 0.56) - this.yr) * k
    return { x, z, y: (this.yf + this.yr) / 2, pitch: Math.atan2(this.yr - this.yf, WHEELBASE), yaw, lean: mix("lean"), steer: mix("steer"), crank: mix("crank"), spin: mix("spin"), speed: this.speed, turn: this.turn, effort: this.effort }
  }
  tick(input) {
    const v = this.speed, gas = input.brake ? 0 : input.gas
    this.effort += (gas - this.effort) * (1 - Math.exp(-STEP * 8))
    this.speed = Math.max(0, v + STEP * (this.effort * Math.min(2.3, 11 / Math.max(v, 1.4)) * (v > 9 ? 0.25 : 1) - input.brake * 5.6 - (v > 0.02 ? 0.09 : 0) - 0.011 * v * v))
    // Up to 0.6 g of cornering (a lean of about 31 degrees) and a quick bar, so the bicycle carves instead of drifting wide.
    const most = Math.min(0.62, Math.atan((WHEELBASE * 5.9) / (v * v + 0.5)))
    this.steer += (input.steer * most - this.steer) * (1 - Math.exp(-STEP * (v > 4 ? 7 : 9.5)))
    this.turn = (-this.speed * Math.tan(this.steer)) / WHEELBASE
    this.yaw = wrap(this.yaw + this.turn * STEP)
    const target = Math.atan((-this.turn * this.speed) / 9.81)
    this.leanV += ((target - this.lean) * 90 - this.leanV * 15) * STEP
    this.lean += this.leanV * STEP
    this.spin += (this.speed * STEP) / WHEEL
    if (this.effort > 0.05) this.crank += ((this.speed * STEP) / DEVELOPMENT) * 6.2832
    this.impact *= Math.exp(-STEP * 6)
    if (!this.speed && this.yaw === this.faced) return
    this.faced = this.yaw
    const r = this.world.move(this.x, this.z, Math.sin(this.yaw) * this.speed * STEP, Math.cos(this.yaw) * this.speed * STEP, RADIUS)
    // Both wheels are solid as well: they stop at walls and plinths and swing the bicycle aside.
    for (const k of [0.56, -0.56]) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), w = this.world.contact(r.x + s * k, r.z + c * k, 0.33)
      if (!w || w.depth < 0.001) continue
      const m = this.world.move(r.x, r.z, w.x * w.depth, w.z * w.depth, RADIUS); r.x = m.x; r.z = m.z
      this.yaw = wrap(this.yaw + (Math.sign(k) * (w.x * c - w.z * s) * w.depth) / 0.56)
      if (k > 0) { r.hit = true; r.nx = w.x; r.nz = w.z }
    }
    if (r.hit) {
      const into = Math.max(0, -(r.nx * Math.sin(this.yaw) + r.nz * Math.cos(this.yaw)))
      this.impact = Math.max(this.impact, Math.min(1, into * this.speed * 0.25))
      this.speed *= 1 - 0.75 * into * into - 0.004
      // Glance off instead of sticking.
      if (into < 0.85 && into > 0.02) this.yaw = wrap(this.yaw + Math.sign(Math.sin(this.yaw) * r.nz * -1 + Math.cos(this.yaw) * r.nx) * into * 0.06)
      if (r.edge || into > 0.85) this.speed = Math.min(this.speed, 0.25)
      if (into > 0.3 && this.speed < 1 && Math.abs(input.steer) > 0.1) this.back = 0.45
    }
    // Wedged against something: the rider pushes back with a foot and turns the bicycle the way they steer.
    if (this.back > 0 && Math.abs(input.steer) > 0.1) {
      this.back -= STEP; this.speed = 0; this.yaw = wrap(this.yaw - input.steer * STEP * 1.6)
      const m = this.world.move(r.x, r.z, -Math.sin(this.yaw) * 0.7 * STEP, -Math.cos(this.yaw) * 0.7 * STEP, RADIUS); r.x = m.x; r.z = m.z
    } else this.back = 0
    // Wedged with a wheel in a corner the push-out can cancel the ride without any head-on hit: the speed follows the
    // ground really covered, so the wheels do not spin up against a wall.
    const meant = this.speed * STEP, moved = Math.hypot(r.x - this.x, r.z - this.z)
    if (meant > 0.002 && !(this.back > 0) && moved < meant * 0.5) this.speed += (moved / STEP - this.speed) * 0.1
    this.edge = r.edge ? 1 : Math.max(0, this.edge - STEP)
    this.x = r.x
    this.z = r.z
  }
}
export function dismount(world, bike) {
  const s = Math.sin(bike.yaw), c = Math.cos(bike.yaw)
  // Left side first, as most people do.
  for (const [side, back] of [[0.72, 0], [-0.72, 0], [0.72, 0.5], [0, 1.2]]) {
    const x = bike.x + c * side - s * back, z = bike.z - s * side - c * back
    if (world.free(x, z, 0.31)) return { x, z }
  }
  return world.nearestFree(bike.x, bike.z, 0.31)
}
