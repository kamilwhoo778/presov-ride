// Character animation: motion-capture playback, gait blending, inertial transitions,
// foot locking with pelvis adjustment and leg IK, and secondary springs. No engine dependency.
const { sin, cos, min, max, abs, hypot, acos, atan2, exp, PI, sqrt } = Math
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
export const wrap = (a) => atan2(sin(a), cos(a))

// Quaternions and vectors are [x, y, z, w] and [x, y, z].
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]]
export const qrot = (q, v) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
export const qaxis = (x, y, z, a) => { const s = sin(a / 2); return [x * s, y * s, z * s, cos(a / 2)] }
const qnorm = (q) => { const l = hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
export const qnlerp = (a, b, t) => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, u = 1 - t
  return qnorm([a[0] * u + b[0] * s, a[1] * u + b[1] * s, a[2] * u + b[2] * s, a[3] * u + b[3] * s])
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export function qbetween(a, b) {
  const c = cross(a, b), d = dot(a, b)
  if (d < -0.9999) { const p = unit(abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])); return [...p, 0] }
  return qnorm([c[0], c[1], c[2], 1 + d])
}

export class Clips {
  constructor(info, buffer) {
    Object.assign(this, info)
    this.data = new Int16Array(buffer)
    this.stride = this.bones.length * 4 + 3
    // Trim one-shots to where the motion happens.
    for (const [name, c] of Object.entries(this.clips)) {
      c.name = name
      if (!name.startsWith("turn")) continue
      const total = c.turn[c.frames - 1]
      c.from = max(0, c.turn.findIndex((v) => v / total > 0.02) - 5)
      c.to = min(c.frames - 1, c.turn.findIndex((v) => v / total > 0.985) + 2)
    }
  }
  pose() { return { q: this.bones.map(() => [0, 0, 0, 1]), p: [0, 0, 0] } }
  sample(clip, frame, out = this.pose()) {
    const c = this.clips[clip], n = c.frames
    let i = Math.floor(frame), t = frame - i, j = i + 1
    if (c.kind === "once") { i = clamp(i, 0, n - 1); j = min(j, n - 1) } else { i = ((i % n) + n) % n; j = (i + 1) % n }
    const a = (c.start + i) * this.stride, b = (c.start + j) * this.stride, d = this.data, k = 1 / 32767
    for (let m = 0; m < this.bones.length; m++) {
      const u = m * 4
      out.q[m] = qnlerp([d[a + u] * k, d[a + u + 1] * k, d[a + u + 2] * k, d[a + u + 3] * k], [d[b + u] * k, d[b + u + 1] * k, d[b + u + 2] * k, d[b + u + 3] * k], t)
    }
    const u = this.bones.length * 4
    for (let m = 0; m < 3; m++) out.p[m] = lerp(d[a + u + m], d[b + u + m], t) * k * 2
    return out
  }
}
export function blend(a, b, t, out) {
  for (let i = 0; i < a.q.length; i++) out.q[i] = qnlerp(a.q[i], b.q[i], t)
  for (let i = 0; i < 3; i++) out.p[i] = lerp(a.p[i], b.p[i], t)
  return out
}
// Critically damped or springy follower.
export class Spring {
  constructor(hz, damping = 1) { this.k = (2 * PI * hz) ** 2; this.c = 2 * damping * 2 * PI * hz; this.x = 0; this.v = 0 }
  step(target, dt) {
    for (let n = Math.ceil(dt / 0.008), h = dt / n; n-- > 0; ) { this.v += ((target - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h }
    return this.x
  }
}

const GAITS = { m: ["stroll", "walk", "jog", "run"], f: ["fwalk"] }
const LEGS = [["Bip01 L Thigh", "Bip01 L Calf", "Bip01 L Foot", "Bip01 L Toe0"], ["Bip01 R Thigh", "Bip01 R Calf", "Bip01 R Foot", "Bip01 R Toe0"]]
const ARMS = [["Bip01 L UpperArm", "Bip01 L Forearm", "Bip01 L Hand"], ["Bip01 R UpperArm", "Bip01 R Forearm", "Bip01 R Hand"]]

export class Rig {
  // offsets: bone name -> translation from its parent. parents: bone name -> parent name.
  constructor(clips, offsets, parents, { set = "m", seed = 1, height = () => 0 } = {}) {
    this.clips = clips
    this.set = set
    this.groundAt = height
    this.offset = clips.bones.map((b) => offsets[b])
    this.parent = clips.bones.map((b) => clips.bones.indexOf(parents[b]))
    this.at = Object.fromEntries(clips.bones.map((b, i) => [b, i]))
    this.hipScale = hypot(...offsets["Bip01 Pelvis"]) / clips.hip
    this.pose = clips.pose()
    this.a = clips.pose()
    this.b = clips.pose()
    this.previous = null
    this.offsetQ = clips.bones.map(() => [0, 0, 0, 1])
    this.offsetP = [0, 0, 0]
    this.fade = 1
    this.fadeTime = 0.3
    this.phase = (seed * 0.37) % 1
    this.time = seed * 3.1
    this.action = null
    this.idle = set === "f" ? "fidle" : "idle"
    this.idleUntil = 9 + seed * 2
    this.moving = false
    this.feet = LEGS.map(() => ({ locked: false, pos: [0, 0, 0], fix: [0, 0, 0], yaw: 0, off: [0, 0, 0] }))
    this.drop = new Spring(3.2)
    this.lean = new Spring(2.2, 0.8)
    this.pitch = new Spring(2.0, 0.75)
    this.follow = new Spring(2.6, 0.55)
    this.bob = new Spring(3.4, 0.45)
    this.head = [new Spring(1.5), new Spring(1.5)]
    this.last = { yaw: 0, speed: 0, turn: 0 }
    this.world = clips.bones.map(() => ({ q: [0, 0, 0, 1], p: [0, 0, 0] }))
    this.ride = 0
  }
  // Keep the visible pose continuous: remember how far the old pose is from the new one and let that fade.
  transition(seconds) { this.pending = seconds }
  play(name, speed = 1, frame) {
    const c = this.clips.clips[name]
    this.action = { name, frame: frame ?? c.from ?? 0, end: c.to ?? c.frames - 1, speed }
    this.transition(0.22)
  }
  gait(speed) {
    const list = GAITS[this.set], c = this.clips.clips
    let i = 0
    while (i < list.length - 2 && speed > c[list[i + 1]].speed) i++
    const a = list[i], b = list[min(i + 1, list.length - 1)]
    const t = a === b ? 0 : smooth((speed - c[a].speed) / (c[b].speed - c[a].speed))
    const stride = lerp((c[a].speed * c[a].frames) / 30, (c[b].speed * c[b].frames) / 30, t) * this.hipScale
    return { a, b, t, stride }
  }
  // body: { x, z, yaw, speed, turn (rad/s), lookYaw, lookPitch }
  update(dt, body) {
    dt = min(dt, 0.05)
    this.time += dt
    this.base(dt, body)
    this.inertia(dt)
    this.secondary(dt, body)
    this.solve(body)
    if (body.ride) this.riding(body.ride)
    else this.plant(dt, body)
    return this.world
  }
  base(dt, body) {
    const c = this.clips.clips, walking = body.speed > 0.12
    if (this.action) {
      this.action.frame += dt * 30 * this.action.speed
      if (this.action.frame >= this.action.end) {
        this.action = null
        this.transition(0.25)
      }
    }
    if (walking !== this.moving) {
      this.moving = walking
      if (walking) { this.phase = this.feet[0].locked && !this.feet[1].locked ? 0.1 : 0.6; this.transition(0.24) }
      else { this.transition(this.last.speed > 2.4 ? 0.5 : 0.42); this.idleUntil = this.time + 7 }
    }
    if (body.ride) this.clips.sample("sit", this.time * 30, this.a)
    else if (this.action) this.clips.sample(this.action.name, this.action.frame, this.a)
    else if (walking) {
      const g = this.gait(body.speed)
      this.phase = (this.phase + (dt * body.speed) / g.stride) % 1
      this.clips.sample(g.a, this.phase * c[g.a].frames, this.a)
      if (g.t > 0) blend(this.a, this.clips.sample(g.b, this.phase * c[g.b].frames, this.b), g.t, this.a)
    } else {
      if (this.time > this.idleUntil && this.set === "m" && !body.talking) {
        const next = this.idle === "idle" ? ["look", "wait", "idle2"][Math.floor(this.time * 7) % 3] : "idle"
        this.idle = next
        this.idleUntil = this.time + (next === "look" ? 3.9 : 9 + ((this.time * 13) % 7))
        this.idleStart = this.time
        this.transition(0.6)
      }
      const name = body.talking ? (this.set === "f" ? "ftalk" : "talk") : this.idle
      this.clips.sample(name, (this.time - (this.idleStart || 0)) * 30, this.a)
    }
    this.last.speed = body.speed
  }
  inertia(dt) {
    const target = this.a, n = target.q.length
    if (this.pending && this.previous) {
      for (let i = 0; i < n; i++) {
        let q = qmul(this.previous.q[i], qinv(target.q[i]))
        if (q[3] < 0) q = q.map((v) => -v)
        this.offsetQ[i] = q
      }
      this.offsetP = sub(this.previous.p, target.p)
      this.fade = 0
      this.fadeTime = this.pending
    }
    this.pending = 0
    this.fade = min(1, this.fade + dt / this.fadeTime)
    const k = 1 - this.fade ** 3 * (this.fade * (this.fade * 6 - 15) + 10)
    for (let i = 0; i < n; i++) this.pose.q[i] = k > 0 ? qmul(qnlerp([0, 0, 0, 1], this.offsetQ[i], k), target.q[i]) : target.q[i].slice()
    for (let i = 0; i < 3; i++) this.pose.p[i] = target.p[i] + this.offsetP[i] * k
    this.previous = { q: this.pose.q.map((q) => q.slice()), p: this.pose.p.slice() }
  }
  secondary(dt, body) {
    const L = this.last, accel = dt ? clamp((body.speed - (L.v ?? body.speed)) / dt, -8, 8) : 0
    L.v = body.speed
    const turn = body.turn || 0
    this.leanAngle = this.lean.step(clamp((-turn * body.speed) / 14, -0.2, 0.2), dt)
    this.pitchAngle = this.pitch.step(clamp(accel * 0.022, -0.13, 0.1), dt)
    // The upper body lags behind turns, then swings through.
    const follow = this.follow.step(clamp(-turn * 0.055, -0.22, 0.22), dt)
    const lead = this.head[0].step(clamp(wrap(body.lookYaw || 0), -1.05, 1.05), dt), nod = this.head[1].step(clamp(body.lookPitch || 0, -0.4, 0.35), dt)
    if (body.ride) return
    const breathe = sin(this.time * 1.55) * 0.012 * (1 + body.speed * 0.5)
    this.additive = [
      ["Bip01 Spine1", follow * 0.35, this.pitchAngle * 0.25 - breathe * 0.4, 0],
      ["Bip01 Spine2", follow * 0.65 + lead * 0.1, breathe, -this.leanAngle * 0.4],
      ["Bip01 Neck", lead * 0.32 - follow * 0.4, nod * 0.4, 0],
      ["Bip01 Head", lead * 0.45 - follow * 0.4, nod * 0.6 - this.pitchAngle * 0.5, -this.leanAngle * 0.5],
      ["Bip01 L UpperArm", follow * 0.5, -this.pitchAngle * 0.8, 0.0],
      ["Bip01 R UpperArm", follow * 0.5, -this.pitchAngle * 0.8, 0.0],
    ]
  }
  // Forward kinematics. Root is at (x, ground, z), turned by yaw. Additive rotations act in body space.
  solve(body) {
    const root = qmul(qaxis(0, 1, 0, body.yaw), qmul(qaxis(0, 0, 1, this.leanAngle || 0), qaxis(1, 0, 0, this.pitchAngle || 0)))
    this.root = { q: root, p: [body.x, body.y || 0, body.z] }
    const extra = {}
    for (const [b, y, x, z] of this.additive || []) extra[this.at[b]] = qmul(qaxis(0, 1, 0, y), qmul(qaxis(1, 0, 0, x), qaxis(0, 0, 1, z)))
    this.extra = extra
    for (let i = 0; i < this.parent.length; i++) this.bone(i)
  }
  bone(i) {
    const p = this.parent[i], w = this.world[i]
    if (p < 0) {
      w.q = qmul(this.root.q, this.pose.q[i])
      w.p = add(this.root.p, qrot(this.root.q, mul(this.pose.p, this.hipScale)))
    } else {
      const o = this.world[p]
      w.q = qmul(o.q, this.pose.q[i])
      w.p = add(o.p, qrot(o.q, this.offset[i]))
    }
    const e = this.extra?.[i]
    if (e) { const r = this.root.q; w.q = qmul(qmul(qmul(r, e), qinv(r)), w.q) }
  }
  children(i) { return (this.kids ??= this.parent.map((_, k) => this.parent.map((p, j) => (p === k ? j : -1)).filter((j) => j >= 0)))[i] }
  refresh(i) { for (const c of this.children(i)) { const p = this.world[i], w = this.world[c]; w.q = qmul(p.q, this.pose.q[c]); w.p = add(p.p, qrot(p.q, this.offset[c])); this.refresh(c) } }
  // Two-bone IK in world space. pole: direction the middle joint should point.
  reach([A, B, C], target, pole, endQ) {
    const a = this.at[A], b = this.at[B], c = this.at[C], W = this.world
    const l1 = hypot(...this.offset[b]), l2 = hypot(...this.offset[c]), from = W[a].p
    let d = sub(target, from), dist = hypot(...d)
    const len = clamp(dist, abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995)
    d = unit(d)
    let side = sub(pole, mul(d, dot(pole, d)))
    side = unit(side)
    const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = sqrt(max(0, l1 * l1 - x * x))
    const knee = add(from, add(mul(d, x), mul(side, h))), end = add(from, mul(d, len))
    W[a].q = qnorm(qmul(qbetween(unit(sub(W[b].p, from)), unit(sub(knee, from))), W[a].q))
    const before = W[b].q
    W[b].p = knee
    // Carry the lower bone's twist along with the upper bone before aiming it.
    W[b].q = qmul(W[a].q, this.pose.q[b])
    const tip = add(knee, qrot(W[b].q, this.offset[c]))
    W[b].q = qnorm(qmul(qbetween(unit(sub(tip, knee)), unit(sub(end, knee))), W[b].q))
    W[c].p = end
    W[c].q = endQ || W[c].q
    this.refresh(c)
    return { before, stretch: dist - (l1 + l2) }
  }
  plant(dt, body) {
    const W = this.world, up = [0, 1, 0]
    let need = 0
    const goals = LEGS.map((leg, k) => {
      const f = this.feet[k], ankle = W[this.at[leg[2]]], toe = W[this.at[leg[3]]]
      const g = this.groundAt(toe.p[0], toe.p[2])
      const clearance = min(toe.p[1] - (body.y || 0), ankle.p[1] - (body.y || 0) - 0.07)
      // How fast the animated foot moves over the ground decides whether it is supporting weight.
      const at = [ankle.p[0], ankle.p[2]], v = f.prev && dt ? hypot(at[0] - f.prev[0], at[1] - f.prev[1]) / dt : 0
      f.prev = at
      f.slow = lerp(f.slow ?? 0, v, 1 - exp(-dt * 30))
      const run = body.speed > 2.1, still = body.speed < 0.12
      const down = clearance < (run ? 0.035 : 0.05) && (f.slow < 0.45 + body.speed * 0.42 || (still && !this.action))
      if (down && !f.locked) {
        f.locked = true
        // Start from where the foot is shown now, so locking never pops.
        f.pos = [ankle.p[0] + f.off[0], 0, ankle.p[2] + f.off[2]]
        f.q = ankle.q
        f.yaw = body.yaw
      }
      const drift = f.locked ? hypot(ankle.p[0] - f.pos[0], ankle.p[2] - f.pos[2]) : 0
      if (f.locked && (!down || drift > (run ? 0.2 : 0.17) || abs(wrap(body.yaw - f.yaw)) > 0.75)) f.locked = false
      let ox, oz
      if (f.locked) { ox = f.pos[0] - ankle.p[0]; oz = f.pos[2] - ankle.p[2]; f.off = [ox, 0, oz] }
      else { const k2 = exp(-dt * 13); f.off = [f.off[0] * k2, 0, f.off[2] * k2]; [ox, , oz] = f.off }
      f.ground = lerp(f.ground ?? g, g, 1 - exp(-dt * 22))
      const rise = f.ground - (body.y || 0)
      let y = ankle.p[1] + rise * clamp(1 - clearance * 2.5, 0.35, 1)
      y = max(y, f.ground + 0.062) // sole thickness
      const goal = [ankle.p[0] + ox, y, ankle.p[2] + oz], hip = W[this.at[leg[0]]].p, reach = hypot(...this.offset[this.at[leg[1]]]) + hypot(...this.offset[this.at[leg[2]]])
      const flat = hypot(goal[0] - hip[0], goal[2] - hip[2]), room = sqrt(max(0.01, (reach * 0.997) ** 2 - flat * flat))
      need = max(need, hip[1] - goal[1] - room)
      return goal
    })
    // Lower the pelvis when a planted foot would otherwise be out of reach.
    const drop = clamp(this.drop.step(need, dt), 0, 0.2)
    this.dropped = drop
    const poles = LEGS.map((leg) => {
      const hip = W[this.at[leg[0]]].p, knee = W[this.at[leg[1]]].p, ankle = W[this.at[leg[2]]].p, d = unit(sub(ankle, hip)), k = sub(knee, hip), bend = sub(k, mul(d, dot(k, d))), forward = qrot(this.root.q, [0, 0, 1])
      return add(mul(unit(bend), min(1, hypot(...bend) * 30)), mul(forward, 0.35))
    }), endings = LEGS.map((leg) => W[this.at[leg[2]]].q)
    for (const w of W) w.p = [w.p[0], w.p[1] - drop, w.p[2]]
    LEGS.forEach((leg, k) => {
      const f = this.feet[k]
      let q = endings[k]
      if (f.locked) f.q = qnlerp(f.q, q, 1 - exp(-dt * 14)), q = f.q
      this.reach(leg, goals[k], poles[k], q)
    })
  }
  // Seat, pedals and handlebar as contact points. ride: { seat, tilt, pedals: [p, p], grips: [p, p], q, lean }
  riding(r) {
    this.root.q = r.q
    this.pose.p = [0, 0, 0]
    this.additive = [["Bip01 Spine", 0, r.bend, 0], ["Bip01 Spine1", 0, r.bend * 0.55, 0], ["Bip01 Spine2", r.steer * 0.12, r.bend * 0.4, 0], ["Bip01 Neck", r.look * 0.3, -r.bend * 0.7, 0], ["Bip01 Head", r.look * 0.5, -r.bend * 0.75, -r.lean * 0.4]]
    this.extra = {}
    for (const [b, y, x, z] of this.additive) this.extra[this.at[b]] = qmul(qaxis(0, 1, 0, y), qmul(qaxis(1, 0, 0, x), qaxis(0, 0, 1, z)))
    this.root.p = r.seat
    for (let i = 0; i < this.parent.length; i++) this.bone(i)
    const forward = qrot(r.q, [0, 0, 1]), up = qrot(r.q, [0, 1, 0]), side = qrot(r.q, [1, 0, 0])
    LEGS.forEach((leg, k) => {
      const s = k ? -1 : 1, rest = qmul(qmul(r.q, qaxis(1, 0, 0, r.foot[k])), this.footRest(k))
      this.reach(leg, r.pedals[k], add(forward, add(mul(up, 0.35), mul(side, 0.12 * s))), rest)
    })
    ARMS.forEach((arm, k) => {
      const s = k ? -1 : 1
      this.reach(arm, r.grips[k], add(mul(up, -0.55), add(mul(side, 0.75 * s), mul(forward, -0.35))), qmul(r.hands, this.handRest(k)))
    })
    this.curl(r)
  }
  // Foot orientation of a relaxed standing pose, in body space.
  footRest(k) {
    if (!this.rests) {
      const p = this.clips.sample("idle", 0), q = p.q.slice(), world = []
      for (let i = 0; i < q.length; i++) world[i] = this.parent[i] < 0 ? q[i] : qmul(world[this.parent[i]], q[i])
      this.rests = LEGS.map((l) => world[this.at[l[2]]])
    }
    return this.rests[k]
  }
  // Hand on a grip: palm down, fingers forward. Hand bones point along local X with the palm facing local -Z side.
  handRest(k) {
    const s = k ? -1 : 1
    return qmul(qaxis(0, 1, 0, -PI / 2 + 0.25 * s), qaxis(1, 0, 0, k ? -PI / 2 : PI / 2))
  }
  curl() {
    for (const side of ["L", "R"]) for (let f = 1; f < 5; f++) for (const [suffix, a] of [["", 0.75], ["1", 1.15], ["2", 0.8]]) {
      const i = this.at[`Bip01 ${side} Finger${f}${suffix}`]
      if (i === undefined) continue
      const p = this.world[this.parent[i]]
      this.world[i].q = qmul(p.q, qaxis(0, 0, 1, side === "L" ? -a : -a))
      this.world[i].p = add(p.p, qrot(p.q, this.offset[i]))
    }
  }
  // Local rotations for the scene graph.
  locals(apply) {
    for (let i = 0; i < this.parent.length; i++) {
      const p = this.parent[i]
      apply(this.clips.bones[i], p < 0 ? this.world[i].q : qmul(qinv(this.world[p].q), this.world[i].q), p < 0 ? this.world[i].p : null)
    }
  }
}
