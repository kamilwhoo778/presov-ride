// Walking controller. Pure state at a fixed 120 Hz step, so it behaves the same at any frame rate.
import { wrap } from "./rig.js"
export const STEP = 1 / 120
export const SPEED = { walk: 1.38, run: 3.4, sprint: 5.2 }
const RADIUS = 0.3

export class Walker {
  constructor(world, x = 0, z = 0, yaw = 0) {
    this.world = world
    Object.assign(this, { x, z, yaw, speed: 0, turn: 0, rest: 0, edge: 0, turning: null, px: x, pz: z, pyaw: yaw })
  }
  // input: { x, z } desired direction in world space (length 0..1) and run flag
  step(dt, input) {
    this.rest += Math.min(dt, 0.1)
    while (this.rest >= STEP) { this.rest -= STEP; this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; this.tick(input) }
    const a = this.rest / STEP
    return { x: this.px + (this.x - this.px) * a, z: this.pz + (this.z - this.pz) * a, yaw: this.pyaw + wrap(this.yaw - this.pyaw) * a, speed: this.speed, turn: this.turn }
  }
  tick(input) {
    // Keep running and it builds up into a sprint.
    this.push = input.run && this.speed > 3 ? Math.min(1, (this.push || 0) + STEP / 1.6) : Math.max(0, (this.push || 0) - STEP * 2)
    let ix = input.x, iz = input.z, along = 1
    // Pushing into a wall at a slant turns into walking along it, at the speed the slant leaves.
    const n = this.touch
    if (n) { const into = ix * n[0] + iz * n[1], l = Math.hypot(ix, iz); if (into < 0 && l > 0.08) { const tx = ix - n[0] * into, tz = iz - n[1] * into, t = Math.hypot(tx, tz); if (t > 0.4 * l) { along = t / l; ix = tx / along; iz = tz / along } } }
    const m = Math.min(1, Math.hypot(ix, iz)), want = m > 0.08 ? Math.atan2(ix, iz) : this.yaw, off = wrap(want - this.yaw)
    let target = m > 0.08 ? (input.run ? SPEED.run + (SPEED.sprint - SPEED.run) * this.push : SPEED.walk) * (0.45 + 0.55 * m) * along : 0
    // Turn on the spot first when asked to go backwards, slow down for sharp corners.
    const sharp = Math.abs(off)
    if (this.speed < 0.5 && sharp > 1.2) target *= 0.12
    else target *= 1 - 0.55 * Math.min(1, Math.max(0, sharp - 0.5) / 1.6)
    // Up against a wall people stop and stand; turning away lets them go on.
    if (this.wall !== undefined) { if (m < 0.08 || Math.abs(wrap(this.yaw - this.wall)) > 0.12 || sharp > 0.2) this.wall = undefined; else target = 0 }
    // Quick off the mark and quick to plant the feet when the stick or key is let go; easing between gaits stays gentle.
    // Passers-by may ask for their own, softer rates (input.accel, input.decel).
    const rate = target > this.speed ? input.accel || (input.run ? 4.6 : 3.4) : input.decel || (target ? (this.speed > 2 ? 5.2 : 3.4) : this.speed > 2 ? 8.5 : 5)
    this.speed += Math.max(-rate * STEP, Math.min(rate * STEP, target - this.speed))
    if (this.speed < 0.02 && !target) this.speed = 0
    const limit = this.speed < 0.5 ? 4.6 : 6.4 - Math.min(3, this.speed * 0.75), wish = m > 0.08 ? Math.max(-limit, Math.min(limit, off * 9)) : 0
    this.turn += (wish - this.turn) * (1 - Math.exp(-STEP * 14))
    this.yaw = wrap(this.yaw + this.turn * STEP)
    if (!this.speed) return
    const dx = Math.sin(this.yaw) * this.speed * STEP, dz = Math.cos(this.yaw) * this.speed * STEP
    const r = this.world.move(this.x, this.z, dx, dz, RADIUS), before = this.speed * STEP
    // Room for the toes and a swinging arm in front of the body.
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), w = this.world.contact(r.x + s * 0.17, r.z + c * 0.17, RADIUS)
    if (w && w.depth > 0.001) {
      const m = this.world.move(r.x, r.z, w.x * Math.min(w.depth, 0.03), w.z * Math.min(w.depth, 0.03), RADIUS); r.x = m.x; r.z = m.z
      // Only a flat wall ahead stops on the spot. Posts and fences of posts are judged by the progress check below,
      // since the normal of a round post points straight back at whoever passes it at any angle.
      if (!w.round && w.x * s + w.z * c < -0.9) { this.wall = this.yaw; this.speed *= 0.8 }
    }
    this.edge = r.edge ? 1 : Math.max(0, this.edge - STEP)
    // Legs follow the distance really covered, so walking into a wall does not moonwalk.
    const moved = Math.hypot(r.x - this.x, r.z - this.z)
    // In a corner the pushes can cancel out, so progress is judged over a sixth of a second.
    this.way = (this.way || 0) + before; this.ticks = (this.ticks || 0) + 1
    if (this.ticks >= 20) { if (this.mark && this.way > 0.02 && Math.hypot(r.x - this.mark[0], r.z - this.mark[1]) < this.way * 0.25) this.wall = this.yaw; this.mark = [r.x, r.z]; this.way = this.ticks = 0 }
    if (r.hit || moved < before * 0.8) this.speed += (Math.min(this.speed, moved / STEP) - this.speed) * 0.12
    // Smoothed normal of what the body leans on; a row of posts averages out to the line of the fence.
    const hx = r.hit ? r.nx : w && w.depth > 0.001 ? w.x : 0, hz = r.hit ? r.nz : w && w.depth > 0.001 ? w.z : 0
    if (hx || hz) { const o = this.touch || [hx, hz], x = o[0] + (hx - o[0]) * 0.25, z = o[1] + (hz - o[1]) * 0.25, l = Math.hypot(x, z) || 1; this.touch = [x / l, z / l]; this.free = 0 }
    else if (this.touch && ++this.free > 12) this.touch = null
    this.x = r.x
    this.z = r.z
  }
}
