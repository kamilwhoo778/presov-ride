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
const qnorm = (q) => { const l = sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2 + q[3] ** 2) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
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
      // Interpolate packed components directly into the reusable pose.
      const ax = d[a + u], ay = d[a + u + 1], az = d[a + u + 2], aw = d[a + u + 3]
      const bx = d[b + u], by = d[b + u + 1], bz = d[b + u + 2], bw = d[b + u + 3]
      const s = ax * bx + ay * by + az * bz + aw * bw < 0 ? -t : t
      const x = ax * (1 - t) + bx * s, y = ay * (1 - t) + by * s, z = az * (1 - t) + bz * s, w = aw * (1 - t) + bw * s
      const inv = 1 / (sqrt(x*x + y*y + z*z + w*w) || 1), q = out.q[m]
      q[0] = x * inv; q[1] = y * inv; q[2] = z * inv; q[3] = w * inv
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

const GAITS = { m: ["stroll", "walk", "jog", "run", "sprint"], f: ["fstroll", "fwalk", "fjog", "frun"] }
const UPPER = /Spine1|Spine2|Neck|Head|Clavicle|Arm|Hand|Finger/, RIGHT = /R (Clavicle|UpperArm|Forearm|Hand|Finger)/, HEADS = /Neck|Head/
const LEGS = [["Bip01 L Thigh", "Bip01 L Calf", "Bip01 L Foot", "Bip01 L Toe0"], ["Bip01 R Thigh", "Bip01 R Calf", "Bip01 R Foot", "Bip01 R Toe0"]]
const ARMS = [["Bip01 L UpperArm", "Bip01 L Forearm", "Bip01 L Hand"], ["Bip01 R UpperArm", "Bip01 R Forearm", "Bip01 R Hand"]]

export class Rig {
  // offsets: bone name -> translation from its parent. parents: bone name -> parent name.
  constructor(clips, offsets, parents, { set = "m", seed = 1, height = () => 0, vary = 0 } = {}) {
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
    this.over = null
    this.masks = { upper: clips.bones.map((b) => (UPPER.test(b) ? 1 : 0)), right: clips.bones.map((b) => (RIGHT.test(b) ? 1 : HEADS.test(b) ? 0.6 : 0)) }
    // Nobody walks quite like anybody else: how upright, where the chin is, how wide and how much the arms swing,
    // how the weight shifts while standing. vary 0 keeps the captured carriage (the player).
    const r = (k) => { const v = sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) }
    this.style = { stoop: vary * (r(1) - 0.4) * 0.08, chin: vary * (r(2) - 0.5) * 0.08, swing: 0.03 + vary * (r(3) - 0.4) * 0.09, splay: vary * r(4) * 0.05, rate: 0.65 + 0.35 * r(5), at: r(6) * 6.28, shift: 0.008 + 0.006 * r(7) }
    // Short steps start from this standing pose.
    this.still = clips.sample(this.idle, 0)
    this.swing = 0; this.swayX = 0; this.swayW = 0
  }
  // Where in the cycle of a gait the left hand is furthest ahead of the right, measured once on the capture.
  armPhase(name) {
    const s = (this.clips.swing ??= {})
    if (s[name] === undefined) {
      const c = this.clips.clips[name], pose = this.clips.pose(), q = [], p = [], L = this.at["Bip01 L Hand"], R = this.at["Bip01 R Hand"]
      let a = 0, b = 0
      for (let k = 0; k < 16; k++) {
        this.clips.sample(name, (k / 16) * c.frames, pose)
        for (let i = 0; i < this.parent.length; i++) { const j = this.parent[i]; q[i] = j < 0 ? pose.q[i] : qmul(q[j], pose.q[i]); p[i] = j < 0 ? pose.p : add(p[j], qrot(q[j], this.offset[i])) }
        const ahead = p[L][2] - p[R][2], t = (2 * PI * k) / 16
        a += ahead * sin(t); b += ahead * cos(t)
      }
      s[name] = atan2(b, a)
    }
    return s[name]
  }
  // Keep the visible pose continuous: remember how far the old pose is from the new one and let that fade.
  transition(seconds) { this.pending = seconds }
  play(name, speed = 1, frame) {
    const c = this.clips.clips[name]
    this.action = { name, frame: frame ?? c.from ?? 0, end: c.to ?? c.frames - 1, speed }
    this.transition(0.22)
  }
  // Lay a clip over part of the body: waving while walking, talking with the hands while seated.
  gesture(name, { mask = "upper", loop = false, weight = 1 } = {}) {
    if (this.over?.name === name && loop) { this.over.stop = false; return }
    this.over = { name, mask, loop, weight, frame: this.over ? (this.time * 37) % 60 : 0, w: 0, stop: false }
  }
  rest() { if (this.over?.loop) this.over.stop = true }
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
    dt = min(dt, 0.2)
    this.time += dt
    this.base(dt, body)
    this.inertia(dt)
    this.secondary(dt, body)
    this.solve(body)
    if (body.ride) this.riding(body.ride)
    else this.plant(dt, body)
    if (!body.ride) this.pointing(dt, body)
    return this.world
  }
  base(dt, body) {
    const c = this.clips.clips, walking = body.speed > 0.12
    if (this.action) {
      this.action.frame += dt * 30 * this.action.speed
      if (this.action.frame >= this.action.end) {
        this.up = this.action.name === "standup"
        this.action = null
        this.transition(0.25)
      }
    }
    if (walking !== this.moving) {
      this.moving = walking
      if (walking) { this.phase = this.feet[0].locked && !this.feet[1].locked ? 0.1 : 0.6; this.transition(0.24) }
      else { this.transition(this.last.speed > 2.4 ? 0.5 : 0.42); this.idleUntil = this.time + 7 }
    }
    if (!body.sit) this.up = false
    if (body.ride) {
      this.clips.sample("sit", this.time * 30, this.a)
      const m = body.ride.mount
      if (m !== undefined && m < 1) blend(this.clips.sample("idle", this.time * 30, this.b), this.a, smooth((m - 0.25) / 0.6), this.a)
    } else if (this.action) {
      this.clips.sample(this.action.name, this.action.frame, this.a)
      if (body.sit) this.lower(body.sit, this.action.name)
    } else if (body.sit && !this.up) {
      const f = this.set === "f" ? "f" : ""
      if (this.time > (this.seatUntil ?? 0)) { this.seat = this.seat === `${f}seat` && !body.talking ? `${f}seatlook` : `${f}seat`; this.seatUntil = this.time + 6 + ((this.time * 13) % 5); this.transition(0.7) }
      this.clips.sample(this.seat, this.time * 30, this.a)
      const h = c[this.seat].hips[0]
      for (let i = 0; i < 3; i++) this.a.p[i] += body.sit.hip[i] / (i === 1 ? 1 : this.hipScale) - h[i]
    }
    else if (walking) {
      // Slower than the slowest capture: shorter steps at a livelier rhythm instead of the stroll in slow motion.
      const g = this.gait(body.speed), short = min(1, 0.55 + (0.45 * body.speed) / c[g.a].speed)
      this.phase = (this.phase + (dt * body.speed) / (g.stride * short)) % 1
      this.clips.sample(g.a, this.phase * c[g.a].frames, this.a)
      if (g.t > 0) blend(this.a, this.clips.sample(g.b, this.phase * c[g.b].frames, this.b), g.t, this.a)
      else if (short < 1) blend(this.still, this.a, short, this.a)
      // Arms swing against the legs, a little more or less than captured; less once running.
      this.swing = sin(2 * PI * this.phase + this.armPhase(g.a)) * this.style.swing * smooth(body.speed / 0.9) * clamp((2.8 - body.speed) / 0.8, 0, 1)
    } else {
      if (this.time > this.idleUntil && this.set === "m" && !body.talking) {
        const next = body.still || this.idle === "idle" ? ["look", "wait", "idle2"][Math.floor(this.time * 7) % 3] : "idle"
        this.idle = next
        this.idleUntil = this.time + (next === "look" ? 3.9 : 9 + ((this.time * 13) % 7))
        this.idleStart = this.time
        this.transition(0.6)
      }
      const f = this.set === "f" ? "f" : "", name = body.pose || (body.talking ? (body.talking === 2 ? f + "talk2" : f + "talk") : body.listening ? f + "listen" : this.idle)
      if (name !== this.shown) { if (this.shown) this.transition(0.45); this.shown = name }
      this.clips.sample(name, (this.time - (this.idleStart || 0)) * 30, this.a)
      // Weight drifts slowly from one foot to the other; the feet stay where they are.
      const s = this.style
      this.swayW = min(1, this.swayW + dt / 2.5); this.swayX = sin(this.time * s.rate + s.at) * s.shift * smooth(this.swayW)
      this.a.p[0] += this.swayX / this.hipScale
    }
    if (!walking || this.action || body.sit || body.ride) this.swing *= exp(-dt * 8)
    if (walking || this.action || body.sit || body.ride) { this.swayW = 0; this.swayX *= exp(-dt * 5) }
    this.last.speed = body.speed
    const o = this.over
    if (o) {
      const n = c[o.name].frames
      o.frame += dt * 30
      const ending = o.loop ? o.stop : o.frame > n - 12
      o.w = clamp(o.w + (ending ? -dt / 0.4 : dt / 0.35), 0, 1)
      if (ending && o.w === 0) this.over = null
      else {
        this.clips.sample(o.name, o.loop ? o.frame : min(o.frame, n - 1), this.b)
        const mask = this.masks[o.mask], w = smooth(o.w) * o.weight
        for (let i = 0; i < mask.length; i++) if (mask[i]) this.a.q[i] = qnlerp(this.a.q[i], this.b.q[i], w * mask[i])
      }
    }
  }
  // Bend a captured sit-down or stand-up so that it meets this particular seat.
  // The hips are raised to its height, the feet stay on the ground (see plant).
  lower({ hip }, name) {
    const c = this.clips.clips[name], [s, e] = name === "standup" ? [c.hips[1], c.hips[0]] : c.hips
    if (!c.hips) return
    const w = smooth((s[1] - this.a.p[1]) / (s[1] - e[1]))
    for (let i = 0; i < 3; i++) this.a.p[i] += w * (hip[i] / (i === 1 ? 1 : this.hipScale) - e[i])
    this.lift = w * (hip[1] - e[1]) * this.hipScale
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
    const k = (this.blend = 1 - this.fade ** 3 * (this.fade * (this.fade * 6 - 15) + 10))
    for (let i = 0; i < n; i++) this.pose.q[i] = k > 0 ? qmul(qnlerp([0, 0, 0, 1], this.offsetQ[i], k), target.q[i]) : target.q[i].slice()
    for (let i = 0; i < 3; i++) this.pose.p[i] = target.p[i] + this.offsetP[i] * k
    this.previous ??= this.clips.pose()
    for (let i = 0; i < n; i++) {
      const dst = this.previous.q[i], src = this.pose.q[i]
      dst[0] = src[0]; dst[1] = src[1]; dst[2] = src[2]; dst[3] = src[3]
    }
    for (let i = 0; i < 3; i++) this.previous.p[i] = this.pose.p[i]
  }
  secondary(dt, body) {
    const L = this.last, accel = dt ? clamp((body.speed - (L.v ?? body.speed)) / dt, -8, 8) : 0
    L.v = body.speed
    const turn = body.turn || 0
    // Weight stays over the feet: people on foot turn with their feet and keep the trunk upright, only a sprint leans in.
    const fast = clamp((body.speed - 3.6) / 1.6, 0, 1)
    this.leanAngle = this.lean.step(clamp((-turn * body.speed) / 14, -0.05, 0.05) * fast, dt)
    this.pitchAngle = this.pitch.step(clamp(accel * 0.012, -0.02, 0.05) * fast, dt)
    // The upper body lags behind turns, then swings through.
    const follow = this.follow.step(clamp(-turn * 0.03, -0.09, 0.09), dt)
    // The head looks into a turn while walking, a moment before the body gets there.
    const ahead = this.moving && !this.action ? clamp(turn * 0.16, -0.3, 0.3) : 0
    const lead = this.head[0].step(clamp(wrap(body.lookYaw || 0) + ahead, -1.05, 1.05), dt), nod = this.head[1].step(clamp(body.lookPitch || 0, -0.4, 0.35), dt)
    if (body.ride) return
    this.bowed = (this.bowed || 0) + ((body.bow || 0) - (this.bowed || 0)) * (1 - Math.exp(-dt * 5)); const bow = this.bowed
    const breathe = sin(this.time * 1.55) * 0.012 * (1 + body.speed * 0.5), s = this.style
    // A gesture owns the arm it moves; the swing only adds to a free arm. The chest turns a little with the arms.
    const o = this.over, busy = o ? smooth(o.w) * o.weight : 0, swingL = this.swing * (o?.mask === "upper" ? 1 - busy : 1), swingR = this.swing * (1 - busy), sway = this.swayX * 2
    this.additive = [
      ["Bip01 Spine1", follow * 0.35, this.pitchAngle * 0.25 - breathe * 0.4 + bow * 0.6 + s.stoop, sway],
      ["Bip01 Spine2", follow * 0.65 + lead * 0.1 - swingL * 0.4, breathe + bow + s.stoop * 0.5, -this.leanAngle * 0.4],
      ["Bip01 Neck", lead * 0.32 - follow * 0.4 + swingL * 0.25, nod * 0.4 - s.stoop * 0.6, 0],
      ["Bip01 Head", lead * 0.45 - follow * 0.4 + swingL * 0.15, nod * 0.6 - this.pitchAngle * 0.5 - s.stoop * 0.6 + s.chin, -this.leanAngle * 0.5 - sway * 0.6],
      ["Bip01 L UpperArm", follow * 0.5, -this.pitchAngle * 0.8 - swingL, s.splay],
      ["Bip01 R UpperArm", follow * 0.5, -this.pitchAngle * 0.8 + swingR, -s.splay],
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
    // How far a seat keeps the whole body above where it was captured; fades out with the pose itself.
    if (this.action && body.sit) this.lifted = this.lastLift = this.lift || 0
    else this.lifted = min(this.lifted || 0, (this.lastLift || 0) * this.blend)
    const goals = LEGS.map((leg, k) => {
      const f = this.feet[k], ankle = W[this.at[leg[2]]], toe = W[this.at[leg[3]]]
      const g = this.groundAt(toe.p[0], toe.p[2])
      ankle.p[1] -= this.lifted; toe.p[1] -= this.lifted
      const clearance = min(toe.p[1] - (body.y || 0), ankle.p[1] - (body.y || 0) - 0.07)
      // How fast the animated foot moves over the ground decides whether it is supporting weight.
      // A runner lands and pushes off on the ball of the foot with the heel in the air, a walker on the whole sole.
      const run = body.speed > 2.1, still = body.speed < 0.12, ref = run ? toe.p : ankle.p
      if (f.run !== run) { f.run = run; f.prev = null; f.locked = false }
      const at = [ref[0], ref[2]], v = f.prev && dt ? hypot(at[0] - f.prev[0], at[1] - f.prev[1]) / dt : 0
      f.prev = at
      f.slow = lerp(f.slow ?? 0, v, 1 - exp(-dt * 30))
      if (f.step != null && ((f.step += dt / 0.32) >= 1 || !still || this.action)) f.step = null
      const down = f.step != null ? false : run ? toe.p[1] - (body.y || 0) < (f.locked ? 0.085 : 0.075) && v < (f.locked ? 1.6 : 1.2) : clearance < 0.05 && (f.slow < 0.45 + body.speed * 0.42 || (still && !this.action))
      if (down && !f.locked) {
        f.locked = true
        // Start from where the foot is shown now, so locking never pops.
        f.pos = [ref[0] + f.off[0], 0, ref[2] + f.off[2]]
        f.q = ankle.q
        f.yaw = body.yaw
      }
      // Walking: once the heel comes up, the foot turns about its ball instead of its ankle.
      if (!f.locked) f.ball = run
      else if (!f.ball && !still && ankle.p[1] - (body.y || 0) > 0.112) { f.ball = true; const t = qrot(f.q, this.offset[this.at[leg[3]]]); f.pos = [ankle.p[0] + f.off[0] + t[0], 0, ankle.p[2] + f.off[2] + t[2]] }
      const hold = f.ball ? toe.p : ankle.p
      const drift = f.locked ? hypot(hold[0] - f.pos[0], hold[2] - f.pos[2]) : 0
      const twist = f.locked ? abs(wrap(body.yaw - f.yaw)) : 0, other = this.feet[1 - k], calm = still && !this.action
      if (f.locked && (!down || drift > (run ? 0.2 : 0.17) || twist > (calm ? 1.1 : 0.75))) f.locked = false
      // Turning on the spot: lift one foot and set it down where it belongs, then the other, instead of twisting the legs.
      if (calm && f.locked && (twist > 0.4 || drift > 0.09) && drift >= (other.drift ?? 0) && (other.step != null ? other.step > 0.55 : other.locked)) { f.locked = false; f.step = 0; f.from = [f.pos[0] - hold[0], 0, f.pos[2] - hold[2]] }
      f.drift = drift
      let ox, oz
      if (f.locked) { ox = f.pos[0] - hold[0]; oz = f.pos[2] - hold[2]; f.off = [ox, 0, oz] }
      else if (f.step != null) { const e = 1 - smooth(f.step); f.off = [f.from[0] * e, 0, f.from[2] * e]; [ox, , oz] = f.off }
      else { const k2 = exp(-dt * 13); f.off = [f.off[0] * k2, 0, f.off[2] * k2]; [ox, , oz] = f.off }
      f.ground = lerp(f.ground ?? g, g, 1 - exp(-dt * 22))
      const rise = f.ground - (body.y || 0)
      let y = ankle.p[1] + rise * clamp(1 - clearance * 2.5, 0.35, 1)
      // The ball of a running foot is pressed onto the ground for as long as it carries the body.
      f.press = lerp(f.press ?? 0, run && f.locked ? clamp(toe.p[1] - (body.y || 0) - (f.sole ?? 0.02) - 0.006, 0, 0.03) : 0, 1 - exp(-dt * 24)); y -= f.press
      y = max(y, f.ground + 0.062) // sole thickness
      if (f.step != null) y += 0.045 * sin(PI * f.step)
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
      if (f.locked && !f.run) f.q = qnlerp(f.q, q, 1 - exp(-dt * (f.ball ? 45 : 14))), q = f.q
      else if (f.step != null && f.q) q = qnlerp(f.q, q, smooth(f.step))
      // The shown foot turns a little later than the captured one; its ball must still not move.
      if (f.locked && f.ball && !f.run) { const o = this.offset[this.at[leg[3]]], a = qrot(q, o), b = qrot(endings[k], o); goals[k] = [goals[k][0] + b[0] - a[0], goals[k][1], goals[k][2] + b[2] - a[2]] }
      // The ball of the foot never sinks into the paving; how high it sits in this person's shoe is learned while they stand.
      const ball = goals[k][1] + qrot(q, this.offset[this.at[leg[3]]])[1] - f.ground
      if (f.locked && body.speed < 0.05 && !this.action) f.sole = lerp(f.sole ?? ball, clamp(ball, 0, 0.04), 0.1)
      const sunk = (f.sole ?? 0.012) - 0.008 - ball
      if (sunk > 0) goals[k] = [goals[k][0], goals[k][1] + sunk, goals[k][2]]
      this.reach(leg, goals[k], poles[k], q)
    })
  }
  // Seat, pedals and handlebar as contact points. ride: { seat, tilt, pedals: [p, p], grips: [p, p], q, lean }
  riding(r) {
    const m = r.mount ?? 1, over = smooth((m - 0.22) / 0.5), sit = smooth((m - 0.7) / 0.3), swing = clamp((m - 0.18) / 0.62, 0, 1), arc = sin(swing * PI)
    const seat = m < 1 ? r.beside.map((v, i) => { const a = lerp(v, r.astride[i], over); return lerp(a, r.seat[i], sit) + (i === 1 ? arc * 0.05 : 0) }) : r.seat
    if (m < 1) r = { ...r, seat, bend: lerp(0.06, r.bend, over) + arc * 0.42, look: r.look * sit }
    this.root.q = r.q
    this.pose.p = [0, 0, 0]
    this.root.p = r.seat
    // The back leans and turns until both hands can hold the bar with the elbows still a little bent.
    let bend = r.bend, twist = r.steer * 0.12
    for (let pass = 0; ; pass++) {
      this.additive = [["Bip01 Spine", twist * 0.5, bend, 0], ["Bip01 Spine1", twist * 0.5, bend * 0.55, 0], ["Bip01 Spine2", twist, bend * 0.4, 0], ["Bip01 Neck", r.look * 0.3 - twist, -bend * 0.7, 0], ["Bip01 Head", r.look * 0.5 - twist, -bend * 0.75, -r.lean * 0.4]]
      this.extra = {}
      for (const [b, y, x, z] of this.additive) this.extra[this.at[b]] = qmul(qaxis(0, 1, 0, y), qmul(qaxis(1, 0, 0, x), qaxis(0, 0, 1, z)))
      for (let i = 0; i < this.parent.length; i++) this.bone(i)
      if (pass === 4) break
      const [l, q] = ARMS.map((arm, k) => hypot(...sub(r.grips[k], this.world[this.at[arm[0]]].p)) - (hypot(...this.offset[this.at[arm[1]]]) + hypot(...this.offset[this.at[arm[2]]])) * 0.965)
      const on = m < 1 ? over : 1
      bend = clamp(bend + max(-0.02, (max(l, 0) + max(q, 0)) * 0.95) * on, 0, 0.62); twist = clamp(twist - (l - q) * 0.75 * on, -0.45, 0.45)
    }
    const forward = qrot(r.q, [0, 0, 1]), up = qrot(r.q, [0, 1, 0]), side = qrot(r.q, [1, 0, 0])
    const down = r.down || 0, foot = r.pedals.map((p) => p)
    let toe = 0
    if (down > 0) foot[0] = foot[0].map((v, i) => lerp(v, r.ground[i], smooth(down)) + (i === 1 ? sin(smooth(down) * PI) * 0.05 : 0))
    if (m < 1) {
      // Right foot: off the ground, back and up behind the saddle, then down onto its pedal.
      const P = [r.start, ...r.over, r.pedals[1]], n = P.length - 1, x = smooth(swing) * n, i = min(n - 1, Math.floor(x)), t = x - i, g = (j) => P[clamp(j, 0, n)]
      foot[1] = [0, 1, 2].map((a) => { const p0 = g(i - 1)[a], p1 = g(i)[a], p2 = g(i + 1)[a], p3 = g(i + 2)[a]; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t) })
      toe = arc
    }
    // Slide the hips towards a foot that has to reach the ground.
    if (down > 0 || m < 1) for (let pass = 0; pass < 2; pass++) LEGS.forEach((leg, k) => {
      if (k && m >= 1) return
      const hip = this.world[this.at[leg[0]]].p, d = sub(foot[k], hip), l = hypot(...d), most = (hypot(...this.offset[this.at[leg[1]]]) + hypot(...this.offset[this.at[leg[2]]])) * 0.985
      if (l > most) { const by = mul(d, ((l - most) / l) * (k ? 0.5 : 1)); for (const w of this.world) w.p = add(w.p, by) }
    })
    LEGS.forEach((leg, k) => {
      const flat = k ? 0 : smooth(down), tilt = lerp(r.foot[k], 0, flat) + (k ? toe * 0.9 : 0)
      if (flat || toe) r.foot = r.foot.map((v, i) => (i === k ? tilt : v))
      const s = k ? -1 : 1, rest = qmul(qmul(r.q, qaxis(1, 0, 0, r.foot[k])), this.footRest(k))
      this.reach(leg, foot[k], add(forward, add(mul(up, 0.35), mul(side, 0.12 * s))), rest)
    })
    ARMS.forEach((arm, k) => {
      const s = k ? -1 : 1
      const hand = this.world[this.at[arm[2]]], free = k && this.over ? 1 - smooth(this.over.w) : 1, w = free * (m < 1 ? smooth(k ? (m - 0.06) / 0.3 : m / 0.2) : 1), q = qmul(r.hands, this.handRest(k))
      if (w < 0.001) return
      this.reach(arm, r.grips[k].map((v, i) => lerp(hand.p[i], v, w)), add(mul(up, -0.55), add(mul(side, 0.75 * s), mul(forward, -0.35))), w > 0.999 ? q : qnlerp(hand.q, q, w))
      this.curl(k ? "R" : "L", w); this.thumb(k ? "R" : "L", w)
    })
  }
  // Stretch an arm towards something far away, index finger out. body.point: [x, z] in the world.
  pointing(dt, body) {
    this.aim = clamp((this.aim || 0) + (body.point ? dt / 0.45 : -dt / 0.5), 0, 1)
    if (body.point) this.aimAt = body.point
    if (!this.aim) { this.aimArm = null; return }
    const w = smooth(this.aim), q = this.root.q, right = qrot(q, [-1, 0, 0]), dx = this.aimAt[0] - body.x, dz = this.aimAt[1] - body.z, l = hypot(dx, dz) || 1
    if (!this.aimArm) this.aimArm = dx * right[0] + dz * right[2] > 0 ? 2 : 1
    const k = this.aimArm - 1, arm = ARMS[k], W = this.world, from = W[this.at[arm[0]]].p, hand = W[this.at[arm[2]]].p, len = (hypot(...this.offset[this.at[arm[1]]]) + hypot(...this.offset[this.at[arm[2]]])) * 0.95
    const goal = [from[0] + (dx / l) * len, from[1] + 0.02 + sin(this.time * 5) * 0.008, from[2] + (dz / l) * len], out = mul(right, k ? 0.6 : -0.6)
    this.reach(arm, hand.map((v, i) => lerp(v, goal[i], w) + (i === 1 ? 0 : out[i] * 0.3 * sin(w * PI))), add([0, -0.8, 0], out))
    const c = this.at[arm[2]]; W[c].q = qnlerp(W[c].q, W[this.at[arm[1]]].q, w); this.refresh(c)
    this.curl(k ? "R" : "L", w, 2)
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
    return qmul(qaxis(1, 0, 0, 0.22), qaxis(0, 1, 0, -PI / 2 + 0.42 * s))
  }
  curl(side, w = 1, first = 1) {
    for (let f = first; f < 5; f++) for (const [suffix, a] of [["", 0.75], ["1", 1.15], ["2", 0.8]]) {
      const i = this.at[`Bip01 ${side} Finger${f}${suffix}`]
      if (i === undefined) continue
      const p = this.world[this.parent[i]]
      this.world[i].q = qmul(p.q, w > 0.999 ? qaxis(0, 0, 1, -a) : qnlerp(this.pose.q[i], qaxis(0, 0, 1, -a), w))
      this.world[i].p = add(p.p, qrot(p.q, this.offset[i]))
    }
  }
  // The thumb goes around the bar from the other side.
  thumb(side, w) {
    const h = this.world[this.at[`Bip01 ${side} Hand`]].q, x = qrot(h, [1, 0, 0]), palm = qrot(h, [0, -1, 0]), z = qrot(h, [0, 0, 1]), ids = ["0", "01", "02"].map((n) => this.at[`Bip01 ${side} Finger${n}`])
    if (ids.some((i) => i === undefined)) return
    let out = 0
    ids.forEach((i, n) => {
      const b = this.world[i], p = this.world[this.parent[i]]; b.q = qmul(p.q, this.pose.q[i]); b.p = add(p.p, qrot(p.q, this.offset[i]))
      const now = unit(qrot(b.q, ids[n + 1] === undefined ? [1, 0, 0] : this.offset[ids[n + 1]])); if (!n) out = Math.sign(dot(now, z)) || 1
      const want = unit(add(mul(x, [0.7, 0.75, 0.6][n]), add(mul(palm, [0.75, 0.8, 0.8][n]), mul(z, out * [0.45, 0.05, -0.35][n]))))
      b.q = qmul(qbetween(now, unit(add(mul(now, 1 - w), mul(want, w)))), b.q)
    })
  }
  // Local rotations for the scene graph.
  locals(apply) {
    for (let i = 0; i < this.parent.length; i++) {
      const p = this.parent[i]
      apply(this.clips.bones[i], p < 0 ? this.world[i].q : qmul(qinv(this.world[p].q), this.world[i].q), p < 0 ? this.world[i].p : null)
    }
  }
}
