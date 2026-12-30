// Third-person camera for walking and riding, and the handlebar view.
import { wrap, qrot, qmul, qaxis } from "./rig.js"
const damp = (dt, k) => 1 - Math.exp(-dt * k), mix = (a, b, t) => a + (b - a) * t

export class Eye {
  constructor(entity, world) {
    Object.assign(this, { entity, world, yaw: 0, pitch: 0.06, dist: 3.7, first: true, idle: 9, back: 0, shake: 0, time: 0, clear: 3.7, pos: null, target: null, fov: 58, zoom: 1 })
  }
  look(dx, dy) { this.yaw = wrap(this.yaw - dx); this.pitch = Math.max(-0.62, Math.min(0.75, this.pitch + dy)); this.idle = 0 }
  snap(yaw) { this.yaw = yaw; this.free = 0; this.pos = null; this.target = null }
  // subject: { x, y, z, yaw, speed, riding, head: [x,y,z], quat }
  update(dt, s, glance) {
    this.time += dt; this.idle += dt
    this.back = mix(this.back, glance ? 1 : 0, damp(dt, 9))
    if (s.inside) {
      // Standing in a vehicle: the view turns with it.
      this.yaw = wrap(this.yaw + wrap(s.inside.yaw - (this.with ?? s.inside.yaw))); this.with = s.inside.yaw
      const c = this.entity.camera; c.nearClip = 0.08; this.fov = mix(this.fov, 66, damp(dt, 4)); c.fov = this.fov; this.pos = this.target = null
      this.entity.setPosition(s.x, s.y + 1.64 + Math.sin(this.time * 9) * 0.0016 * s.inside.v, s.z); this.aim(this.yaw + this.back * Math.PI, this.pitch, 0); return
    }
    this.with = undefined
    const cam = this.entity.camera, first = s.riding && this.first && !s.still, wide = Math.min(1, s.speed / 9)
    let fov = first ? 66 + wide * 7 : 52 + wide * 7
    if (innerWidth < innerHeight) fov += 12
    cam.nearClip = first ? 0.36 : 0.08
    this.fov = mix(this.fov, fov, damp(dt, 4)); cam.fov = this.fov
    if (first) {
      // The head stays level and looks a little into the turn; the mouse looks around and drifts home again.
      this.side = wrap(this.yaw - s.yaw)
      if (this.idle > 1.2) { this.side *= 1 - damp(dt, 2.2); this.pitch = mix(this.pitch, 0.1, damp(dt, 2)) }
      this.side = Math.max(-1.9, Math.min(1.9, this.side)); this.yaw = wrap(s.yaw + this.side)
      const y = this.yaw + this.back * 2.6 + s.turn * 0.1, bump = s.speed * 0.0011 * (Math.sin(this.time * 31) + Math.sin(this.time * 47.3))
      const e = qrot(s.quat, [-0.2, 1.62, 0])
      this.entity.setPosition(s.x + e[0], s.y + e[1] + bump, s.z + e[2])
      this.aim(y, this.pitch + 0.3, -s.lean * 0.3)
      this.pos = null
      return
    }
    if (s.speed > 0.4 && this.idle > (s.riding ? 0.9 : 2.2)) { this.yaw = wrap(this.yaw + wrap(s.yaw - this.yaw) * damp(dt, s.riding ? 2.6 : 0.9)); this.pitch = mix(this.pitch, 0.09, damp(dt, 0.9)) }
    const yaw = this.yaw + this.back * Math.PI, want = (s.riding ? 4.3 + wide * 1.1 : 3.7 + Math.min(1, s.speed / 3.5) * 0.6) * this.zoom, high = s.riding ? 1.3 : s.seated ? 0.95 : 1.22
    if (!this.target) this.target = [s.x, s.y + high, s.z]
    const k = damp(dt, 14); this.target[0] = mix(this.target[0], s.x, k); this.target[1] = mix(this.target[1], s.y + high, damp(dt, 8)); this.target[2] = mix(this.target[2], s.z, k)
    const cp = Math.cos(this.pitch), sx = Math.sin(yaw), sz = Math.cos(yaw), wide2 = s.riding ? 0.2 : 0.42
    // Right of the subject is (-cos, sin) when looking along (sin, cos). With a wall at that shoulder the camera
    // moves in behind the head instead of starting its view inside the wall.
    const side = Math.max(0, Math.min(wide2, this.world.ray(this.target[0], this.target[2], -sz, sx, wide2 + 0.3) - 0.3))
    this.arm = this.arm === undefined || side < this.arm ? side : mix(this.arm, side, damp(dt, 3))
    const px = this.target[0] - sz * this.arm, pz = this.target[2] + sx * this.arm
    const free = this.world.ray(px, pz, -sx, -sz, want + 0.4), room = Math.max(0.45, free - 0.4)
    // Pull in fast but not in one jump: the 0.4 m kept free behind the camera allows up to 0.3 m of easing.
    this.clear = room < this.clear ? Math.max(room, Math.min(room + 0.3, free - 0.1, mix(this.clear, room, damp(dt, 18)))) : mix(this.clear, room, damp(dt, 3))
    const d = Math.min(want, this.clear)
    const sway = 0.006, x = px - sx * cp * d, z = pz - sz * cp * d, y = Math.min(this.world.lid(px - sx * cp * d, pz - sz * cp * d) - 0.25, Math.max(0.22 + (s.level ? s.y : 0), this.target[1] + 0.1 + Math.sin(this.pitch) * d))
    const talk = this.converse(dt, s), t = this.near * this.near * (3 - 2 * this.near), at = talk ? [mix(x, talk[0], t), mix(y, talk[1], t), mix(z, talk[2], t)] : [x, y, z]
    this.entity.setPosition(at[0], at[1] + Math.sin(this.time * 0.9) * sway, at[2])
    this.aim(yaw, this.pitch, s.riding ? -s.lean * 0.12 : 0)
  }
  // In a conversation the camera moves past the shoulder so that the other face is in view, left of the answers.
  converse(dt, s) {
    const on = s.partner && this.idle > 1.2 && !s.riding
    this.near = Math.max(0, Math.min(1, (this.near || 0) + (on ? dt / 1.1 : -dt / 0.7)))
    if (s.partner) this.met = s.partner; if (!this.met || !this.near) return null
    const [qx, qz] = this.met, l = Math.hypot(qx - s.x, qz - s.z) || 1, fx = (qx - s.x) / l, fz = (qz - s.z) / l
    if (on && this.near < 0.05) this.hand = [1, -1].map((h) => [h, this.world.ray(s.x, s.z, (fz * h * 1.2 - fx * 1.6) / 2, (-fx * h * 1.2 - fz * 1.6) / 2, 2.3)]).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]
    const [h, room] = this.hand || [1, 2.3], k = Math.min(1, Math.max(0.3, (room - 0.3) / 2)), x = s.x + (fz * h * 1.2 - fx * 1.6) * k, z = s.z + (-fx * h * 1.2 - fz * 1.6) * k
    if (on) { const yaw = Math.atan2(qx - x, qz - z) - (innerWidth > innerHeight ? 0.27 : 0); this.yaw = wrap(this.yaw + wrap(yaw - this.yaw) * damp(dt, 4)); this.pitch = mix(this.pitch, 0.04, damp(dt, 4)) }
    return [x, s.y + (s.seated ? 1.25 : 1.58), z]
  }
  aim(yaw, pitch, roll) { this.entity.setRotation(...qmul(qaxis(0, 1, 0, yaw + Math.PI), qmul(qaxis(1, 0, 0, -pitch), qaxis(0, 0, 1, roll)))) }
}
