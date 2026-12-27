// SI units. X forward, Z right. Suspension coordinates are measured from loaded sag.
const FIXED_DT = 1 / 120
const physics = (globalThis.bikePhysics = {
  mass: 88,
  wheelbase: 1.11679,
  springStiffness: 15500,
  dampingRatio: 0.66,
  leanGain: 1,
  pitchGain: 0.87,
  riderLeanResponse: 10,
  secondaryDamping: 0.56,
  maxSubsteps: 12,
  travel: 0.122,
  grip: { asphalt: 1.04, wet: 0.54, gravel: 0.48, dirt: 0.6, grass: 0.38 },
})
function roadHeight(x, z) {
  const t = ((((x + 80) % 160) + 160) % 160) - 80
  const hump = (center, width, h) =>
    Math.abs(t - center) < width
      ? h * (1 + Math.cos((Math.PI * (t - center)) / width)) * 0.5
      : 0
  const edge = Math.abs(z),
    boundary = Math.min(1, Math.max(0, (edge - 3.8) * 4))
  return (
    (hump(15, 0.66, 0.058) + hump(19, 0.77, 0.075) + hump(43, 2.1, 0.4)) *
      Math.min(1, Math.max(0, z * 2)) +
    0.022 * Math.sin((t * Math.PI) / 20) -
    0.008 * Math.min(4, edge) +
    boundary *
      (0.012 * Math.sin((6.2831853 * t) / 1.6) + 0.006 * Math.sin(13 * z))
  )
}
function newDynamics(onEvent = () => {}) {
  const { abs, sin, cos, min, max, sqrt, atan, tan, exp, PI } = Math
  const clip = (x, l, h) => max(l, min(h, x)),
    R = 0.34,
    gravity = 9.81
  let state,
    prev,
    acc = 0,
    display = {},
    eventTime = 0
  function reset() {
    state = {
      x: 0,
      z: 1.83,
      v: 0,
      side: 0,
      yaw: 0,
      turn: 0,
      angle: 0,
      angleV: 0,
      lean: 0,
      leanV: 0,
      height: roadHeight(0, 1.83),
      vy: 0,
      pitch: 0,
      pitchV: 0,
      front: 0,
      rear: 0,
      frontOmega: 0,
      rearOmega: 0,
      frontSpin: 0,
      rearSpin: 0,
      frontLoad: 430,
      rearLoad: 433,
      slip: 0,
      drive: 0,
      brake: 0,
      steer: 0,
      clock: 0,
      phase: 0,
      spin: 0,
      rpm: 0,
      ax: 0,
      ay: 0,
      impact: 0,
      cable: 0,
      cableV: 0,
      weight: 0,
      weightV: 0,
      brace: 0,
      braceV: 0,
      camber: 0,
      ground: 1,
      material: "asphalt",
      distance: 0,
    }
    prev = { ...state }
    acc = eventTime = 0
    display = { ...state }
  }
  reset()
  function spring(k, target, hz, damping, dt) {
    let key = k + "V"
    state[key] +=
      ((target - state[k]) * hz * hz - 2 * damping * hz * state[key]) * dt
    state[k] += state[key] * dt
  }
  function contact(k, offset, dt) {
    let s = state,
      dir = s.yaw + (k === "front" ? s.angle : 0),
      cx = s.x + offset * cos(s.yaw),
      cz = s.z + offset * sin(s.yaw)
    // Sample five rays along the lower wheel arc; choose the highest supported axle.
    let h = -1e9
    for (let i = -2; i <= 2; i++) {
      let u = i * 0.085
      h = max(
        h,
        roadHeight(cx + u * cos(dir), cz + u * sin(dir)) +
          sqrt(R * R - u * u) -
          R,
      )
    }
    let nx =
      (roadHeight(cx + 0.05 * cos(dir), cz + 0.05 * sin(dir)) -
        roadHeight(cx - 0.05 * cos(dir), cz - 0.05 * sin(dir))) *
      10
    let nz =
      (roadHeight(cx - 0.05 * sin(dir), cz + 0.05 * cos(dir)) -
        roadHeight(cx + 0.05 * sin(dir), cz - 0.05 * cos(dir))) *
      10
    let a = abs(cz),
      mat = a < 4 ? "asphalt" : a < 4.8 ? "gravel" : a < 5.7 ? "dirt" : "grass"
    let K = physics.springStiffness,
      m = physics.mass * 0.5,
      rest = (m * gravity) / K,
      compression = h - s.height - offset * sin(s.pitch) + rest
    let travel = physics.travel,
      deflect = clip(compression, 0, travel)
    let rate = clip((deflect - rest - s[k]) / dt, -4, 4)
    let c = 2 * sqrt(m * K) * physics.dampingRatio * (rate < 0 ? 1.12 : 0.84)
    let load =
      K * deflect +
      c * rate +
      K * max(0, deflect - travel * 0.7) ** 2 * 56 +
      max(0, compression - travel) * K * 5
    load = compression > 0 ? clip(load, 0, m * gravity * 11) : 0
    if (compression > 0 && s[k + "Load"] < 2 && rate > 0.28)
      s.impact = max(s.impact, min(1, rate * 0.28))
    if (compression > travel * 0.91)
      s.impact = max(s.impact, min(1, deflect / travel))
    s[k] = deflect - rest
    s[k + "Load"] = load
    return { load, mat, nx, nz, rate, excess: compression - travel }
  }
  function step(keys, skating, wet, dt) {
    Object.assign(prev, state)
    let s = state,
      M = physics.mass
    s.clock += dt
    s.impact *= exp(-dt * 7)
    s.drive +=
      (((keys.w || keys.gas || keys.cruise) && !keys.s && !keys.brake ? 1 : 0) -
        s.drive) *
      (1 - exp(-dt * 9))
    s.brake += ((keys.s || keys.brake ? 1 : 0) - s.brake) * (1 - exp(-dt * 15))
    s.steer +=
      (clip((keys.d ? 1 : 0) - (keys.a ? 1 : 0) + (keys.axis || 0), -1, 1) -
        s.steer) *
      (1 - exp(-dt * 10))
    let front = contact("front", physics.wheelbase / 2, dt),
      rear = contact("rear", -(physics.wheelbase / 2), dt)
    let load = front.load + rear.load,
      grounded = load > 1
    s.ground = +grounded
    s.material = rear.mat === "asphalt" && wet > 0.36 ? "wet" : rear.mat
    const grip = (o) =>
      o.mat === "asphalt"
        ? physics.grip.asphalt * (1 - wet) + physics.grip.wet * wet
        : physics.grip[o.mat] * (1 - 0.25 * wet)
    let mu = grip(rear),
      speed = s.v
    s.camber = 0.5 * (front.nz + rear.nz)
    let cadence = skating
      ? 38 + speed * 5
      : (abs(s.rearOmega) * 30) /
        PI /
        (speed < 3 ? 1.45 : speed < 6 ? 2.1 : 3.1)
    s.rpm += (min(142, cadence) * s.drive - s.rpm) * (1 - exp(-dt * 16))
    s.phase += ((s.rpm * PI) / 30) * dt
    let push = skating
      ? s.drive * (1 - 0.59 * cos(2 * s.phase)) * max(0, 1 - speed / 9) * 3.1
      : s.drive *
        min(3.35, 5.4 / max(speed, 0.1)) *
        (1 + 0.12 * cos(s.phase * 2))
    let drag =
      { asphalt: 0.048, wet: 0.083, grass: 1.1, dirt: 0.49, gravel: 0.68 }[
        s.material
      ] + (skating ? 0.09 + 0.0055 * speed * speed : 0.0028 * speed * speed)
    // Impulse-limited rolling constraint with a separate inertia for each wheel.
    function tire(k, o, force, braking) {
      let omega = k + "Omega",
        I = k === "front" ? 0.145 : 0.193
      // Cadence and available leg speed bound free spin on jumps and wet patches.
      if (skating) force *= Math.min(1, o.load / (M * gravity * 0.26))
      force *= clip((max(5, speed * 1.25 + 1.6) - s[omega] * R) / 1.4, 0, 1)
      let free = s[omega] + (dt * R * (force - braking)) / I
      let desired = (free * R - speed) / ((R * R) / I + 1 / M) / dt
      let limit = grip(o) * o.load,
        tangent = clip(desired, -limit, limit)
      s[omega] = max(0, free - (dt * R * tangent) / I)
      s[k + "Spin"] += dt * (prev[omega] + s[omega]) * 0.5
      return {
        f: tangent,
        lateral: sqrt(max(0, limit * limit - tangent * tangent)),
      }
    }
    let braking = s.brake * M * (skating ? 3.9 : 8.1)
    let F = tire("front", front, 0, braking * 0.68),
      B = tire("rear", rear, M * push, braking * 0.32)
    let target =
      s.steer * min(skating ? 0.81 : 0.59, atan(6.5 / (speed * speed + 0.01)))
    let trail =
      0.014 * (front.rate - rear.rate) * s.steer - 0.012 * s.turn * speed
    spring("angle", target + trail, 18 / (1 + 0.027 * speed), 0.78, dt)
    let curve = tan(s.angle) / physics.wheelbase,
      desiredYaw = speed * curve
    let lateral = (F.lateral + B.lateral) / M
    if (grounded) {
      s.turn +=
        (clip(
          desiredYaw,
          -lateral / max(0.5, speed),
          lateral / max(0.5, speed),
        ) -
          s.turn) *
        (1 - exp(-dt * (5 + mu * 10)))
      s.side +=
        (speed * (s.turn - desiredYaw) * 0.56 - s.side * (mu * 6 + 0.4)) * dt
      s.side = clip(s.side, -speed * 0.45, speed * 0.45)
      let targetLean =
        atan((speed * s.turn) / gravity) * physics.leanGain - 0.45 * s.camber
      spring(
        "lean",
        targetLean - 0.022 * s.angleV,
        13 / (1 + 0.036 * speed),
        0.78,
        dt,
      )
    } else {
      s.leanV += dt * s.steer * 0.85
      s.lean += dt * s.leanV
    }
    s.yaw += s.turn * dt
    s.lean = clip(s.lean, -0.88, 0.88)
    let slope = (front.nx * front.load + rear.nx * rear.load) / max(1, load)
    let acceleration = (F.f + B.f) / M - (grounded ? drag + gravity * slope : 0)
    s.v = max(0, speed + dt * acceleration)
    if (s.v === 0 && grounded && s.brake > 0.1) s.frontOmega = s.rearOmega = 0
    s.ax += (clip((s.v - speed) / dt, -10, 5) - s.ax) * (1 - exp(-dt * 15))
    s.ay += (speed * s.turn - s.ay) * (1 - exp(-dt * 11))
    s.slip = clip((s.rearOmega * R - s.v) / max(1.2, speed), -1, 2)
    let ds = dt * (speed + s.v) * 0.5
    s.spin += ds
    s.distance += ds
    s.x += cos(s.yaw) * ds - sin(s.yaw) * s.side * dt
    s.z += sin(s.yaw) * ds + cos(s.yaw) * s.side * dt
    if (abs(s.x) > 80) {
      let shift = Math.sign(s.x) * 160
      s.x -= shift
      prev.x -= shift
    }
    if (abs(s.z) > 6.45) {
      s.z = clip(s.z, -6.45, 6.45)
      s.impact = min(1, speed * 0.25)
      s.v *= 0.34
      s.side = 0
      s.yaw = -s.yaw
      prev.yaw = s.yaw
      s.turn = 0
    }
    if (skating) {
      s.height = roadHeight(s.x, s.z)
      s.pitch = atan(slope)
      s.vy = 0
    } else {
      let torque =
        (front.load - rear.load) * (physics.wheelbase / 2) +
        M * s.ax * 0.44 * physics.pitchGain
      if (!grounded) torque = 12 * (s.drive - s.brake)
      s.pitchV += (dt * torque) / 30
      s.pitch += dt * s.pitchV
      if (abs(s.pitch) > 0.65) {
        s.pitch = clip(s.pitch, -0.65, 0.65)
        s.pitchV = 0
      }
      s.vy += (load / M - gravity) * dt
      s.height += s.vy * dt
      let penetration = max(front.excess, rear.excess)
      if (penetration > 0.002) {
        s.height += penetration
        s.vy = max(0, s.vy)
      }
    }
    spring(
      "weight",
      clip(-s.ax / 9.81, -0.6, 0.85),
      physics.riderLeanResponse,
      0.84,
      dt,
    )
    spring("brace", s.impact + 0.012 * abs(s.vy), 19, 0.74, dt)
    spring(
      "cable",
      clip(
        -0.006 * s.ax - 0.00016 * speed * speed + 0.014 * front.rate,
        -0.055,
        0.055,
      ),
      23,
      physics.secondaryDamping,
      dt,
    )
    if (s.clock >= eventTime) {
      onEvent({
        surface: s.material,
        speed: s.v,
        impact: s.impact,
        slip: s.slip,
        ground: grounded,
        brake: s.brake,
        wetness: wet,
      })
      eventTime = s.clock + 0.05
    }
  }
  function sample(alpha) {
    for (let key in state)
      display[key] =
        typeof state[key] === "number"
          ? prev[key] + (state[key] - prev[key]) * alpha
          : state[key]
    return display
  }
  return {
    reset,
    dispose() {
      reset()
      onEvent = () => {}
    },
    read: () => state,
    advance(dt, rate, keys, skates, wet) {
      acc = min(FIXED_DT * physics.maxSubsteps, acc + clip(dt, 0, 0.1) * rate)
      while (acc + 1e-10 >= FIXED_DT) {
        step(keys, skates, wet, FIXED_DT)
        acc -= FIXED_DT
      }
      return sample(clip(acc / FIXED_DT, 0, 1))
    },
    single(keys, skates, wet) {
      step(keys, skates, wet, FIXED_DT)
      step(keys, skates, wet, FIXED_DT)
      acc = 0
      Object.assign(prev, state)
      return sample(1)
    },
  }
}
