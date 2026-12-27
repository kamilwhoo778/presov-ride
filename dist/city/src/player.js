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
    const m = Math.min(1, Math.hypot(input.x, input.z)), want = m > 0.08 ? Math.atan2(input.x, input.z) : this.yaw, off = wrap(want - this.yaw)
    let target = m > 0.08 ? (input.run ? SPEED.run + (SPEED.sprint - SPEED.run) * this.push : SPEED.walk) * (0.45 + 0.55 * m) : 0
    // Turn on the spot first when asked to go backwards, slow down for sharp corners.
    const sharp = Math.abs(off)
    if (this.speed < 0.5 && sharp > 1.2) target *= 0.12
    else target *= 1 - 0.55 * Math.min(1, Math.max(0, sharp - 0.5) / 1.6)
    const rate = target > this.speed ? (input.run ? 3.6 : 2.7) : this.speed > 2 ? 5.2 : 3.4
    this.speed += Math.max(-rate * STEP, Math.min(rate * STEP, target - this.speed))
    if (this.speed < 0.02 && !target) this.speed = 0
    const limit = this.speed < 0.5 ? 4.6 : 6.4 - Math.min(3, this.speed * 0.75), wish = m > 0.08 ? Math.max(-limit, Math.min(limit, off * 9)) : 0
    this.turn += (wish - this.turn) * (1 - Math.exp(-STEP * 14))
    this.yaw = wrap(this.yaw + this.turn * STEP)
    if (!this.speed) return
    const dx = Math.sin(this.yaw) * this.speed * STEP, dz = Math.cos(this.yaw) * this.speed * STEP
    const r = this.world.move(this.x, this.z, dx, dz, RADIUS), moved = Math.hypot(r.x - this.x, r.z - this.z)
    this.edge = r.edge ? 1 : Math.max(0, this.edge - STEP)
    // Legs follow the distance really covered, so walking into a wall does not moonwalk.
    if (r.hit) this.speed += (Math.min(this.speed, moved / STEP) - this.speed) * 0.12
    this.x = r.x
    this.z = r.z
  }
}
