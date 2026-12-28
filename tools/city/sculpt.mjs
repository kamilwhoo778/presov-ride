// Sculpts Neptune's fountain figures as smooth unions of simple shapes and saves one mesh.
// Local frame: metres, Neptune faces +z, his left hand is +x. Usage: node tools/city/sculpt.mjs neptune.bin bust.bin
import fs from "node:fs"
const { hypot, min, max, sin, cos, abs, atan2, PI, floor, sqrt, exp } = Math
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
const hash = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s) }
const noise = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = (a, b, t) => a + (b - a) * t
  return m(m(m(hash(i, j, k), hash(i + 1, j, k), u), m(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), m(m(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), m(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w)
}
// Shapes: round cone between two points, ellipsoid with yaw.
const cone = (a, b, r0, r1 = r0) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9; return (x, y, z) => { const p = x - a[0], q = y - a[1], s = z - a[2], t = max(0, min(1, (p * d[0] + q * d[1] + s * d[2]) / l)); return hypot(p - d[0] * t, q - d[1] * t, s - d[2] * t) - (r0 + (r1 - r0) * t) } }
const ball = (c, r, yaw = 0, tilt = 0) => { const C = cos(yaw), S = sin(yaw), T = cos(tilt), U = sin(tilt), m = min(...r); return (x, y, z) => { const p = x - c[0], q0 = y - c[1], s0 = z - c[2], u = p * C - s0 * S, w0 = p * S + s0 * C, q = q0 * T - w0 * U, w = q0 * U + w0 * T, k = hypot(u / r[0], q / r[1], w / r[2]); return (k - 1) * max(m, min(k, 1) * m) } }
const chain = (pts, k) => { const c = pts.slice(1).map((p, i) => cone(pts[i], p, pts[i][3], p[3])); return (x, y, z) => c.reduce((d, f) => smin(d, f(x, y, z), k), 9) }
const join = (list, k) => (x, y, z) => { let d = 9; for (const f of list) d = smin(d, f(x, y, z), k); return d }
const spiral = (c, turns, r0, r1, y0, y1, t0, t1, n = 26) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = t0 + t * turns * 2 * PI, r = r0 + (r1 - r0) * t; return [c[0] + cos(a) * r, y0 + (y1 - y0) * t, c[1] + sin(a) * r, t1[0] + (t1[1] - t1[0]) * t] })

// Polygonise: one vertex per cell crossed by the surface (surface nets).
const V = [], N = [], C = [], I = []
function polygonise(f, box, h, tone, place = (p) => p, turn = (n) => n) {
  const [x0, y0, z0, x1, y1, z1] = box, nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, g = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[at(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h)
  const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b])
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = []; let inside = 0
    for (let c = 0; c < 8; c++) { v[c] = g[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) inside++ }
    if (!inside || inside === 8) continue
    let s = [0, 0, 0], n = 0
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let q = 0; q < 3; q++) { const A = (a >> q) & 1, B = (b >> q) & 1; s[q] += A + (B - A) * t } n++ }
    const p = [x0 + (i + s[0] / n) * h, y0 + (j + s[1] / n) * h, z0 + (k + s[2] / n) * h], e = h * 0.6
    const d = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)], l = hypot(...d) || 1, m = d.map((q) => q / l)
    // Shade in the crevices, taken from how quickly the shape opens up along the normal.
    let ao = 0; for (const r of [0.03, 0.08, 0.18]) ao += min(1, max(0, f(p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r) / r)) / 3
    id[at(i, j, k)] = V.length; V.push(place(p)); N.push(turn(m)); C.push(tone(p, m) * (0.3 + 0.7 * ao))
  }
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = g[at(i, j, k)] < 0
    if (o !== g[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o)
    if (o !== g[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o)
    if (o !== g[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o)
  }
}

// The mound: rounded boulders with worn grooves, larger ones below.
const TOP = 1.26, boulders = []
for (let i = 0; i < 150; i++) {
  const t = (i + 0.5) / 150, y = 0.12 + t * (TOP - 0.18), R = 1.12 * Math.pow(1 - t * 0.93, 0.72) + 0.12, a = i * 2.39996 + rnd() * 0.5, s = (0.23 - 0.11 * t) * (0.8 + rnd() * 0.5)
  boulders.push(ball([cos(a) * R * 0.93, y, sin(a) * R * 0.93], [s * (1 + rnd() * 0.5), s * 0.85, s], rnd() * 6, (rnd() - 0.5) * 0.9))
}
const heart = (x, y, z) => hypot(x, z) - (1.12 * Math.pow(max(0.001, 1 - (y / TOP) * 0.93), 0.72) + 0.02), core = (x, y, z) => max(heart(x, y, z) * 0.8, y - TOP + 0.05)
const mound = (x, y, z) => { let d = core(x, y, z); if (d > 0.7) return d; for (const b of boulders) d = smin(d, b(x, y, z), 0.045); const g = noise(x * 13, y * 13, z * 13); return d + 0.02 * (g - 0.5) + 0.012 * abs(sin(x * 23 + z * 17 + g * 5)) }
polygonise(mound, [-1.75, 0.2, -1.75, 1.75, 1.5, 1.75], 0.036, (p) => (0.62 + 0.3 * noise(p[0] * 4, p[1] * 4, p[2] * 4)) * (p[1] < 0.62 ? 0.72 : 1))

// Neptune, standing on the mound. y is measured from the top of the rocks.
const body = join([
  ball([0, 0.97, 0], [0.165, 0.13, 0.125]), ball([0.005, 1.13, 0.01], [0.135, 0.17, 0.105]), ball([0.01, 1.34, 0.005], [0.185, 0.19, 0.125]), cone([0.01, 1.48, 0], [0.02, 1.6, 0.03], 0.066, 0.058),
  ball([-0.083, 1.385, 0.09], [0.092, 0.07, 0.05]), ball([0.1, 1.39, 0.09], [0.092, 0.07, 0.05]), ball([-0.045, 1.2, 0.095], [0.042, 0.045, 0.03]), ball([0.05, 1.2, 0.095], [0.042, 0.045, 0.03]), ball([-0.043, 1.11, 0.1], [0.04, 0.042, 0.03]), ball([0.047, 1.11, 0.1], [0.04, 0.042, 0.03]),
  cone([-0.1, 1.49, -0.02], [-0.215, 1.44, 0], 0.062, 0.078), cone([0.12, 1.49, -0.02], [0.225, 1.45, 0.01], 0.062, 0.078),
], 0.045)
const limbs = join([
  chain([[-0.1, 0.92, 0, 0.115], [-0.125, 0.68, 0.045, 0.092], [-0.135, 0.5, 0.05, 0.066], [-0.14, 0.33, 0.0, 0.069], [-0.15, 0.09, -0.01, 0.041]], 0.04), ball([-0.137, 0.505, 0.095], [0.045, 0.05, 0.03]), chain([[-0.15, 0.05, -0.03, 0.045], [-0.165, 0.045, 0.1, 0.04], [-0.17, 0.035, 0.17, 0.03]], 0.03),
  chain([[0.1, 0.92, 0.02, 0.115], [0.16, 0.71, 0.15, 0.093], [0.18, 0.57, 0.22, 0.067], [0.175, 0.4, 0.14, 0.07], [0.17, 0.17, 0.08, 0.041]], 0.04), ball([0.183, 0.58, 0.262], [0.045, 0.05, 0.03]), chain([[0.17, 0.12, 0.06, 0.045], [0.185, 0.115, 0.18, 0.04], [0.19, 0.105, 0.25, 0.03]], 0.03),
  // His right arm crosses the body, the left hand holds the staff at shoulder height.
  chain([[-0.225, 1.43, 0, 0.072], [-0.29, 1.29, 0.03, 0.062], [-0.325, 1.17, 0.07, 0.048], [-0.2, 1.12, 0.17, 0.049], [-0.02, 1.1, 0.22, 0.034]], 0.03), chain([[-0.02, 1.1, 0.22, 0.036], [0.06, 1.09, 0.235, 0.04], [0.1, 1.06, 0.225, 0.025]], 0.02),
  chain([[0.235, 1.44, 0.01, 0.073], [0.31, 1.33, 0.03, 0.062], [0.375, 1.23, 0.07, 0.048], [0.385, 1.34, 0.17, 0.047], [0.365, 1.45, 0.225, 0.033]], 0.03), ball([0.352, 1.485, 0.24], [0.052, 0.05, 0.05]), ...[0, 1, 2, 3].map((i) => cone([0.32, 1.455 + i * 0.022, 0.285], [0.38, 1.455 + i * 0.022, 0.285], 0.012)),
], 0.02)
const head = join([ball([0.02, 1.7, 0.05], [0.082, 0.112, 0.1]), ball([0.02, 1.64, 0.075], [0.06, 0.06, 0.07]), cone([0.022, 1.715, 0.14], [0.024, 1.672, 0.168], 0.011, 0.018), cone([-0.03, 1.735, 0.135], [0.075, 1.735, 0.135], 0.014)], 0.02)
const eyes = [ball([-0.012, 1.712, 0.142], [0.02, 0.012, 0.018]), ball([0.057, 1.712, 0.142], [0.02, 0.012, 0.018])]
const curls = []
for (let i = 0; i < 60; i++) { const a = -PI / 2 + (i / 60) * PI * 2, back = sin(a) < 0.35, y = 1.74 - rnd() * 0.17; if (back) curls.push(ball([0.02 + cos(a) * 0.093, y, 0.035 + sin(a) * 0.1], [0.026, 0.034, 0.026], rnd() * 6)) }
for (let i = 0; i < 46; i++) { const u = rnd() * 2 - 1, v = rnd(); curls.push(ball([0.02 + u * 0.07 * (1 - v * 0.5), 1.645 - v * 0.135, 0.125 + 0.035 * (1 - u * u) - v * 0.015], [0.019, 0.034, 0.02], u)) }
for (const s of [-1, 1]) curls.push(cone([0.022 + s * 0.008, 1.668, 0.17], [0.022 + s * 0.05, 1.652, 0.152], 0.012, 0.009))
const hair = join(curls, 0.02)
const crown = (x, y, z) => { const p = x - 0.02, q = z - 0.045, r = hypot(p, q), a = atan2(q, p), top = 1.835 + 0.05 * Math.pow(abs(cos(a * 3.5)), 1.6); return max(abs(r - 0.094 - (y - 1.79) * 0.14) - 0.012, y - top, 1.775 - y) }
const cloth = (x, y, z) => {
  // Loincloth wrapped round the hips, falling into a mantle behind the left side and down the back.
  const a = atan2(z, x), f = 0.013 * sin(a * 9 + y * 26 + 3 * sin(y * 7)) + 0.01 * sin(a * 17 - y * 40), low = 0.74 + 0.1 * sin(a + 2.6) + 0.03 * sin(a * 5)
  const wrap = max(hypot(x / 1.18, (z - 0.03) * 1.12) - 0.17 - (1.04 - y) * 0.12 - f, y - 1.06 - 0.02 * sin(a * 2), low - y)
  const knot = join([ball([0.07, 1.0, 0.2], [0.075, 0.05, 0.05], 0.4), ball([-0.05, 0.96, 0.19], [0.09, 0.045, 0.045], -0.3), cone([0.05, 0.97, 0.21], [0.0, 0.8, 0.22], 0.045, 0.02)], 0.03)(x, y, z) + 0.008 * sin(x * 60 + y * 50)
  const w = 0.2 + (1.46 - y) * 0.09, g = 0.022 * sin(x * 38 + y * 5) + 0.012 * sin(x * 71 - y * 9), back = max(abs(z + 0.15 + (1.46 - y) * 0.05 + g) - 0.03, abs(x - 0.03) - w, y - 1.5, 0.12 - y)
  const side = max(hypot((x - 0.33 - 0.02 * sin(y * 6)) / 1.2, z - 0.13 - (1.4 - y) * 0.02) - 0.058 - 0.022 * abs(sin(atan2(z - 0.13, x - 0.33) * 4 + y * 5)) - (1.4 - y) * 0.022, y - 1.42, 0.2 - y)
  const strap = chain([[-0.02, 1.06, -0.13, 0.05], [0.2, 1.3, -0.11, 0.05], [0.26, 1.5, -0.03, 0.045], [0.32, 1.42, 0.1, 0.05]], 0.04)(x, y, z) + 0.01 * sin((x - y) * 70)
  return smin(smin(smin(wrap, knot, 0.03), smin(back, side, 0.05), 0.04), strap, 0.04)
}
// Scaly tail of the sea creature curling up by his right leg, and the urn at his left.
const tailPath = [[0.1, 0.05, -0.2, 0.16], [-0.12, 0.08, -0.22, 0.16], [-0.32, 0.14, -0.1, 0.145], [-0.4, 0.3, 0.02, 0.12], [-0.36, 0.48, 0.02, 0.1], [-0.27, 0.6, -0.06, 0.082], [-0.28, 0.75, -0.13, 0.068], [-0.37, 0.84, -0.1, 0.055], [-0.44, 0.78, -0.02, 0.045], [-0.42, 0.7, 0.03, 0.036]], tail0 = chain(tailPath, 0.05), tail = (x, y, z) => { const d = tail0(x, y, z); return d > 0.1 ? d : d + 0.007 * sin(x * 75 + y * 40) * sin(y * 75 - z * 60) }
const urn = join([ball([0.36, 0.22, 0.05], [0.145, 0.2, 0.14]), cone([0.36, 0.4, 0.05], [0.37, 0.48, 0.05], 0.06, 0.05)], 0.04), foot = join([ball([0.18, 0.02, 0.15], [0.16, 0.09, 0.16]), ball([-0.15, -0.03, 0.05], [0.2, 0.07, 0.2]), ball([0.34, 0, 0], [0.2, 0.08, 0.2]), ball([-0.3, -0.02, -0.1], [0.24, 0.1, 0.2])], 0.05)
const neptune = (x, y, z) => {
  if (y > 1.95) return 0.2
  let d = smin(body(x, y, z), limbs(x, y, z), 0.035)
  if (y > 1.45) { d = smin(d, head(x, y, z), 0.03); for (const e of eyes) d = min(max(d, -e(x, y, z) + 0.004), e(x, y, z) + 0.004); d = smin(d, hair(x, y, z), 0.012); d = min(d, crown(x, y, z)) }
  d = smin(d, cloth(x, y, z), 0.012); d = smin(d, tail(x, y, z), 0.02); d = smin(d, urn(x, y, z), 0.015); d = smin(d, foot(x, y, z), 0.05)
  return d + 0.0025 * (noise(x * 45, y * 45, z * 45) - 0.5)
}
polygonise(neptune, [-0.62, -0.1, -0.42, 0.62, 1.92, 0.42], 0.0135, (p) => 1.0 - 0.2 * noise(p[0] * 5, p[1] * 3, p[2] * 5), (p) => [p[0], p[1] + TOP - 0.02, p[2]])

// Four animals on small rocks in the round bays, all looking at Neptune.
const lie = (n, k) => join(Array.from({ length: n }, (_, i) => ball([(rnd() - 0.5) * 0.7 * k, 0.05, (rnd() - 0.5) * 1.0 * k], [0.2 + rnd() * 0.1, 0.13, 0.2 + rnd() * 0.1], rnd() * 6)), 0.05)
const scales = (x, y, z, s, a) => a * sin(x * s) * sin(z * s + y * s * 0.5)
const croc = (() => {
  const spine = chain([[0.35, 0.1, 0.95, 0.02], [0.2, 0.12, 0.72, 0.055], [0.05, 0.17, 0.48, 0.09], [0, 0.23, 0.18, 0.13], [0, 0.26, -0.08, 0.13], [0, 0.34, -0.3, 0.1]], 0.05), headC = join([chain([[0, 0.4, -0.38, 0.095], [0, 0.56, -0.54, 0.075], [0, 0.74, -0.7, 0.045]], 0.04), ball([-0.05, 0.56, -0.44], [0.032, 0.035, 0.032]), ball([0.05, 0.56, -0.44], [0.032, 0.035, 0.032])], 0.02), legs = join([[-1, -0.18], [1, -0.18], [-1, 0.32], [1, 0.32]].map(([s, z]) => chain([[s * 0.09, 0.2, z, 0.055], [s * 0.22, 0.17, z + 0.05, 0.045], [s * 0.24, 0.09, z - 0.1, 0.035]], 0.02)), 0.02), base = lie(7, 1.1)
  return (x, y, z) => { const d = smin(smin(spine(x, y, z), headC(x, y, z), 0.04), legs(x, y, z), 0.03); return smin(d > 0.08 ? d : d + scales(x, y, z, 62, 0.006), base(x, y, z), 0.02) }
})()
const turtle = (() => { const shell = ball([0, 0.24, 0.02], [0.27, 0.17, 0.33]), rest = join([chain([[0, 0.24, -0.28, 0.06], [0, 0.34, -0.42, 0.055], [0, 0.4, -0.5, 0.065]], 0.03), ...[[-1, -0.2], [1, -0.2], [-1, 0.24], [1, 0.24]].map(([s, z]) => cone([s * 0.17, 0.18, z], [s * 0.3, 0.1, z * 1.35], 0.06, 0.045))], 0.02), base = lie(6, 0.9); return (x, y, z) => { const s = shell(x, y, z), g = abs(sin(x * 19)) * abs(sin(z * 17 + 0.4)); return smin(smin(max(s + 0.012 * (1 - g) ** 4, 0.13 - y), rest(x, y, z), 0.02), base(x, y, z), 0.02) } })()
const frog = (() => { const b = join([ball([0, 0.3, -0.02], [0.17, 0.15, 0.23], 0, -0.45), ball([0, 0.42, -0.2], [0.135, 0.08, 0.11]), ball([-0.08, 0.5, -0.19], [0.04, 0.042, 0.04]), ball([0.08, 0.5, -0.19], [0.04, 0.042, 0.04]), ...[-1, 1].flatMap((s) => [chain([[s * 0.13, 0.22, 0.1, 0.08], [s * 0.25, 0.27, -0.04, 0.055], [s * 0.2, 0.13, 0.1, 0.04], [s * 0.24, 0.11, -0.1, 0.03]], 0.02), chain([[s * 0.1, 0.3, -0.14, 0.05], [s * 0.15, 0.13, -0.2, 0.032], [s * 0.17, 0.11, -0.3, 0.028]], 0.02)])], 0.025), base = lie(6, 0.8); return (x, y, z) => smin(b(x, y, z) + 0.003 * noise(x * 60, y * 60, z * 60), base(x, y, z), 0.02) })()
const snake = (() => { const b = chain([...spiral([0, 0.02], 2.3, 0.33, 0.13, 0.16, 0.34, 0.6, [0.045, 0.07], 40), [0.03, 0.44, -0.04, 0.062], [0, 0.58, -0.12, 0.055], [0, 0.68, -0.22, 0.05], [0, 0.7, -0.33, 0.052], [0, 0.68, -0.42, 0.028]], 0.015), base = lie(7, 0.95); return (x, y, z) => { const d = b(x, y, z); return smin(d > 0.06 ? d : d + scales(x, y, z, 80, 0.004), base(x, y, z), 0.02) } })()
// World bearings from the map: crocodile in front, turtle on his right, frog on his left, snake behind.
for (const [f, yaw] of [[croc, 0], [frog, PI / 2], [snake, PI], [turtle, -PI / 2]]) {
  const c = cos(yaw), s = sin(yaw), go = ([x, y, z]) => [x * c + z * s, y, -x * s + z * c]
  polygonise(f, [-0.62, 0.02, -0.85, 0.62, 0.9, 1.1], 0.0205, (p) => 0.8 + 0.2 * noise(p[0] * 6, p[1] * 6, p[2] * 6), (p) => { const q = go(p), o = go([0, 0, 3.05]); return [q[0] + o[0], q[1] + 0.27, q[2] + o[2]] }, go)
}
save(process.argv[2])
// A bearded gentleman with a high collar, cut off below the shoulders.
const bust = join([ball([0, 0.52, 0.01], [0.088, 0.125, 0.108]), ball([0, 0.455, 0.045], [0.062, 0.07, 0.07]), cone([0, 0.3, -0.01], [0, 0.43, 0], 0.068, 0.062), cone([0, 0.535, 0.115], [0, 0.49, 0.142], 0.011, 0.018), cone([-0.045, 0.555, 0.098], [0.045, 0.555, 0.098], 0.014), ball([-0.092, 0.51, 0], [0.014, 0.034, 0.022]), ball([0.092, 0.51, 0], [0.014, 0.034, 0.022]), cone([-0.15, 0.24, -0.02], [0.15, 0.24, -0.02], 0.085), ball([0, 0.17, 0.02], [0.225, 0.15, 0.125]), ball([0, 0.06, 0], [0.12, 0.09, 0.1])], 0.035)
const beard = join([ball([0, 0.415, 0.085], [0.048, 0.062, 0.042]), ball([0, 0.375, 0.088], [0.026, 0.045, 0.028]), cone([-0.045, 0.462, 0.112], [0, 0.474, 0.13], 0.012, 0.015), cone([0.045, 0.462, 0.112], [0, 0.474, 0.13], 0.012, 0.015)], 0.018), lapels = join([cone([-0.05, 0.33, 0.07], [-0.02, 0.12, 0.14], 0.02), cone([0.05, 0.33, 0.07], [0.02, 0.12, 0.14], 0.02), cone([0, 0.3, 0.07], [0, 0.22, 0.125], 0.026)], 0.01)
polygonise((x, y, z) => { let d = smin(bust(x, y, z), beard(x, y, z) + 0.003 * sin(y * 210 + x * 90), 0.014); d = smin(d, lapels(x, y, z), 0.012); for (const s of [-1, 1]) { const e = hypot(x - s * 0.034, (y - 0.53) * 1.5, z - 0.108) - 0.013; d = max(d, 0.004 - e) } return max(d, -y) }, [-0.3, -0.02, -0.2, 0.3, 0.7, 0.24], 0.0105, () => 1)
save(process.argv[3])
function save(file) {
  const n = V.length, out = Buffer.alloc(8 + n * 12 + I.length * 4)
  out.writeUInt32LE(n, 0); out.writeUInt32LE(I.length, 4)
  V.forEach((p, i) => { const o = 8 + i * 12; for (let k = 0; k < 3; k++) { out.writeInt16LE(Math.round(p[k] * 7000), o + k * 2); out.writeInt8(max(-127, min(127, Math.round(N[i][k] * 127))), o + 6 + k) } out.writeUInt8(max(0, min(255, Math.round(C[i] * 255))), o + 9) })
  I.forEach((v, i) => out.writeUInt32LE(v, 8 + n * 12 + i * 4))
  fs.writeFileSync(file, out); console.log(`${file}: ${n} vertices, ${I.length / 3} triangles, ${(out.length / 1e6).toFixed(2)} MB`)
  for (const a of [V, N, C, I]) a.length = 0
}
