// Riding along in a trolleybus or bus. The rider is kept in the vehicle's own frame (metres along the body from its axle,
// and to its right), and the world position is worked out from where the body is drawn this frame. Starting, braking and
// turning carry the rider with the floor; nothing is snapped back onto the street. No engine here, so it can be tested.
import { DOOR } from "./coach.js"
const { sin, cos, min, max, abs, PI } = Math
const IN = 1.1, OUT = 0.9, PACE = 1.2, BASE = -0.12, smooth = (t) => t * t * (3 - 2 * t)

// Room to stand along the aisle of each body, clear of the cab, the joint and the rear wall.
export const AISLE = { front: [-6.6, 1.4], short: [-8.2, 1.4], back: [-6.6, -1] }
// With somebody aboard the vehicle halts once more before the edge of the map and lets them off there: at the last
// place inside the map where every door opens onto free pavement (lane.end, from terminus), or 34 m before the lane ends.
export const TERMINUS = 34
const DOORS = [1.44, -2.95, -7.35, -10.3, -13.8], SIDE = [2.3, 2.8, 3.4, 4.1]
export function terminus(lane, world) {
  const last = lane.stops.length ? lane.stops[lane.stops.length - 1][0] + 30 : 0
  const ok = (s, pave) => DOORS.every((d) => { const p = lane.point(s + d); return world.inBounds(p[0], p[1]) && SIDE.some((r) => { const x = p[0] - cos(p[2]) * r, z = p[1] + sin(p[2]) * r; return world.free(x, z, 0.35) && (!pave || world.height(x, z) >= 0) }) })
  for (const pave of [true, false]) for (let s = lane.length - TERMINUS; s > last; s -= 2) if (ok(s, pave)) return s
  return lane.length - TERMINUS
}
const halt = (lane) => lane.end ?? lane.length - TERMINUS
export const boardable = (v) => halt(v.drive.lane) - v.drive.s > 2

export class Ride {
  // v: { drive, long, doors, gone }, door: the open door used, x z y: where the rider stands outside.
  constructor(v, door, x, z, y = BASE) {
    const d = v.drive
    Object.assign(this, { v, door, back: !!door.back, x: door.centre, u: 0, leaving: 0, out: false, spot: null, ground: y, top: y, speed: 0 })
    this.range = this.back ? AISLE.back : v.long ? AISLE.front : AISLE.short
    this.p = [0, 0]; this.from = this.local(x, z, [0, 0]); this.to = [0, 0]; this.inTime = max(IN, (abs(this.from[0] - this.x) + abs(this.from[1])) / PACE); this.outTime = OUT
    this.pose = { x, y, z, yaw: 0, speed: 0, turn: 0, inside: { yaw: 0, v: 0 } }
    if (boardable(v)) d.end = halt(d.lane)
    this.place()
  }
  // Heading of the body the rider stands in, where it is drawn.
  get yaw() { const V = this.v.drive.view; return this.back ? V.yaw2 : V.yaw }
  // A world point in the body's frame: [along, right].
  local(x, z, out) { const V = this.v.drive.view, o = this.back ? V.J : V.A, y = this.yaw, dx = x - o[0], dz = z - o[1]; out[0] = sin(y) * dx + cos(y) * dz; out[1] = -cos(y) * dx + sin(y) * dz; return out }
  floor() { return BASE - this.v.drive.kneel * 0.034 + DOOR.low }
  // Doors are open and the rider is standing inside, not stepping in or out.
  get free() { const d = this.v.drive; return this.u === 1 && !this.leaving && !this.out && d.state === "open" && d.open > 0.8 }
  // Why the rider has to get off now: "end" at the last halt, "gone" when the vehicle is leaving the map anyway.
  get why() {
    if (this.leaving || this.out) return null
    const d = this.v.drive
    if (this.v.gone || d.s > d.lane.length - 8) return "gone"
    return d.end != null && abs(d.end - d.s) < 1 && this.free ? "end" : null
  }
  // along: metres per second asked for along the aisle.
  step(dt, along = 0) {
    if (this.leaving) { this.leaving = max(0, this.leaving - dt / this.outTime); if (!this.leaving) this.out = true }
    else if (this.u < 1) this.u = min(1, this.u + dt / this.inTime)
    else if (dt > 0) { const x = max(this.range[0], min(this.range[1], this.x + along * dt)); this.speed = abs(x - this.x) / dt; this.x = x }
    // The doors stay open while somebody is in them.
    this.v.drive.hold = this.u < 1 || this.leaving > 0
    return this.place()
  }
  place() {
    const d = this.v.drive, P = this.pose, floor = this.floor()
    let lx = this.x, lz = 0, y = floor, speed = this.speed
    if (this.leaving || this.out) {
      // Over to the door, then down the step onto the ground outside.
      const t = 1 - this.leaving, a = smooth(min(1, t / 0.55)), b = smooth(max(0, (t - 0.55) / 0.45)), door = this.door.centre
      lx = this.x + (door - this.x) * a + (this.to[0] - door) * b; lz = 1.0 * a + (this.to[1] - 1.0) * b; y = floor + (this.ground - floor) * b; speed = 1
    } else if (this.u < 1) {
      const k = smooth(this.u); lx = this.from[0] + (this.x - this.from[0]) * k; lz = this.from[1] * (1 - k); y = this.top + (floor - this.top) * k; speed = 1
    }
    const [x, z] = d.at(lx, lz, this.back, this.p), yaw = this.yaw
    P.x = x; P.y = y; P.z = z; P.yaw = yaw - PI / 2; P.speed = speed; P.inside.yaw = yaw; P.inside.v = d.v
    return P
  }
  // Somewhere to stand outside the door: free of walls and vehicles, on the pavement when there is one.
  exit(world) {
    const d = this.v.drive, doors = this.v.doors.filter((q) => q.w > 0 && !!q.back === this.back), door = doors.sort((a, b) => abs(a.centre - this.x) - abs(b.centre - this.x))[0] || this.door
    let road = null
    for (const z of [2.3, 2.8, 3.4, 4.1, 1.95]) for (const x of [0, 0.7, -0.7, 1.4, -1.4]) {
      const [px, pz] = d.place(door.centre + x, z, this.back)
      if (!world.free(px, pz, 0.35)) continue
      if (world.height(px, pz) >= 0) return { x: px, z: pz, door }
      road ??= { x: px, z: pz, door }
    }
    if (road) return road
    const [px, pz] = d.place(door.centre, 2.3, this.back), p = world.nearestFree(px, pz, 0.35)
    return { x: p.x, z: p.z, door }
  }
  // Start stepping out. The vehicle stands while its doors are open, so the walk out can follow its frame too.
  leave(world) {
    if (this.leaving || this.out) return
    const s = (this.spot = this.exit(world)); this.door = s.door; this.ground = world.height(s.x, s.z); this.local(s.x, s.z, this.to); this.leaving = 1
    this.outTime = max(OUT, (abs(this.door.centre - this.x) + 1 + abs(this.to[0] - this.door.centre) + abs(this.to[1] - 1)) / PACE)
  }
  // Off the vehicle: it no longer has to halt for this rider before the edge of the map.
  release() { const d = this.v.drive; d.hold = false; if (d.end != null && abs(d.end - d.s) >= 1) d.end = null }
}
