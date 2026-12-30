// 2D collision against building outlines and round obstacles.
import { within } from "./rooms.js"
import { inside } from "./geometry.js"
import { raised } from "./terrain.js"
import { passages } from "./passages.js"

const CELL = 6
const key = (i, j) => i * 100003 + j

// Exact same crossing rule as inside(), indexed by horizontal strips. The
// main road alone has hundreds of edges and is sampled by every foot and tyre.
function crossingTest(ring) {
  const bands = new Map()
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, z] = ring[i], [u, v] = ring[j]
    if (z === v) continue
    for (let k = Math.floor(Math.min(z, v) / CELL); k < Math.ceil(Math.max(z, v) / CELL); k++) {
      if (!bands.has(k)) bands.set(k, [])
      bands.get(k).push(x, z, u, v)
    }
  }
  return (x, z) => {
    const edges = bands.get(Math.floor(z / CELL))
    let hit = false
    if (edges) for (let i = 0; i < edges.length; i += 4) {
      const a = edges[i], b = edges[i + 1], c = edges[i + 2], d = edges[i + 3]
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit
    }
    return hit
  }
}
function polygonTest(p) {
  const outer = crossingTest(p.r), holes = (p.h || []).map(crossingTest)
  return (x, z) => {
    if (!outer(x, z)) return false
    for (const hole of holes) if (hole(x, z)) return false
    return true
  }
}

export class World {
  constructor(city) {
    this.grid = new Map()
    this.movers = []
    this.rooms = []
    this.level = 0      // floor of whoever is being moved right now
    this.closed = false // doors stay shut for bicycles
    this.polygons = new Map()
    this.bounds = city.bounds || []
    for (const b of city.buildings || []) {
      if (b.pass) continue
      this.addRing(b.r, b)
      const xs = b.r.map((p) => p[0]), zs = b.r.map((p) => p[1])
      this.cells(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (k) => {
        if (!this.polygons.has(k)) this.polygons.set(k, [])
        this.polygons.get(k).push(b)
      })
    }
    this.roadTests = []
    for (const p of city.ground?.road || []) {
      const xs = p.r.map((q) => q[0]), zs = p.r.map((q) => q[1])
      this.roadTests.push(polygonTest(p))
      p.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
    }
    this.road = city.ground?.road || []
    for (const [room, b] of passages(city)) this.addRoom(room, b)
    // Passage preparation extends the map at Floriánova brána.
    this.boundTests = this.bounds.map(polygonTest)
  }
  cells(x0, z0, x1, z1, f) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) f(key(i, j))
  }
  put(k, item) {
    if (!this.grid.has(k)) this.grid.set(k, [])
    this.grid.get(k).push(item)
  }
  addRing(ring, own) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], s = { ax: a[0], az: a[1], bx: b[0], bz: b[1], r: 0, own }
      this.cells(Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1, (k) => this.put(k, s))
    }
  }
  addCircle(x, z, r) {
    const s = { ax: x, az: z, bx: x, bz: z, r }
    this.cells(x - r - 1, z - r - 1, x + r + 1, z + r + 1, (k) => this.put(k, s))
  }
  // Opens a building: its outline gives way to the edges of the floor inside.
  addRoom(room, b) {
    b.room = room; room.house = b; this.rooms.push(room)
    const shut = new Map(), file = (map, s) => this.cells(Math.min(s.ax, s.bx) - s.r - 1, Math.min(s.az, s.bz) - s.r - 1, Math.max(s.ax, s.bx) + s.r + 1, Math.max(s.az, s.bz) + s.r + 1, (k) => { if (!map.has(k)) map.set(k, []); map.get(k).push(s) })
    for (const [k, list] of this.grid) { const own = list.filter((s) => s.own === b); if (own.length) { shut.set(k, own); this.grid.set(k, list.filter((s) => s.own !== b)) } }
    room.shut = shut
    room.walls = room.floors.map((f, level) => { const map = new Map(); for (const [a, q] of room.edges(level)) file(map, { ax: a[0], az: a[1], bx: q[0], bz: q[1], r: 0 }); for (const [x, z, r] of f.posts || []) file(map, { ax: x, az: z, bx: x, bz: z, r }); return map })
    return room
  }
  // Height of the ceiling for the camera.
  lid(x, z) { for (const r of this.rooms) if (r.view(x, z, this.level)) { const f = r.floors[this.level]; return within(f.tall, x, z) ? 1e9 : f.ceiling } return 1e9 }
  roomAt(x, z, level = this.level) { for (const r of this.rooms) if (r.has(x, z, level)) return r; return null }
  // Which floor somebody is on after a step: stairs and escalators change it halfway.
  track(x, z, level) { for (const r of this.rooms) { const q = r.near(x, z) && r.ramp(x, z, level); if (q && q.r.from !== q.r.to) return q.s > q.r.l / 2 ? q.r.to : q.r.from } return level }
  stairs(x, z) { for (const r of this.rooms) { const q = r.near(x, z) && r.ramp(x, z, this.level); if (q && q.r.drive) return q.r } return null }
  // Deepest contact with a disc of radius r: distance and outward direction.
  contact(x, z, r) {
    let best = null
    const cell = key(Math.floor(x / CELL), Math.floor(z / CELL)), look = (list) => { for (const s of list || []) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, l = dx * dx + dz * dz
      const t = l ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l)) : 0
      const ex = x - s.ax - dx * t, ez = z - s.az - dz * t, d = Math.hypot(ex, ez), depth = r + s.r - d
      // A post or tree (round, small) gives a normal that turns as you pass it; walls and big basins do not.
      if (depth > 1e-6 && (!best || depth > best.depth)) best = { depth, x: d ? ex / d : 1, z: d ? ez / d : 0, round: !l && s.r < 1 }
    } }
    if (!this.level) look(this.grid.get(cell))
    for (const m of this.rooms) if (m.near(x, z, 1)) look((this.closed && !m.open ? m.shut : m.walls[this.level])?.get(cell))
    if (this.level) return best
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
    if (this.level) return this.roomAt(x, z) ? null : this.rooms[0]?.house || null
    for (const b of this.polygons.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) if (inside(b.r, x, z) && ((this.closed && !b.room?.open) || !b.room?.has(x, z, 0))) return b
    return null
  }
  inBounds(x, z) { return !this.bounds.length || this.boundTests.some((test) => test(x, z)) }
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
    const room = this.rooms.find((r) => r.near(x, z) && r.view(x, z, this.level))
    const wall = (t) => { const px = x + dx * t, pz = z + dz * t; return room ? !room.view(px, pz, this.level) && (this.level || this.insideBuilding(px, pz)) : this.insideBuilding(px, pz) }
    for (let t = 0; t <= max; t += 0.2) if (wall(t)) {
      // Narrow the 20 cm step down to 2.5 cm, so the camera eases towards a wall instead of jumping in steps.
      let lo = Math.max(0, t - 0.2), hi = t
      if (t > 0) for (let i = 0; i < 3; i++) { const m = (lo + hi) / 2; if (wall(m)) hi = m; else lo = m }
      return lo
    }
    return max
  }
  height(x, z) {
    for (const r of this.rooms) if ((r.open || !this.closed) && r.view(x, z, this.level)) return r.height(x, z, this.level)
    for (let i = 0; i < this.road.length; i++) {
      const p = this.road[i]
      if (x > p.box[0] && x < p.box[2] && z > p.box[1] && z < p.box[3] && this.roadTests[i](x, z)) return -0.12
    }
    return raised(x, z)
  }
}
