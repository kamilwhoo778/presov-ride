const T = THREE,
  V = (...a) => new T.Vector3(...a),
  pi = Math.PI,
  { sin, cos, min, max, abs, sqrt } = Math,
  $ = (id) => document.getElementById(id)
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(36, 1, 0.025, 200),
  renderer = createRenderer()
document.body.append(renderer.domElement)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
function resize() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(
    min(
      devicePixelRatio,
      1.8,
      sqrt(tuning.pixelLimit / (innerWidth * innerHeight)),
    ) * quality,
  )
  renderer.setSize(innerWidth, innerHeight)
}
onresize = resize
resize()
scene.background = new T.Color(0xe4e6e5)
scene.fog = new T.FogExp2(0xe4e6e5, 0.041)
scene.add(new T.HemisphereLight(0xfffaff, 0xd4d7df, 0.66))
let sun = new T.DirectionalLight(0xfff6df, 1.85)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, {
  left: -3,
  right: 3,
  bottom: -3,
  top: 3,
  near: 0.1,
  far: 22,
})
sun.shadow.normalBias = 0.002
sun.shadow.bias = -0.00015
scene.add(sun, sun.target)
const rim = new T.DirectionalLight(0xc9eaff, 0.88)
rim.position.set(-2, 3, -4)
scene.add(rim)
function group(p, x = 0, y = 0, z = 0) {
  let a = new T.Group()
  p.add(a)
  a.position.set(x, y, z)
  return a
}
const black = 0x14191f,
  navy = 0x202c3b,
  orange = 0xff4b0a,
  white = 0xf5f4ed,
  skin = 0xc48260,
  steel = 0x86929c,
  blue = 0x154d67
const mats = {},
  tiny = new T.SphereGeometry(1, 8, 6),
  sphere = new T.SphereGeometry(1, 28, 18),
  cube = new T.BoxGeometry()
function mesh(p, g, c, x = 0, y = 0, z = 0) {
  let m = new T.Mesh(g, c.isMaterial ? c : (mats[c] ??= finish(c)))
  p.add(m)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}
function ball(p, c, x, y, z, a, b = a, d = a) {
  let m = mesh(p, a < 0.023 ? tiny : sphere, c, x, y, z)
  m.scale.set(a, b, d)
  return m
}
function box(p, c, x, y, z, a, b, d) {
  let m = mesh(p, cube, c, x, y, z)
  m.scale.set(a, b, d)
  return m
}
function align(m, a, b) {
  let dir = b.clone().sub(a)
  m.position.lerpVectors(a, b, 0.5)
  m.scale.y = dir.length()
  m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize())
  return m
}
function rod(p, c, a, b, r, t = r) {
  return align(mesh(p, new T.CylinderGeometry(t, r, 1, 20), c), a, b)
}
function ring(p, c, x, y, z, r, w) {
  return mesh(p, new T.TorusGeometry(r, w, 10, 64), c, x, y, z)
}
let cv = document.createElement("canvas")
cv.width = cv.height = 1024
let ctx = cv.getContext("2d")
let asphalt = ctx.createImageData(1024, 1024)
for (let i = 0; i < asphalt.data.length; i += 4) {
  let k = 83 + 33 * (Math.random() + Math.random() - 1)
  asphalt.data.set([k, k + 3, k + 6, 255], i)
}
ctx.putImageData(asphalt, 0, 0)
for (let y of [44, 968, 504]) {
  ctx.fillStyle = "#efece1"
  ctx.fillRect(0, y, y === 504 ? 390 : 1024, 14)
}
for (let i = 0; i < 22000; i++) {
  ctx.fillStyle = "#43454b48"
  ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 1.5, 2)
}
let tex = new T.CanvasTexture(cv)
tex.colorSpace = T.SRGBColorSpace
tex.wrapS = tex.wrapT = T.RepeatWrapping
tex.repeat.set(50, 1)
tex.anisotropy = 8
let floor = mesh(
  scene,
  groundStrip(8, 0),
  new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.89,
    bumpMap: tex,
    bumpScale: 0.0018,
  }),
)
floor.rotation.x = -pi / 2
floor.castShadow = false
let verge = mesh(
  scene,
  groundStrip(132, 70),
  new T.MeshStandardMaterial({ color: 0xafb59b }),
)
verge.rotation.x = -pi / 2
verge.position.y = -0.006
verge.castShadow = false
const vergeLeft = verge.clone()
vergeLeft.scale.y = -1
vergeLeft.material.side = T.DoubleSide
scene.add(vergeLeft)
for (let s of [-1, 1])
  for (let i = -144; i <= 144; i += 16) {
    let marker = group(scene, i, 0, s * 7.25)
    box(marker, white, 0, 0.4, 0, 0.1, 0.84, 0.12)
    box(marker, black, 0, 0.65, 0, 0.108, 0.18, 0.126)
    box(marker, orange, 0, 0.65, 0, 0.112, 0.091, 0.077)
  }
let root = group(scene),
  body = group(root),
  cycle = group(body),
  fork = group(cycle, 0.57, 0.34),
  slider = group(fork),
  swing = group(cycle, 0, 0.29),
  wheels = [],
  crank = group(cycle, 0, 0.29),
  torso = group(body),
  head = group(torso, 0, 0.657),
  bones = group(body)
for (let s of [-1, 1]) {
  let front = s > 0,
    w = group(front ? slider : swing, front ? 0 : -0.48, front ? 0 : 0.05)
  wheels.push(w)
  ring(w, black, 0, 0, 0, 0.321, 0.019)
  ring(w, navy, 0, 0, 0, 0.296, 0.014)
  ring(w, steel, 0, 0, 0, 0.308, 0.002)
  rod(w, steel, V(0, 0, -0.055), V(0, 0, 0.055), 0.026)
  for (let i = 0; i < 24; i++) {
    let a = (i * pi) / 12
    rod(
      w,
      i === 0 ? orange : steel,
      V(0.01, 0, i % 2 ? 0.035 : -0.035),
      V(0.29 * cos(a), 0.29 * sin(a), 0),
      i === 0 ? 0.003 : 0.0013,
    )
  }
  for (let j of [-1, 1]) {
    if (!front) {
      rod(
        swing,
        orange,
        V(-0.48, 0.05, j * 0.052),
        V(0, 0, j * 0.04),
        0.011,
        0.016,
      )
      rod(swing, orange, V(-0.48, 0.05, j * 0.052), V(-0.16, 0.41, 0), 0.012)
    }
  }
  rod(crank, black, V(0, 0, s * 0.088), V(0.17 * s, 0, s * 0.088), 0.018, 0.012)
  rod(crank, steel, V(0.17 * s, 0, s * 0.088), V(0.17 * s, 0, s * 0.16), 0.011)
  rod(
    swing,
    steel,
    V(-0.48, 0.05 + s * 0.046, 0.071),
    V(0, s * 0.101, 0.071),
    0.004,
  )
}
for (let [x, y, r] of [[0, 0.29, 0.101]]) {
  ring(cycle, black, x, y, 0.071, r, 0.009)
  ring(cycle, steel, x, y, 0.071, r + 0.007, 0.004)
  for (let i = 0; i < 5; i++)
    rod(
      cycle,
      black,
      V(x, y, 0.071),
      V(x + r * cos(i * 1.257), y + r * sin(i * 1.257), 0.071),
      0.008,
    )
}
let A = V(0, 0.29),
  B = V(-0.14, 0.795),
  C = V(0.48, 0.84)
rod(cycle, orange, A, B, 0.035, 0.024)
rod(cycle, orange, A, V(0.51, 0.705), 0.041, 0.033)
rod(cycle, orange, B, C, 0.024, 0.029)
rod(cycle, orange, V(0.51, 0.705), C, 0.035)
rod(cycle, black, B, V(-0.18, 0.944), 0.019)
ball(cycle, black, -0.163, 0.95, 0, 0.145, 0.028, 0.075)
rod(fork, black, V(-0.065, 0.36), V(-0.11, 0.63), 0.019)
rod(fork, black, V(-0.11, 0.63), V(0.02, 0.655), 0.017)
rod(fork, black, V(0.02, 0.655, -0.31), V(0.02, 0.655, 0.31), 0.015)
for (let s of [-1, 1]) {
  rod(fork, navy, V(0.02, 0.655, s * 0.2), V(0.02, 0.655, s * 0.316), 0.021)
  rod(fork, steel, V(0.07, 0.65, s * 0.18), V(0.083, 0.61, s * 0.29), 0.007)
}
// Sculpted jersey, pelvis, neck and helmet
function loft(p, c, rows) {
  let pts = [],
    idx = [],
    uv = []
  rows.forEach(([y, x, r, w], j) => {
    for (let i = 0; i < 32; i++) {
      uv.push(i / 32, j / rows.length)
      let a = (i * pi) / 16
      pts.push(x + r * cos(a), y, w * sin(a))
      let n = j * 32 + i,
        k = j * 32 + ((i + 1) % 32)
      if (j) idx.push(n - 32, n, k, k, k - 32, n - 32)
    }
  })
  let g = new T.BufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute(pts, 3))
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return mesh(p, g, fabric(c))
}
ball(torso, navy, 0, 0.026, 0, 0.128, 0.132, 0.178)
loft(torso, orange, [
  [0.075, 0, 0.122, 0.163],
  [0.17, 0, 0.106, 0.145],
  [0.32, 0.006, 0.134, 0.18],
  [0.43, 0, 0.122, 0.217],
  [0.49, 0, 0.084, 0.173],
  [0.516, 0, 0.069, 0.074],
])
loft(torso, navy, [
  [0.065, 0, 0.124, 0.166],
  [0.11, 0, 0.119, 0.16],
])
rod(torso, skin, V(0, 0.47), V(0.035, 0.65), 0.064)
ball(head, skin, 0.019, -0.012, 0, 0.101, 0.136, 0.092)
ball(head, skin, 0.065, -0.076, 0, 0.067, 0.067, 0.069)
ball(head, skin, 0.122, -0.031, 0, 0.022, 0.026, 0.019)
ball(head, black, -0.032, 0.019, 0, 0.102, 0.117, 0.099)
ball(head, blue, 0.09, 0.005, 0, 0.057, 0.044, 0.103)
ball(head, white, -0.012, 0.079, 0, 0.154, 0.096, 0.119)
for (let i = -2; i <= 2; i++) {
  let m = ball(
    head,
    black,
    -0.015,
    0.17 - 0.006 * i * i,
    0.034 * i,
    0.087,
    0.009,
    0.009,
  )
  m.rotation.x = i * 0.22
}
for (let s of [-1, 1]) {
  ball(head, skin, -0.016, -0.024, s * 0.092, 0.019, 0.032, 0.012)
  rod(
    head,
    black,
    V(-0.07, 0.052, s * 0.095),
    V(0.04, -0.128, s * 0.065),
    0.006,
  )
  rod(head, black, V(0.069, 0.05, s * 0.093), V(0.04, -0.128, s * 0.065), 0.005)
  rod(head, black, V(0.105, 0.014, s * 0.094), V(-0.04, 0.01, s * 0.097), 0.007)
}
const glow = new T.MeshBasicMaterial({
    color: 0x00ffd5,
    depthTest: false,
    transparent: true,
  }),
  sides = []
function segment(c, r, t) {
  return rod(body, c, V(), V(0, 1), r, t)
}
for (let s of [-1, 1]) {
  let foot = group(body),
    boot = group(foot),
    shoe = group(foot),
    rollers = []
  ball(shoe, white, 0.049, -0.045, 0, 0.146, 0.057, 0.053)
  box(shoe, black, 0.052, -0.093, 0, 0.245, 0.017, 0.089)
  ball(boot, navy, 0.043, -0.021, 0, 0.155, 0.069, 0.062)
  ball(boot, black, -0.012, 0.018, 0, 0.088, 0.104, 0.071)
  box(boot, steel, 0.045, -0.098, 0, 0.272, 0.034, 0.043)
  for (let j = 0; j < 4; j++) {
    let w = group(boot, -0.083 + j * 0.085, -0.128)
    rollers.push(w)
    rod(w, orange, V(0, 0, -0.013), V(0, 0, 0.013), 0.041)
    rod(w, black, V(0, 0, -0.015), V(0, 0, 0.015), 0.025)
    box(w, white, 0, 0, 0, 0.031, 0.006, 0.034)
  }
  for (let j = 0; j < 3; j++) {
    box(boot, white, 0.05 + j * 0.025, 0.034 - j * 0.004, 0, 0.013, 0.012, 0.09)
    box(
      shoe,
      black,
      0.036 + j * 0.024,
      0.006 - j * 0.002,
      0,
      0.012,
      0.008,
      0.077,
    )
  }
  let lines = Array.from({ length: 6 }, () =>
      rod(bones, glow, V(), V(0, 1), 0.006),
    ),
    dots = lines.map(() => ball(bones, glow, 0, 0, 0, 0.022))
  sides.push({
    s,
    foot,
    shoe,
    boot,
    rollers,
    lines,
    dots,
    thigh: segment(fabric(navy), 0.1, 0.077),
    quad: segment(skin, 0.075, 0.061),
    knee: ball(body, skin, 0, 0, 0, 0.063),
    calf: segment(skin, 0.061, 0.039),
    sock: segment(white, 0.047, 0.034),
    cuff: segment(orange, 0.046, 0.046),
    arm: segment(fabric(orange), 0.073, 0.06),
    shoulder: ball(body, fabric(orange), 0, 0, 0, 0.074),
    upper: segment(skin, 0.059, 0.046),
    elbow: ball(body, skin, 0, 0, 0, 0.048),
    fore: segment(skin, 0.048, 0.03),
    hand: ball(body, black, 0, 0, 0, 0.055, 0.046, 0.047),
  })
}
bones.visible = false
equipment()
const deform = installAthlete()
let skating = false,
  paused = false,
  rate = 1,
  keys = {},
  yaw,
  v,
  x,
  z,
  phase,
  spin,
  steer,
  lean,
  drive,
  brake,
  clock,
  rpm,
  mode = 0,
  az = 0.42,
  el = 0.145,
  dist = 4.25,
  faceAz = -1.05,
  faceEl = 0.06,
  faceDist = 0.89
const moveLinkage = linkage(),
  simulator = newDynamics((data) =>
    window.dispatchEvent(new CustomEvent("ridecontact", { detail: data })),
  )
let poseState = simulator.read()
function reset() {
  simulator.reset()
  poseState = simulator.read()
  yaw =
    v =
    x =
    z =
    phase =
    spin =
    steer =
    lean =
    drive =
    brake =
    clock =
    rpm =
      0
  z = 1.83
  keys = {}
  cycle.visible = !skating
  $("bike").classList.toggle("on", !skating)
  $("skate").classList.toggle("on", skating)
  setPause(false)
}
function setPause(b) {
  paused = b
  $("pause").textContent = b ? "▶" : "Ⅱ"
  $("pause").classList.toggle("on", b)
}
reset()
const mix = (a, b, t) => a.clone().lerp(b, t),
  clamp = (n, a, b) => min(b, max(a, n))
function joint(a, b, pole, l, u) {
  let axis = b.clone().sub(a),
    d = max(0.0001, axis.length())
  axis.normalize()
  let along = clamp((l * l - u * u + d * d) / (2 * d), 0, l)
  return a
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(
      pole.addScaledVector(axis, -pole.dot(axis)).normalize(),
      sqrt(max(0, l * l - along * along)),
    )
}
function pose() {
  let S = poseState
  ;({ yaw, v, x, z, phase, spin, steer, lean, drive, brake, clock, rpm } = S)
  root.position.set(x, 0, z)
  root.rotation.y = -yaw
  moveLinkage(S)
  let sway = sin(phase + 0.28) * drive,
    breath = 0.005 * sin(clock * 2.7),
    effort = drive * max(0, 1 - v / 4),
    hip = skating
      ? V(
          -0.055,
          0.986 -
            0.095 * drive -
            0.042 * brake +
            0.027 * cos(2 * phase) * drive,
          -0.123 * sway + 0.19 * lean,
        )
      : V(
          -0.164,
          1.016 + 0.009 * cos(phase * 2) * drive + 0.032 * effort,
          0.024 * sway,
        )
  if (!skating) {
    hip.x += 0.053 * S.weight
    hip.y -= 0.056 * S.brace
    hip.z += 0.008 * S.ay
  }
  torso.position.copy(hip)
  torso.rotation.set(
    skating ? lean * 0.52 - 0.078 * sway : -0.055 * sway,
    skating ? 0.27 * sway : -0.068 * sway,
    (skating
      ? -0.24 - 0.43 * drive - 0.095 * brake
      : -0.81 - 0.05 * drive + 0.072 * brake) +
      breath +
      0.012 * drive * sin(2 * phase + 0.3),
  )
  if (!skating) {
    torso.rotation.z -= 0.105 * S.weight + 0.08 * S.brace
    torso.rotation.x += 0.017 * S.ay
  }
  head.rotation.z = -0.09 * S.brace - S.pitch * 0.65 - torso.rotation.z - 0.1
  head.rotation.y = -steer * 0.36 + 0.026 * sin(clock * 1.6)
  head.rotation.x = 0.021 * sway
  crank.rotation.z = -phase
  for (let o of sides) {
    let { s, foot } = o,
      q = phase + (s < 0 ? pi : 0),
      p = (q / (2 * pi)) % 1,
      recover = max(0, sin(((p - 0.6) * pi) / 0.4)) * (p > 0.6 ? 1 : 0),
      extension = 0.5 - 0.5 * cos(pi * (p < 0.6 ? p / 0.6 : (1 - p) / 0.4))
    o.shoe.visible = !skating
    o.boot.visible = skating
    let ankle = skating
      ? V(
          -0.005 + drive * (0.14 - 0.32 * extension) + s * 0.115 * brake,
          0.169 + recover * 0.16 * drive,
          s * (0.115 + drive * (0.255 * extension - 0.055)),
        )
      : V(0.17 * cos(q) - 0.057, 0.29 - 0.17 * sin(q) + 0.102, s * 0.135)
    foot.position.copy(ankle)
    foot.rotation.y = skating
      ? -s *
        (0.015 +
          drive * (0.065 + 0.235 * extension - 0.14 * recover) +
          0.26 * brake)
      : 0
    foot.rotation.z = skating ? -0.34 * recover * drive : -0.102 * cos(q - 0.28)
    foot.rotation.x = skating ? lean * 0.4 + s * drive * 0.15 * extension : 0
    if (skating) foot.position.y += abs(sin(foot.rotation.z)) * 0.17
    o.rollers.forEach((w) => (w.rotation.z = -spin / 0.041))
    let thigh = hip.clone().add(V(0, 0, s * 0.094)),
      knee = joint(
        thigh,
        ankle,
        V(1, 0, s * (skating ? 0.2 : 0.07)),
        0.451,
        0.448,
      )
    let shoulder = V(0, 0.44, s * 0.195)
      .applyQuaternion(torso.quaternion)
      .add(hip)
    let hand = skating
      ? shoulder
          .clone()
          .add(
            V(
              0.087 + 0.39 * s * sway,
              -0.55 + 0.25 * drive + 0.12 * s * sway,
              s * (0.087 + 0.093 * drive - 0.19 * max(0, s * sway)),
            ),
          )
      : V(0.02, 0.655, s * 0.256)
          .applyQuaternion(fork.quaternion)
          .add(fork.position)
    let elbow = joint(shoulder, hand, V(-0.76, -1, s * 0.48), 0.316, 0.337)
    o.knee.position.copy(knee)
    o.shoulder.position.copy(shoulder)
    o.elbow.position.copy(elbow)
    o.hand.position.copy(hand)
    align(o.thigh, thigh, mix(thigh, knee, 0.69))
    align(o.quad, mix(thigh, knee, 0.64), knee)
    align(o.calf, knee, mix(knee, ankle, 0.68))
    align(o.sock, mix(knee, ankle, 0.63), ankle)
    align(o.cuff, mix(knee, ankle, 0.63), mix(knee, ankle, 0.68))
    align(o.arm, shoulder, mix(shoulder, elbow, 0.57))
    align(o.upper, mix(shoulder, elbow, 0.53), elbow)
    align(o.fore, elbow, hand)
    if (bones.visible) {
      let pts = [ankle, knee, thigh, shoulder, elbow, hand]
      pts.forEach((pt, i) => {
        o.dots[i].position.copy(pt)
        align(o.lines[i], pt, pts[i + 1] || hand)
      })
    }
  }
  deform(hip)
  sun.position.set(x + 5 * cos(lightAngle), 6, z + 5 * sin(lightAngle))
  sun.target.position.copy(root.position)
  $("speed").textContent = (v * 3.6).toFixed(1)
  $("fill").style.width = min(100, v * (skating ? 12 : 7)) + "%"
  $("stats").textContent =
    Math.round(rpm * (skating ? 2 : 1)) +
    (skating ? " STRIDES/MIN" : " RPM") +
    "  ·  " +
    Math.round((lean * 180) / pi) +
    "° LEAN"
  let angle =
      yaw + (mode === 1 ? pi / 2 : mode === 2 ? 0 : mode === 3 ? 0 : az),
    e = mode === 3 ? 1.569 : mode === 1 ? 0.21 : mode === 2 ? 0.055 : el
  let r = dist * max(1, 0.83 / camera.aspect),
    center = V(x, 0.91 + S.height + 0.019 * S.impact * sin(57 * clock), z)
  if (mode === 4) {
    head.getWorldPosition(center)
    center.y -= 0.054
    angle = yaw + faceAz
    e = faceEl
    r = faceDist * max(1, 0.63 / camera.aspect)
  } else if (mode === 1) {
    r = dist * max(1, 0.57 / camera.aspect) * 1.21
    center.y += camera.aspect < 1 ? -0.22 : -0.035
    center.x += 0.43 * cos(yaw)
    center.z += 0.43 * sin(yaw)
  }
  camera.position
    .copy(center)
    .add(V(-sin(angle) * cos(e), sin(e), cos(angle) * cos(e)).multiplyScalar(r))
  camera.lookAt(center)
}
function changeCam(n) {
  mode = n
  $("portrait").classList.toggle("on", n === 4)
  $("cam").textContent = ["Orbit", "Chase", "Side", "Top", "Rider"][mode]
}
$("view").onclick = () => changeCam(mode === 4 ? 1 : (mode + 1) % 4)
$("bike").onclick = () => {
  skating = false
  reset()
}
$("skate").onclick = () => {
  skating = true
  reset()
}
$("pause").onclick = () => setPause(!paused)
$("reset").onclick = reset
$("slow").onclick = () => {
  rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1
  $("slow").textContent = rate + "×"
}
$("step").onclick = () => {
  setPause(true)
  poseState = simulator.single(keys, skating, tuning.wetnessFactor)
}
$("rig").onclick = () => {
  $("rig").classList.toggle("on", (bones.visible = !bones.visible))
}
$("help").onclick = () => {
  let b = paused
  setPause(true)
  $("info").onclose = () => setPause(b)
  $("info").showModal()
}
function key(e, b) {
  if ($("info").open || $("settings").open) return
  let k =
    { ArrowUp: "w", ArrowDown: "s", ArrowLeft: "a", ArrowRight: "d" }[e.key] ||
    e.key.toLowerCase()
  keys[k] = b
  if ("wasd ".includes(k)) e.preventDefault()
  if (!b || e.repeat) return
  if (k === " ") setPause(!paused)
  if (k === "r") reset()
  if (k === "c") $("view").click()
}
onkeydown = (e) => key(e, true)
onkeyup = (e) => key(e, false)
onblur = () => {
  keys = {}
  document.querySelectorAll(".down").forEach((b) => b.classList.remove("down"))
}
let canvas = renderer.domElement,
  ptr = new Map()
function pinch() {
  let [a, b] = ptr.values()
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  ptr.set(e.pointerId, e)
}
canvas.onpointermove = (e) => {
  let old = ptr.get(e.pointerId)
  if (!old) return
  let d = ptr.size === 2 ? pinch() : 0
  ptr.set(e.pointerId, e)
  if (d) {
    if (mode === 4) {
      faceDist = clamp((faceDist * d) / max(1, pinch()), 0.44, 1.8)
      return
    }
    dist = clamp((dist * d) / max(1, pinch()), 1.35, 10)
    return
  }
  if (mode === 4) {
    faceAz -= (e.clientX - old.clientX) * 0.009
    faceEl = clamp(faceEl + (e.clientY - old.clientY) * 0.007, -0.48, 1.2)
    return
  }
  if (mode) {
    az = [0, pi / 2, 0, 0][mode]
    el = [0, 0.21, 0.055, 1.5][mode]
    changeCam(0)
  }
  az -= (e.clientX - old.clientX) * 0.009
  el = clamp(el + (e.clientY - old.clientY) * 0.007, -0.06, 1.55)
}
canvas.onlostpointercapture = (e) => ptr.delete(e.pointerId)
canvas.onwheel = (e) => {
  if (mode === 4)
    faceDist = clamp(faceDist * Math.exp(e.deltaY * 0.001), 0.44, 1.8)
  else dist = clamp(dist * Math.exp(e.deltaY * 0.001), 1.35, 10)
}
mountRideControls()
let lightAngle = 0.64
$("light").onclick = () => {
  lightAngle += pi / 2
}
$("engine").textContent = renderer.software
  ? "Software shading active. Enable WebGL for physically based materials."
  : "WebGL PBR active. Use the sun button to rotate the key light."
batchStatic()
const world = initWorld(),
  taa = temporal(renderer),
  monitor = controls()
let last = performance.now(),
  raf
function frame(t) {
  if (closed) return
  const dt = clamp((t - last) / 1000, 0, 0.1)
  last = t
  if (!paused)
    poseState = simulator.advance(dt, rate, keys, skating, tuning.wetnessFactor)
  if (!window.traceActive) {
    pose()
    world(dt)
    if (taa) taa(dt)
    else renderer.render(scene, camera)
    monitor(dt)
  }
  raf = requestAnimationFrame(frame)
}
cleaners.push(() => {
  cancelAnimationFrame(raf)
  simulator.dispose()
})
raf = requestAnimationFrame(frame)
if (!renderer.software) {
  let pad = document.createElement("canvas")
  pad.width = pad.height = 128
  let g = pad.getContext("2d"),
    gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, "rgba(0,0,0,.32)")
  gradient.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  let m = mesh(
    root,
    new T.PlaneGeometry(2.4, 0.91),
    new T.MeshBasicMaterial({
      transparent: true,
      map: new T.CanvasTexture(pad),
      depthWrite: false,
    }),
    0,
    0.006,
    0,
  )
  m.rotation.x = -pi / 2
  m.castShadow = false
}
