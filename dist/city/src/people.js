// Passers-by: they stroll along the street, step around each other, and some stand and talk.
import { onBank } from "./terrain.js"
import { wrap } from "./rig.js"
import { Walker } from "./player.js"
import { random } from "./geometry.js"

export class Crowd {
  constructor(cast, names, world, city, count) {
    this.world = world
    this.r = random(19)
    this.list = []
    // Walkable spots along the promenade and both pavements.
    this.nodes = []
    for (const line of city.axis) for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (let d = 0; d < l; d += 6) for (const o of [-9, -3.5, 0, 3.5, 9]) {
        const x = a[0] + ((b[0] - a[0]) * d) / l - ((b[1] - a[1]) / l) * o, z = a[1] + ((b[1] - a[1]) * d) / l + ((b[0] - a[0]) / l) * o
        if (world.height(x, z) >= 0 && !onBank(x, z) && world.free(x, z, 0.7)) this.nodes.push([x, z])
      }
    }
    for (let i = 0; i < count; i++) {
      const p = { avatar: cast.create(names[i % names.length], { seed: 2 + i * 1.7 }), walker: new Walker(world), goal: null, pace: 0.62 + this.r() * 0.3, tick: i }
      if (i < 4) { // Two conversations by the fountain and the church.
        const [x, z, a] = [[66.5, 109.5, 0.4], [39, 63.5, 2.1]][i >> 1], s = i % 2 ? 1 : -1
        p.talk = true
        Object.assign(p.walker, { x: x + Math.sin(a) * 0.55 * s, z: z + Math.cos(a) * 0.55 * s, yaw: a + (s > 0 ? Math.PI : 0) })
        world.addCircle(p.walker.x, p.walker.z, 0.28)
      } else this.place(p, 60, 100, 6, 70)
      this.list.push(p)
    }
  }
  place(p, px, pz, near, far) {
    for (let k = 0; k < 60; k++) {
      const n = this.nodes[Math.floor(this.r() * this.nodes.length)], d = Math.hypot(n[0] - px, n[1] - pz)
      if (d < near || d > far) continue
      const s = p.walker = new Walker(this.world, n[0], n[1], this.r() * 6.28); p.goal = null; p.stuck = 0; s.speed = 0; p.avatar.rig.transition(0.01)
      return
    }
  }
  next(p) {
    const w = p.walker, ahead = p.goal ? [p.goal[0] - p.from[0], p.goal[1] - p.from[1]] : [Math.sin(w.yaw), Math.cos(w.yaw)]
    let best = null, score = -1e9
    for (let k = 0; k < 26; k++) {
      const n = this.nodes[Math.floor(this.r() * this.nodes.length)], dx = n[0] - w.x, dz = n[1] - w.z, d = Math.hypot(dx, dz)
      if (d < 6 || d > 34) continue
      const s = (dx * ahead[0] + dz * ahead[1]) / (d * (Math.hypot(...ahead) || 1)) + this.r() * 0.7
      if (s > score) { score = s; best = n }
    }
    p.from = [w.x, w.z]; p.goal = best; p.stuck = 0
  }
  update(dt, hero, camera) {
    for (const p of this.list) {
      const w = p.walker, d = Math.hypot(w.x - hero.x, w.z - hero.z)
      if (!p.talk && d > 95) { this.place(p, hero.x, hero.z, 45, 80); continue }
      let body
      if (p.talk) {
        const look = d < 3 ? Math.max(-0.9, Math.min(0.9, wrap(Math.atan2(hero.x - w.x, hero.z - w.z) - w.yaw))) : 0
        body = { x: w.x, z: w.z, yaw: w.yaw, speed: 0, turn: 0, talking: Math.sin(p.avatar.time * 0.35 + (p.tick % 2) * Math.PI) > -0.1, lookYaw: look * 0.8, lookPitch: 0 }
      } else {
        if (!p.goal || Math.hypot(p.goal[0] - w.x, p.goal[1] - w.z) < 1.2) this.next(p)
        let x = 0, z = 0
        if (p.goal) { const l = Math.hypot(p.goal[0] - w.x, p.goal[1] - w.z) || 1; x = (p.goal[0] - w.x) / l; z = (p.goal[1] - w.z) / l }
        // Step aside for whoever comes the other way.
        for (const o of [...this.list, { walker: hero }]) {
          const q = o.walker; if (q === w) continue
          const ex = q.x - w.x, ez = q.z - w.z, e = Math.hypot(ex, ez)
          if (e < 2.4 && e > 0.01 && ex * x + ez * z > 0) { const k = (2.4 - e) / 2.4, side = ex * z - ez * x > 0 ? -1 : 1; x += z * side * k * 1.4; z -= x * side * k * 1.4 }
        }
        const l = Math.hypot(x, z) || 1
        body = w.step(dt, { x: (x / l) * p.pace, z: (z / l) * p.pace, run: false })
        p.stuck = w.speed < 0.25 ? (p.stuck || 0) + dt : 0
        if (p.stuck > 1.2) { p.goal = null; w.yaw = wrap(w.yaw + 2) }
        if (d < 4) body.lookYaw = wrap(Math.atan2(hero.x - w.x, hero.z - w.z) - w.yaw) * 0.6
      }
      body.y = this.world.height(body.x, body.z)
      // Far away people move at half rate, nobody can tell.
      p.tick++
      p.late = (p.late || 0) + dt
      if (d > 45 && p.tick % 2) continue
      p.avatar.update(p.late, body); p.late = 0
    }
  }
}
