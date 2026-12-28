// 2D collision against building outlines and round obstacles.
import { inside } from "./geometry.js"
import { raised } from "./terrain.js"

const CELL = 6
const key = (i, j) => i * 100003 + j

export class World {
  constructor(city) {
    this.grid = new Map()
    this.movers = []
    this.polygons = new Map()
    this.bounds = city.bounds || []
    for (const b of city.buildings || []) {
      if (b.pass) continue
      this.addRing(b.r)
      const xs = b.r.map((p) => p[0]), zs = b.r.map((p) => p[1])
      this.cells(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (k) => {
        if (!this.polygons.has(k)) this.polygons.set(k, [])
        this.polygons.get(k).push(b)
      })
    }
    this.roads = new Map()
    for (const p of city.ground?.road || []) {
      const xs = p.r.map((q) => q[0]), zs = p.r.map((q) => q[1])
      p.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
    }
    this.road = city.ground?.road || []
  }
  cells(x0, z0, x1, z1, f) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) f(key(i, j))
  }
  put(k, item) {
    if (!this.grid.has(k)) this.grid.set(k, [])
    this.grid.get(k).push(item)
  }
  addRing(ring) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], s = { ax: a[0], az: a[1], bx: b[0], bz: b[1], r: 0 }
      this.cells(Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1, (k) => this.put(k, s))
    }
  }
  addCircle(x, z, r) {
    const s = { ax: x, az: z, bx: x, bz: z, r }
    this.cells(x - r - 1, z - r - 1, x + r + 1, z + r + 1, (k) => this.put(k, s))
  }
  // Deepest contact with a disc of radius r: distance and outward direction.
  contact(x, z, r) {
    let best = null
    for (const s of this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, l = dx * dx + dz * dz
      const t = l ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l)) : 0
      const ex = x - s.ax - dx * t, ez = z - s.az - dz * t, d = Math.hypot(ex, ez), depth = r + s.r - d
      if (depth > 1e-6 && (!best || depth > best.depth)) best = { depth, x: d ? ex / d : 1, z: d ? ez / d : 0 }
    }
    // Vehicles: boxes that move, given by centre, heading and half sizes.
    for (const m of this.movers) {
      const dx = x - m.x, dz = z - m.z, a = dx * m.s + dz * m.c, b = dx * m.c - dz * m.s, da = m.l + r - Math.abs(a), db = m.w + r - Math.abs(b)
      if (da <= 1e-6 || db <= 1e-6) continue
      const side = db < da, k = side ? Math.sign(b) || 1 : Math.sign(a) || 1, depth = Math.min(da, db)
      if (!best || depth > best.depth) best = side ? { depth, x: m.c * k, z: -m.s * k } : { depth, x: m.s * k, z: m.c * k }
    }
    return best
  }
  insideBuilding(x, z) {
    for (const b of this.polygons.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) if (inside(b.r, x, z)) return b
    return null
  }
  inBounds(x, z) { return !this.bounds.length || this.bounds.some((b) => inside(b.r, x, z) && !b.h?.some((h) => inside(h, x, z))) }
  free(x, z, r) {
    const c = this.contact(x, z, r)
    return (!c || c.depth < 0.002) && !this.insideBuilding(x, z) && this.inBounds(x, z)
  }
  // Move a disc and slide along what it meets. Always returns a free position if it started in one.
  move(x, z, dx, dz, r) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5)))
    let nx = 0, nz = 0, hit = false, edge = false
    for (let i = 0; i < steps; i++) {
      let px = x + dx / steps, pz = z + dz / steps
      for (let k = 0; k < 6; k++) {
        const c = this.contact(px, pz, r)
        if (!c) break
        hit = true
        nx = c.x; nz = c.z
        px += c.x * (c.depth + 1e-4)
        pz += c.z * (c.depth + 1e-4)
      }
      if (!this.free(px, pz, r)) { hit = true; edge = !this.inBounds(px, pz); break }
      x = px; z = pz
    }
    return { x, z, hit, nx, nz, edge }
  }
  nearestFree(x, z, r) {
    if (this.free(x, z, r)) return { x, z }
    for (let d = 0.2; d < 12; d += 0.2)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
        if (this.free(px, pz, r)) return { x: px, z: pz }
      }
    return { x, z }
  }
  // Distance to the first wall along a direction, for the camera.
  ray(x, z, dx, dz, max) {
    for (let t = 0; t <= max; t += 0.2) if (this.insideBuilding(x + dx * t, z + dz * t) ) return Math.max(0, t - 0.2)
    return max
  }
  height(x, z) {
    for (const p of this.road)
      if (x > p.box[0] && x < p.box[2] && z > p.box[1] && z < p.box[3] && inside(p.r, x, z) && !p.h.some((h) => inside(h, x, z))) return -0.12
    return raised(x, z)
  }
}
