// How an articulated trolleybus or a bus moves. The front axle follows the lane, the axles behind it are dragged along
// (so the rear cuts corners just as an 18 m vehicle does), acceleration comes and goes smoothly, the body nods, leans,
// and kneels towards the kerb at stops. No engine here, so it can be tested on its own.
import { AXLE, WHEEL } from "./coach.js"
import { wrap } from "./rig.js"
const { hypot, atan2, sin, cos, max, min, abs, sqrt } = Math
const LIMIT = 10.2, GAIN = 1.15, BRAKE = 1.05, JERK = 0.95

// The lane as a curve measured in metres.
export class Lane {
  constructor({ p, stops }) {
    this.p = p; this.stops = stops; this.at = [0]
    for (let i = 1; i < p.length; i++) this.at.push(this.at[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
    this.length = this.at[this.at.length - 1]
    const yaw = p.map((q, i) => { const a = p[max(0, i - 1)], b = p[min(p.length - 1, i + 1)]; return atan2(b[0] - a[0], b[1] - a[1]) })
    this.yaw = yaw; this.bend = yaw.map((_, i) => { let k = 0; for (let j = max(1, i - 2); j <= min(p.length - 1, i + 2); j++) k = max(k, abs(wrap(yaw[j] - yaw[j - 1])) / max(0.5, this.at[j] - this.at[j - 1])); return k })
  }
  index(s) { let lo = 0, hi = this.at.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.at[m] <= s) lo = m; else hi = m - 1 } return lo }
  point(s) { const i = this.index(max(0, min(this.length, s))), t = (s - this.at[i]) / (this.at[i + 1] - this.at[i]), a = this.p[i], b = this.p[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, this.yaw[i] + wrap(this.yaw[i + 1] - this.yaw[i]) * max(0, min(1, t))] }
  curve(s) { return this.bend[this.index(max(0, min(this.length, s)))] }
}
// How the vehicle drives. Pure state, stepped at a fixed rate.
export class Drive {
  constructor(lane, long, s = 0) {
    Object.assign(this, { lane, long, s, v: LIMIT * 0.8, a: 0, rest: 0, spin: 0, nod: 0, nodV: 0, roll: 0, rollV: 0, kneel: 0, open: 0, wait: 0, stop: 0, state: "drive", gap: 1e9 })
    while (lane.stops[this.stop] && lane.stops[this.stop][0] < s + 20) this.stop++
    const A = lane.point(s); this.A = [A[0], A[1]]; const B = lane.point(s - AXLE.wheelbase), J = lane.point(s - AXLE.joint - AXLE.trailer)
    this.yaw = atan2(this.A[0] - B[0], this.A[1] - B[1]); this.J = this.joint(); this.C = [J[0], J[1]]; this.yaw2 = atan2(this.J[0] - J[0], this.J[1] - J[1]); this.steer = 0
    // Where the bodies are drawn: between the last two fixed steps, so the motion is even at any frame rate.
    this.was = { s, A: [...this.A], J: [...this.J], yaw: this.yaw, yaw2: this.yaw2 }; this.view = { s, A: [...this.A], J: [...this.J], yaw: this.yaw, yaw2: this.yaw2 }
  }
  joint() { return [this.A[0] - sin(this.yaw) * AXLE.joint, this.A[1] - cos(this.yaw) * AXLE.joint] }
  // The door in front meets the head of the platform. With a passenger the vehicle also halts once before the edge of the map (end).
  get next() { const q = this.lane.stops[this.stop], n = q ? q[0] + 1.2 - this.s : 1e9; return this.end == null || this.end < this.s - 1 ? n : min(n, this.end - this.s) }
  update(dt) {
    this.rest += min(dt, 0.25); while (this.rest >= 1 / 60) { this.rest -= 1 / 60; this.tick(1 / 60) }
    const w = this.was, o = this.view, t = this.rest * 60
    o.s = w.s + (this.s - w.s) * t; o.yaw = w.yaw + wrap(this.yaw - w.yaw) * t; o.yaw2 = w.yaw2 + wrap(this.yaw2 - w.yaw2) * t
    for (let i = 0; i < 2; i++) { o.A[i] = w.A[i] + (this.A[i] - w.A[i]) * t; o.J[i] = w.J[i] + (this.J[i] - w.J[i]) * t }
  }
  tick(dt) {
    const L = this.lane, was = this.was
    was.s = this.s; was.yaw = this.yaw; was.yaw2 = this.yaw2; was.A[0] = this.A[0]; was.A[1] = this.A[1]; was.J[0] = this.J[0]; was.J[1] = this.J[1]
    let want = LIMIT
    for (let d = 0; d < 46; d += 3) { const k = L.curve(this.s + d); if (k > 0.004) want = min(want, sqrt(sqrt(1.15 / k) ** 2 + 2 * BRAKE * 0.8 * max(0, d - 2))) }
    const halt = min(this.next, this.gap)
    if (halt < 90) want = min(want, halt < 0.15 ? 0 : sqrt(2 * (halt === this.gap ? 1.6 : BRAKE * 0.82) * max(0, halt - 0.1 - this.v * (halt === this.gap ? 0.5 : 0.35))))
    if (this.state !== "drive") want = 0
    // Smooth pedals: the acceleration itself may only change so fast, unless somebody steps into the road.
    const hard = this.gap < max(3, this.v * this.v / 3.4), pull = max(hard ? -5.2 : -BRAKE * 1.35, min(GAIN * (1 - this.v / 17), (want - this.v) * 1.6)), j = (hard ? 14 : JERK * (this.v < 1.2 && pull < 0 ? 2.6 : 1.25)) * dt
    this.a += max(-j, min(j, pull - this.a))
    const v = this.v; this.v = max(0, this.v + this.a * dt)
    if (!this.v) this.a = max(0, this.a)
    const real = (this.v - v) / dt, step = this.v * dt
    this.s += step; this.spin += step / WHEEL
    // Kinematics of the axles that are dragged along.
    const A = L.point(this.s), old = this.yaw, B = [this.A[0] - sin(this.yaw) * AXLE.wheelbase, this.A[1] - cos(this.yaw) * AXLE.wheelbase]
    this.A = [A[0], A[1]]; if (step) this.yaw = atan2(A[0] - B[0], A[1] - B[1])
    this.steer += (wrap(A[2] - this.yaw) - this.steer) * min(1, dt * 6)
    this.J = this.joint(); if (step) this.yaw2 = atan2(this.J[0] - this.C[0], this.J[1] - this.C[1])
    this.C = [this.J[0] - sin(this.yaw2) * AXLE.trailer, this.J[1] - cos(this.yaw2) * AXLE.trailer]
    this.turn = wrap(this.yaw - old) / dt
    // Air springs: about 1.1 Hz with moderate damping.
    const w = 7.2, z = 0.42
    this.nodV += (-w * w * (this.nod - real * 0.0062) - 2 * z * w * this.nodV) * dt; this.nod += this.nodV * dt
    this.rollV += (-w * w * (this.roll - this.v * this.turn * 0.017) - 2 * z * w * this.rollV) * dt; this.roll += this.rollV * dt
    this.wait += dt
    const go = (state) => { this.state = state; this.wait = 0; this.event = state }
    if (this.state === "drive") { if (this.next < 0.5 && this.v < 0.04) go("kneel") }
    else if (this.state === "kneel") { this.kneel = min(1, this.kneel + dt / 1.5); if (this.wait > 1.1) go("open") }
    else if (this.state === "open") { this.open = min(1, this.open + dt / 1.5); if (this.wait > this.dwell && !this.hold) go("warn") }
    else if (this.state === "warn") { if (this.wait > 1.4) go("close") }
    else if (this.state === "close") { this.open = max(0, this.open - dt / 1.7); if (!this.open) go("rise") }
    else if (this.state === "rise") { this.kneel = max(0, this.kneel - dt / 1.3); if (this.wait > 1.2) { if (this.end != null && abs(this.end - this.s) < 1) this.end = null; else this.stop++; go("drive") } }
  }
  dwell = 9
  // World position of a point in one of the two bodies: x forward, z right.
  place(x, z, back = false) { const [o, y] = back ? [this.J, this.yaw2] : [this.A, this.yaw]; return [o[0] + sin(y) * x - cos(y) * z, o[1] + cos(y) * x + sin(y) * z] }
  // The same, where the body is drawn this frame. Writes into out when given, so it can run every frame without garbage.
  at(x, z, back = false, out = [0, 0]) { const V = this.view, o = back ? V.J : V.A, y = back ? V.yaw2 : V.yaw; out[0] = o[0] + sin(y) * x - cos(y) * z; out[1] = o[1] + cos(y) * x + sin(y) * z; return out }
  boxes() { const f = (o, y, a, b) => ({ x: o[0] + (sin(y) * (a + b)) / 2, z: o[1] + (cos(y) * (a + b)) / 2, s: sin(y), c: cos(y), l: (a - b) / 2, w: 1.27 }); return this.long ? [f(this.A, this.yaw, 2.7, -7.2), f(this.J, this.yaw2, 0.5, -7.6)] : [f(this.A, this.yaw, 2.7, -9.3)] }
}
