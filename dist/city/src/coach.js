// The vehicles of the Prešov transport company: the 18 m trolleybus Škoda 27 Tr (Solaris body) and its 12 m sister,
// the Solaris Urbino 12, in the company's red, white and dark red. Built from the published dimensions and from what
// photographs show. Pure geometry, no engine. Forward +X, up +Y, right +Z; every body stands on its own origin.
import { Mesh } from "./geometry.js"

const { cos, sin, hypot, max, min, abs, sign, pow, PI, sqrt } = Math
export const AXLE = { overhang: 2.7, wheelbase: 5.9, joint: 7.7, trailer: 4.2 }
export const WHEEL = 0.478, DOOR = { low: 0.36, high: 2.42, leaf: 0.63 }
const RED = [0.88, 0.22, 0.18], WHITE = [0.94, 0.94, 0.93], MAROON = [0.44, 0.11, 0.16], BLACK = [0.045, 0.045, 0.05], TRIM = [0.09, 0.09, 0.1], GREY = [0.62, 0.63, 0.64], YELLOW = [0.95, 0.74, 0.08], STEEL = [0.78, 0.78, 0.76]

// Half width of the body at a height.
const WIDE = [[0.28, 1.2], [0.34, 1.235], [0.5, 1.262], [1.1, 1.275], [2.42, 1.262], [2.5, 1.25], [2.94, 1.165], [3.02, 1.1], [3.07, 0.98]]
export function wide(y) {
  for (let i = 1; i < WIDE.length; i++) if (y <= WIDE[i][0]) { const [a, p] = WIDE[i - 1], [b, q] = WIDE[i]; return p + ((q - p) * max(0, y - a)) / (b - a) }
  return WIDE[WIDE.length - 1][1]
}
const slope = (y) => { const d = (wide(y + 0.02) - wide(y - 0.02)) / 0.04, l = hypot(1, d); return [1 / l, -d / l] }
// Coloured bands from skirt to roof edge: lower edge, upper edge, colour, material, number of steps.
const SIDE = [[0.3, 0.52, MAROON, "coach", 3], [0.52, 0.9, WHITE, "coach", 4], [0.9, 1.1, RED, "coach", 3], [1.1, 1.135, TRIM, "coach", 1], [1.135, 2.42, BLACK, "pane", 7], [2.42, 2.45, TRIM, "coach", 1], [2.45, 2.95, BLACK, "gloss", 4], [2.95, 3.07, RED, "coach", 3]]
const ARCH = 0.74, CROWN = 1.02
const archAt = (d) => (abs(d) >= ARCH ? 0 : 0.3 + (CROWN - 0.3) * pow(1 - pow(abs(d) / ARCH, 4.2), 1 / 2.6))

class Kit {
  constructor() { this.mesh = {} }
  get(name) { return (this.mesh[name] ??= new Mesh()) }
}
// A quad with its own four normals.
function patch(m, p, n, col, uv) {
  const i = p.map((q, k) => m.vertex(q, n[k], uv ? uv[k][0] : 0, uv ? uv[k][1] : 0, col))
  m.index.push(i[0], i[1], i[2], i[0], i[2], i[3])
}
// Bodyside between x0 (rear) and x1 (front). s: 1 right, -1 left.
function side(kit, s, x0, x1, { axles, doors = [], windows, front }) {
  const xs = new Set([x0, x1])
  for (let x = x0; x < x1; x += 0.35) xs.add(x)
  for (const a of axles) for (let k = -14; k <= 14; k++) xs.add(a + ARCH * sin((k / 14) * PI / 2))
  for (const d of doors) { xs.add(d - DOOR.leaf); xs.add(d + DOOR.leaf) }
  if (front) xs.add(x1 - 0.2)
  const X = [...xs].filter((x) => x >= x0 - 1e-6 && x <= x1 + 1e-6).sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.004)
  const levels = SIDE.map(([a, b, , , n]) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n))
  const arch = (x) => { let y = 0; for (const a of axles) y = max(y, archAt(x - a)); return y }
  // Over a wheel the bands are pressed together into a rim that follows the arch.
  const rim = (y) => (y <= 0.52 ? (y - 0.3) * 0.32 : y <= 0.9 ? 0.07 + (y - 0.52) * 0.01 : 0.074 + (y - 0.9) * 0.08)
  const at = (x, y) => { const a = arch(x), h = y < 1.135 && a ? max(y, min(a + rim(y), 1.128)) : y, out = a && y <= 0.52 ? 0.022 : 0; return [x, h, s * (wide(h) + out * min(1, a))] }
  for (let i = 0; i < X.length - 1; i++) {
    const [a, b] = [X[i], X[i + 1]], mid = (a + b) / 2, door = doors.some((d) => abs(mid - d) < DOOR.leaf)
    SIDE.forEach(([, , col, mat], k) => {
      for (let j = 0; j < levels[k].length - 1; j++) {
        const lo = levels[k][j], hi = levels[k][j + 1]
        if (door && hi <= DOOR.high + 0.02) continue
        let c = col, m = mat
        if (front && b > x1 - 0.21 && hi <= 1.11) { c = BLACK; m = "gloss" } else if (front && hi <= 1.11 && a > axles[0] - ARCH - 0.12 && (s < 0 || a > axles[0] + ARCH)) c = RED
        const P = [at(a, lo), at(b, lo), at(b, hi), at(a, hi)], q = P.map((v) => { const [z, y] = slope(v[1]); return [0, y, s * z] })
        const order = s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]
        patch(kit.get(m), order.map((o) => P[o]), order.map((o) => q[o]), c, order.map((o) => [P[o][0], P[o][1]]))
        // Inner lining behind the panels.
        if (hi <= 1.11 && !(arch(mid) > 0)) patch(kit.get("inside"), order.slice().reverse().map((o) => [P[o][0], P[o][1], s * (wide(P[o][1]) - 0.05)]), order.map(() => [0, 0, -s]), [0.72, 0.73, 0.73])
      }
    })
  }
  // Raised lip around every wheel.
  for (const a of axles) if (a > x0 && a < x1) {
    const N = 36, P = (k, o) => { const t = (k / N) * PI, x = -cos(t), e = [a + sign(x) * pow(abs(x), 0.62) * (ARCH + o), 0.3 + (CROWN - 0.3 + o) * pow(sin(t), 0.62)]; return e }, m = kit.get("coach")
    for (let k = 0; k < N; k++) {
      const q = [P(k, 0), P(k + 1, 0), P(k + 1, 0.075), P(k, 0.075)], at = (p, e) => [p[0], p[1], s * (wide(p[1]) + e)], o = s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2], f = (e0, e1, i, j) => m.quad(at(q[i], e0), at(q[j], e0), at(q[j], e1), at(q[i], e1), MAROON)
      patch(m, o.map((i) => at(q[i], 0.024)), o.map(() => [0, 0, s]), MAROON); f(0, 0.024, 3, 2); f(0.024, 0, 3, 2); f(-0.05, 0.024, 0, 1); f(0.024, -0.05, 0, 1)
    }
  }
  // Pillars behind the glass and frames of the hopper windows.
  const post = (x, w = 0.09) => { const z = s * 1.215; kit.get("inside").box(x - w / 2, 1.05, min(z, z + s * 0.03), x + w / 2, 2.5, max(z, z + s * 0.03), BLACK) }
  for (const [a, b, hopper] of windows) {
    post(a); post(b)
    const g = kit.get("gloss"), t = (x, y) => [x, y, s * (wide(y) + 0.003)]
    for (const x of [a, b]) g.slat(t(x, 1.14), t(x, 2.42), [0.014, 0, 0], [0, 0, 0.008], [0.02, 0.02, 0.02], 0.002)
    if (hopper) { const e = 0.13, lo = 2.02, hi = 2.36; for (const [p, q] of [[t(a + e, lo), t(b - e, lo)], [t(a + e, hi), t(b - e, hi)]]) g.slat(p, q, [0, 0.03, 0], [0, 0, 0.018], TRIM, 0.004); for (const x of [a + e, b - e]) g.slat(t(x, lo), t(x, hi), [0.03, 0, 0], [0, 0, 0.018], TRIM, 0.004) }
  }
  // Seams in the panels, amber side lights and the castle battlements of the company's livery.
  for (const [a] of windows) if (arch(a) === 0) kit.get("gloss").slat([a, 0.32, s * (wide(0.32) + 0.001)], [a, 1.1, s * (wide(1.1) + 0.001)], [0.006, 0, 0], [0, 0, 0.004], [0.2, 0.05, 0.06], 0.001)
  for (const x of [...axles.flatMap((a) => [a + 1.05, a - 1.0]), (x0 + x1) / 2]) if (x > x0 && x < x1 && !doors.some((d) => abs(x - d) < 0.75)) kit.get("lamp").box(x - 0.05, 0.42, min(s * 1.25, s * 1.275), x + 0.05, 0.46, max(s * 1.25, s * 1.275), [0.95, 0.42, 0.04])
}
function battlements(kit, s, x) {
  const m = kit.get("coach"), z = (y) => s * (wide(y) + 0.004), bar = (cx, w, lo, hi, c) => {
    const lean = 0.06, P = [[cx - w / 2, lo, z(lo)], [cx + w / 2, lo, z(lo)], [cx + w / 2 + s * 0 + lean * (hi - lo) * 2, hi, z(hi)], [cx - w / 2 + lean * (hi - lo) * 2, hi, z(hi)]], o = s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]
    patch(m, o.map((k) => P[k]), o.map(() => [0, 0, s]), c)
  }
  for (const [k, h] of [[0, 0.1], [1, 0.2], [2, 0.12], [3, 0.24], [4, 0.1]]) bar(x + k * 0.2, 0.105, 0.9 - h, 0.905, RED)
  for (let k = 0; k < 5; k++) bar(x + 0.02 + k * 0.2, 0.085, 0.515, 0.7, MAROON)
}
// Curved end of a body. dir: 1 front, -1 rear. x: where the straight side ends, d: depth, n: squareness.
function nose(kit, x, dir, d, n, bands, rake) {
  const N = 44, S = (k) => { const t = (k / N) * PI - PI / 2, c = max(0, cos(t)), z = sign(sin(t)) * pow(abs(sin(t)), 2 / n) , e = pow(c, 2 / n); return [e, z] }
  const at = (k, y) => { const [e, z] = S(k); return [x + dir * e * (d - rake(y)), y, z * wide(y)] }
  const normal = (k, y) => {
    const a = at(max(0, k - 0.5), y), b = at(min(N, k + 0.5), y), u = at(k, y + 0.03), v = at(k, y - 0.03), t = [b[0] - a[0], 0, b[2] - a[2]], w = [u[0] - v[0], u[1] - v[1], u[2] - v[2]]
    let q = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]]; const l = hypot(...q) || 1; q = q.map((v) => v / l)
    const out = q[0] * dir + q[2] * sign(b[2] + a[2]) * 0.2; return out < 0 ? q.map((v) => -v) : q
  }
  for (const [lo, hi, paint, steps] of bands) for (let j = 0; j < steps; j++) for (let k = 0; k < N; k++) {
    const y0 = lo + ((hi - lo) * j) / steps, y1 = lo + ((hi - lo) * (j + 1)) / steps, [, z] = S(k + 0.5), [col, mat] = paint(z, (y0 + y1) / 2)
    const P = [at(k, y0), at(k + 1, y0), at(k + 1, y1), at(k, y1)], n = [normal(k, y0), normal(k + 1, y0), normal(k + 1, y1), normal(k, y1)], o = dir > 0 ? [1, 0, 3, 2] : [0, 1, 2, 3]
    patch(kit.get(mat), o.map((q) => P[q]), o.map((q) => n[q]), col, o.map((q) => [P[q][2], P[q][1]]))
  }
  // A point on the skin at a given z.
  const skin = (z, y, out = 0) => { let lo = 0, hi = N; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (at(m, y)[2] < z) lo = m; else hi = m } const p = at(lo, y), q = normal(lo, y); return { p: p.map((v, i) => v + q[i] * out), n: q } }
  return { at, S, N, skin }
}
function roof(kit, outline, col) {
  const rings = [[1, 3.07], [0.9, 3.095], [0.6, 3.115], [0, 3.12]], m = kit.get("coach"), n = outline.length
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
    const [a, b] = [outline[i], outline[(i + 1) % n]], P = (p, [k, y]) => [p[0], y, p[1] * k], q = [P(a, rings[r]), P(b, rings[r]), P(b, rings[r + 1]), P(a, rings[r + 1])], up = (p, k) => { const l = hypot(p[1] * 0.35 * k, 1); return [0, 1 / l, (p[1] * 0.35 * k) / l] }
    patch(m, q, [up(a, rings[r][0]), up(b, rings[r][0]), up(b, rings[r + 1][0]), up(a, rings[r + 1][0])], col)
  }
}
// Box with chamfered long edges, for everything on the roof.
function hump(m, x0, x1, w, y0, y1, col, taper = 0.5, soft = 0.12) {
  const prof = [[-w, y0], [-w, y1 - soft], [-w + soft, y1], [w - soft, y1], [w, y1 - soft], [w, y0]], end = (p) => (p[1] > y0 + 0.01 ? taper : 0)
  for (let i = 0; i < prof.length - 1; i++) { const [a, b] = [prof[i], prof[i + 1]]; m.quad([x0 + end(a), a[1], a[0]], [x1 - end(a), a[1], a[0]], [x1 - end(b), b[1], b[0]], [x0 + end(b), b[1], b[0]], col) }
  for (const [x, e] of [[x0, 1], [x1, -1]]) { const P = prof.map((p) => [x + e * end(p), p[1], p[0]]), f = [P[0], P[1], P[4], P[5]], g = [P[1], P[2], P[3], P[4]]; for (const q of [f, g]) e > 0 ? m.quad(q[0], q[1], q[2], q[3], col) : m.quad(q[3], q[2], q[1], q[0], col) }
}
function disc(m, c, n, r, col, sides = 20, ring = 0) {
  const u = abs(n[1]) > 0.9 ? [1, 0, 0] : [n[2], 0, -n[0]], l = hypot(...u), a = u.map((v) => v / l), b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]
  const P = (t, q) => c.map((v, i) => v + (a[i] * cos(t) + b[i] * sin(t)) * q)
  for (let i = 0; i < sides; i++) { const s = (i / sides) * 2 * PI, t = ((i + 1) / sides) * 2 * PI; if (ring) m.quad(P(s, ring), P(s, r), P(t, r), P(t, ring), col, undefined, n); else m.tri(c, P(s, r), P(t, r), n, [[0, 0], [1, 0], [1, 1]], col) }
}
function seat(kit, x, z, y, face = 1) {
  const m = kit.get("inside"), blue = [0.1, 0.2, 0.55], f = face
  m.slat([x - f * 0.2, y + 0.45, z], [x + f * 0.22, y + 0.47, z], [0, 0.07, 0], [0, 0, 0.42], blue, 0.02)
  m.slat([x - f * 0.2, y + 0.45, z], [x - f * 0.3, y + 1.12, z], [0.06, 0, 0], [0, 0, 0.42], blue, 0.02)
  m.slat([x - f * 0.235, y + 0.4, z], [x - f * 0.345, y + 1.14, z], [0.03, 0, 0], [0, 0, 0.45], [0.55, 0.56, 0.58], 0.012)
  m.bar([x - f * 0.33, y + 1.18, z - 0.17], [x - f * 0.33, y + 1.18, z + 0.17], 0.015, 0.015, 7, [0.35, 0.36, 0.38])
  m.box(x - 0.13, y, z - 0.05, x + 0.13, y + 0.42, z + 0.05, [0.4, 0.41, 0.43])
}
function sitter(kit, x, z, y, face, tint, hair, skin = [0.78, 0.58, 0.47]) {
  const m = kit.get("inside"), hip = y + 0.52
  m.lathe(x - face * 0.05, hip, z, [[0.13, 0], [0.19, 0.12], [0.2, 0.36], [0.17, 0.5], [0.07, 0.58], [0.055, 0.64]], 12, tint)
  m.lathe(x - face * 0.02, hip + 0.62, z, [[0.045, 0], [0.085, 0.06], [0.1, 0.14], [0.09, 0.22], [0.045, 0.275], [0, 0.285]], 12, skin)
  m.lathe(x - face * 0.045, hip + 0.7, z, [[0.09, 0.02], [0.112, 0.1], [0.1, 0.18], [0.05, 0.225], [0, 0.235]], 12, hair)
  for (const s of [-1, 1]) { m.bar([x, hip + 0.03, z + s * 0.09], [x + face * 0.42, hip + 0.02, z + s * 0.1], 0.08, 0.06, 8, [0.12, 0.13, 0.18]); m.bar([x + face * 0.42, hip, z + s * 0.1], [x + face * 0.4, y + 0.06, z + s * 0.1], 0.055, 0.045, 8, [0.12, 0.13, 0.18]); m.bar([x - face * 0.05, hip + 0.46, z + s * 0.2], [x + face * 0.08, hip + 0.18, z + s * 0.22], 0.05, 0.042, 8, tint); m.bar([x + face * 0.08, hip + 0.18, z + s * 0.22], [x + face * 0.3, hip + 0.1, z + s * 0.08], 0.042, 0.035, 8, tint) }
}
const COATS = [[0.2, 0.24, 0.33], [0.45, 0.16, 0.15], [0.55, 0.5, 0.42], [0.13, 0.13, 0.15], [0.25, 0.36, 0.3], [0.62, 0.6, 0.58]], HAIR = [[0.12, 0.08, 0.05], [0.35, 0.24, 0.14], [0.55, 0.52, 0.5], [0.06, 0.05, 0.05], [0.6, 0.45, 0.25]]
function cabin(kit, x0, x1, { axles, doors, rows, seed = 1 }) {
  const m = kit.get("inside"), y = 0.37
  m.box(x0, y - 0.06, -1.2, x1, y, 1.2, [0.2, 0.21, 0.23]); m.box(x0, 2.5, -1.12, x1, 2.53, 1.12, [0.82, 0.83, 0.83])
  for (const z of [-0.78, 0.78]) kit.get("light").box(x0 + 0.3, 2.485, z - 0.05, x1 - 0.3, 2.497, z + 0.05, [1, 0.97, 0.9])
  for (const d of doors) { m.box(d - 0.62, y, 1.02, d + 0.62, y + 0.006, 1.2, YELLOW); for (const e of [-0.75, 0.75]) m.bar([d + e, y, 0.98], [d + e, 2.5, 0.95], 0.018, 0.018, 8, STEEL) }
  // Boxes over the wheels.
  for (const a of axles) for (const s of [-1, 1]) { m.box(a - 0.74, y, Math.min(s * 0.64, s * 0.69), a + 0.74, 1.08, Math.max(s * 0.64, s * 0.69), [0.6, 0.61, 0.62]); m.box(a - 0.74, 1.05, Math.min(s * 0.64, s * 1.2), a + 0.74, 1.09, Math.max(s * 0.64, s * 1.2), [0.6, 0.61, 0.62]) }
  for (const z of [-0.52, 0.52]) { m.bar([x0 + 0.2, 2.02, z], [x1 - 0.2, 2.02, z], 0.017, 0.017, 8, STEEL); for (let x = x0 + 0.6; x < x1 - 0.4; x += 1.75) { m.bar([x, y, z], [x, 2.5, z], 0.017, 0.017, 8, STEEL); for (const e of [0.35, 0.75, 1.15]) { m.bar([x + e, 2.02, z], [x + e, 1.9, z], 0.007, 0.007, 4, TRIM); m.lathe(x + e, 1.82, z, [[0.035, 0], [0.042, 0.02], [0.035, 0.04]], 8, [0.75, 0.75, 0.75]) } } }
  let k = seed
  for (const [x, z, face = 1, lift = 0] of rows) { seat(kit, x, z, y + lift, face); k = (k * 7 + 3) % 31; if (k % 5 < 2) sitter(kit, x, z, y + lift, face, COATS[k % 6], HAIR[k % 5]) }
  for (const [x, z] of doors.map((d) => [d - 0.82, 0.86])) { m.slat([x, 1.15, z], [x, 1.5, z], [0.07, 0, 0], [0, 0, 0.15], [0.95, 0.6, 0.08], 0.02) }
}
// Texts are painted on a canvas by the caller; rows of the sheet from the top, u from left to right.
// Panels, ceiling and lights that are only seen from inside.
function lining(kit, x0, x1, doors, axles, { nose = 0, tail = false } = {}) {
  const m = kit.get("inside"), wall = [0.66, 0.67, 0.68], sky = [0.86, 0.86, 0.84], sill = [0.2, 0.2, 0.21]
  const box = (a, b, y0, y1, s, z0, z1, c) => m.box(a, y0, min(s * z0, s * z1), b, y1, max(s * z0, s * z1), c)
  for (const s of [-1, 1]) {
    let a = x0; const cuts = (s > 0 ? doors.map((d) => [d, 0.68]) : []).concat(axles.map((d) => [d, 0.75])).sort((p, q) => p[0] - q[0])
    for (const [d, w] of [...cuts, [null]]) { const b = d === null ? x1 : d - w; if (b - a > 0.05) { box(a, b, 0.36, 1.12, s, 1.195, 1.215, wall); box(a, b, 1.1, 1.135, s, 1.17, 1.225, sill) } if (d !== null) a = d + w }
    box(x0, x1, 2.44, 2.75, s, 1.16, 1.18, sky); box(x0, x1, 2.6, 2.75, s, 0.98, 1.17, sky)
  }
  const down = (a, b, z0, z1, y, c, mat = m) => mat.quad([a, y, z0], [b, y, z0], [b, y, z1], [a, y, z1], c)
  down(x0, x1 + nose, -1.2, 1.2, 2.74, sky); for (const z of [-0.62, 0.62]) for (let x = x0 + 0.3; x < x1 - 0.9; x += 1.25) down(x, x + 1, z - 0.06, z + 0.06, 2.735, [1, 1, 1], kit.get("light"))
  if (nose) { m.box(x1 + nose - 0.03, 2.4, -1.05, x1 + nose, 2.76, 1.05, sill); m.box(x1, 2.36, -1.15, x1 + nose, 2.4, 1.15, sill) }
  if (tail) m.box(x0, 0.36, -1.19, x0 + 0.03, 1.5, 1.19, wall)
}
export const TEXT = { front: [0, 0.25, 1], side: [0.25, 0.25, 1], back: [0.5, 0.25, 0.28], number: [0.5, 0.25, 0.3, 0.3], label: [0.5, 0.25, 0.4, 0.6], plate: [0.75, 0.25, 0.4], signs: [0.75, 0.25, 0.4, 0.45] }
function text(m, name, a, b, c, d) { const [top, h, w, x = 0] = TEXT[name], lo = 1 - top - h + 0.004, hi = 1 - top - 0.004; m.quad(a, b, c, d, [1, 1, 1], [[x, lo], [x + w, lo], [x + w, hi], [x, hi]]) }

// A strip laid on a curved end, on both sides, between two edges given as functions of |z|.
function overlay(kit, n, z0, z1, low, high, col, mat = "gloss") {
  const N = 14, m = kit.get(mat)
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) {
    const a = z0 + ((z1 - z0) * i) / N, b = z0 + ((z1 - z0) * (i + 1)) / N, y = (z, k) => low(z) + ((high(z) - low(z)) * k) / 3, Q = [[a, j], [b, j], [b, j + 1], [a, j + 1]].map(([z, k]) => n.skin(s * z, y(z, k), 0.003))
    const flip = s * Math.sign(Q[0].n[0]) > 0 ? [1, 0, 3, 2] : [0, 1, 2, 3]
    patch(m, flip.map((k) => Q[k].p), flip.map((k) => Q[k].n), col)
  }
}
function mirrors(kit, x) {
  const m = kit.get("gloss")
  for (const s of [-1, 1]) {
    m.bar([x - 0.02, 2.62, s * 1.18], [x + 0.16, 2.66, s * 1.38], 0.022, 0.02, 8, BLACK); m.bar([x + 0.16, 2.66, s * 1.38], [x + 0.17, 2.42, s * 1.42], 0.02, 0.018, 8, BLACK)
    m.slat([x + 0.18, 1.98, s * 1.44], [x + 0.18, 2.42, s * 1.44], [0.09, 0, 0], [0, 0, 0.25], BLACK, 0.03)
    kit.get("chrome").slat([x + 0.128, 2.02, s * 1.44], [x + 0.128, 2.38, s * 1.44], [0.012, 0, 0], [0, 0, 0.2], [0.8, 0.85, 0.9], 0.004)
  }
}
function face(kit, x, d) {
  const rake = (y) => max(0, y - 1.1) * 0.085 + max(0, 0.5 - y) * 0.12 + max(0, y - 2.95) * 0.9
  const n = nose(kit, x, 1, d, 4.6, [
    [0.28, 0.36, () => [BLACK, "gloss"], 1], [0.36, 1.02, (z, y) => (abs(z) > 0.985 ? [BLACK, "gloss"] : [RED, "coach"]), 12], [1.02, 1.1, (z) => [abs(z) > 0.93 ? BLACK : RED, abs(z) > 0.93 ? "gloss" : "coach"], 2], [1.1, 1.24, () => [BLACK, "gloss"], 2],
    [1.24, 2.5, (z) => (abs(z) > 0.955 ? [BLACK, "gloss"] : [BLACK, "pane"]), 12], [2.5, 2.96, () => [BLACK, "gloss"], 5], [2.96, 3.07, () => [RED, "coach"], 3]], rake)
  const l = kit.get("lamp"), c = kit.get("chrome"), g = kit.get("gloss")
  overlay(kit, n, 0.66, 1.235, (z) => 0.6 + max(0, 0.9 - z) * 0.1, (z) => 0.69 + (z - 0.66) * 0.36, BLACK); overlay(kit, n, 0.84, 1.235, (z) => 0.4 + (z - 0.84) * 0.05, (z) => 0.52 + (z - 0.84) * 0.16, BLACK)
  for (const s of [-1, 1]) {
    for (const [z, y, r] of [[0.86, 0.725, 0.066], [1.03, 0.76, 0.066], [0.98, 0.5, 0.052]]) { const q = n.skin(s * z, y, 0.006); disc(c, q.p, q.n, r + 0.014, [0.75, 0.76, 0.78], 24, r); disc(kit.get("head"), q.p.map((v, i) => v + q.n[i] * 0.004), q.n, r, [1, 0.97, 0.9], 24) }
    const q = n.skin(s * 1.16, 0.8, 0.012); disc(l, q.p, q.n, 0.03, [0.95, 0.45, 0.05], 14)
    // Wipers at rest, crossing the foot of the windscreen.
    const a = n.skin(s * 0.08, 1.18, 0.05).p, b = n.skin(s * 0.92, 1.33, 0.035).p; g.bar(a, b, 0.014, 0.009, 7, BLACK); const e = n.skin(s * 0.25, 1.29, 0.03).p, f = n.skin(s * 1.02, 1.42, 0.03).p; g.bar(e, f, 0.009, 0.009, 6, BLACK)
  }
  const grid = (name, z0, z1, y0, y1, out, mat = "texts") => { const N = 12, m = kit.get(mat), [top, h, w, u = 0] = TEXT[name]; for (let i = 0; i < N; i++) { const a = z1 + ((z0 - z1) * i) / N, b = z1 + ((z0 - z1) * (i + 1)) / N, P = (z, y) => n.skin(z, y, out).p, uv = (k, v) => [u + (w * k) / N, 1 - top - (v ? 0.004 : h - 0.004)]; m.quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), [1, 1, 1], [uv(i, 0), uv(i + 1, 0), uv(i + 1, 1), uv(i, 1)]) } }
  grid("front", -0.92, 0.92, 2.56, 2.89, 0.006, "display"); grid("number", -0.22, 0.22, 0.42, 0.56, 0.006); grid("signs", 0.62, 1.0, 0.88, 1.0, 0.006)
  // Seam above the bumper.
  for (let i = 0; i < 16; i++) { const z = -0.95 + i * 0.11875, a = n.skin(z, 0.6, 0.001).p, b = n.skin(z + 0.11875, 0.6, 0.001).p; g.bar(a, b, 0.004, 0.004, 4, [0.25, 0.04, 0.04]) }
  mirrors(kit, x + 0.12)
  return n
}
function tail(kit, x, trolley) {
  const n = nose(kit, x, -1, 0.3, 7.5, [
    [0.3, 0.6, () => [MAROON, "coach"], 4], [0.6, 0.74, () => [BLACK, "gloss"], 2], [0.74, 1.0, (z) => (abs(z) > 0.985 ? [BLACK, "gloss"] : [WHITE, "coach"]), 3], [1.0, 1.5, (z, y) => (abs(z) > 0.985 ? [BLACK, "gloss"] : [RED, "coach"]), 10],
    [1.5, 1.62, () => [BLACK, "gloss"], 2], [1.62, 2.46, (z) => (abs(z) > 0.94 ? [BLACK, "gloss"] : [BLACK, "pane"]), 6], [2.46, 2.95, () => [BLACK, "gloss"], 4], [2.95, 3.07, () => [RED, "coach"], 3]], (y) => max(0, y - 1) * 0.03 + max(0, y - 2.95) * 0.6)
  overlay(kit, n, 0.6, 1.235, (z) => 1.5 - (z - 0.6) * 0.62, () => 1.52, BLACK)
  for (const s of [-1, 1]) {
    [[1.12, "brake", [0.9, 0.04, 0.03]], [0.98, "lamp", [0.95, 0.42, 0.04]], [0.84, "brake", [0.9, 0.04, 0.03]], [0.7, "chrome", [0.9, 0.9, 0.9]]].forEach(([z, mat, col]) => { const q = n.skin(s * z, 0.67, 0.008); disc(kit.get("chrome"), q.p, q.n, 0.062, [0.7, 0.7, 0.72], 20, 0.05); disc(kit.get(mat), q.p.map((v, i) => v + q.n[i] * 0.004), q.n, 0.05, col, 20) })
    const q = n.skin(s * 0.95, 2.86, 0.006); kit.get("brake").slat([q.p[0], q.p[1], q.p[2] - 0.09], [q.p[0], q.p[1], q.p[2] + 0.09], [0, 0.03, 0], [0.012, 0, 0], [0.9, 0.05, 0.03], 0.004)
    const r = n.skin(s * 0.95, 0.42, 0.006); kit.get("brake").slat([r.p[0], r.p[1], r.p[2] - 0.1], [r.p[0], r.p[1], r.p[2] + 0.1], [0, 0.04, 0], [0.012, 0, 0], [0.7, 0.04, 0.03], 0.004)
  }
  const m = kit.get("texts"), back = (z, y, o) => n.skin(z, y, o).p, plate = (mat, name, z, w, y0, y1) => text(kit.get(mat), name, back(z - w, y0, 0.008), back(z + w, y0, 0.008), back(z + w, y1, 0.008), back(z - w, y1, 0.008))
  plate("display", "back", 0, 0.24, 2.56, 2.88)
  if (trolley) {
    plate("texts", "number", 0, 0.24, 0.38, 0.54)
    // Raised cover of the retrievers.
    const c = kit.get("coach"), P = [[-0.62, 1.0], [0.62, 1.0], [0.72, 1.24], [0.5, 1.33], [-0.5, 1.33], [-0.72, 1.24]], X = x - 0.31, o = (q, e) => [X - 0.075 * e, q[1], q[0] * (e ? 0.96 : 1)]
    for (let i = 0; i < 6; i++) c.quad(o(P[(i + 1) % 6], 0), o(P[i], 0), o(P[i], 1), o(P[(i + 1) % 6], 1), RED)
    for (let i = 1; i < 5; i++) c.tri(o(P[0], 1), o(P[i], 1), o(P[i + 1], 1), [-1, 0, 0], [[0, 0], [1, 0], [1, 1]], RED)
  } else plate("texts", "plate", 0, 0.27, 0.4, 0.52)
  return n
}
function shell(kit, o) {
  const { x0, x1 } = o
  for (const s of [-1, 1]) side(kit, s, x0, x1, { ...o, doors: s > 0 ? o.doors : [], windows: s > 0 ? o.right : o.left })
  // Wheel housings and underside.
  const m = kit.get("inside")
  for (const a of o.axles) for (const s of [-1, 1]) for (let k = 0; k < 14; k++) { const P = (i) => { const x = a + ARCH * -cos((i / 14) * PI) * 0.999; return [x, max(0.3, archAt(x - a)) + 0.01] }, [p, q] = [P(k), P(k + 1)], z = [s * 1.24, s * 0.7]; m.quad([p[0], p[1], z[s > 0 ? 1 : 0]], [q[0], q[1], z[s > 0 ? 1 : 0]], [q[0], q[1], z[s > 0 ? 0 : 1]], [p[0], p[1], z[s > 0 ? 0 : 1]], [0.03, 0.03, 0.03], undefined, [0, -1, 0]) }
  for (const a of o.axles) { m.bar([a, WHEEL, -0.95], [a, WHEEL, 0.95], 0.09, 0.09, 10, [0.06, 0.06, 0.06]); for (const s of [-1, 1]) m.quad(...(s > 0 ? [[a - ARCH, 0.2, 0.7], [a + ARCH, 0.2, 0.7], [a + ARCH, 1.05, 0.7], [a - ARCH, 1.05, 0.7]] : [[a + ARCH, 0.2, -0.7], [a - ARCH, 0.2, -0.7], [a - ARCH, 1.05, -0.7], [a + ARCH, 1.05, -0.7]]), [0.03, 0.03, 0.03]) }
  m.box(x0, 0.27, -1.18, x1, 0.31, 1.18, [0.04, 0.04, 0.04])
  // Sills under the doors.
  for (const d of o.doors) kit.get("coach").box(d - DOOR.leaf, 0.3, 1.18, d + DOOR.leaf, 0.355, 1.262, YELLOW)
}
const spread = (a, b, n, hopper = true) => Array.from({ length: n }, (_, i) => [b - ((b - a) * (i + 1)) / n, b - ((b - a) * i) / n, hopper])
// Seats two and two, facing forward.
const pairs = (list, face = 1, lift = 0) => list.flatMap(([x, s]) => [[x, s * 0.98, face, lift], [x, s * 0.54, face, lift]])

export function front(long, number = 0) {
  const kit = new Kit(), end = long ? -7.15 : -9.3 + 0.3, axles = [0, -AXLE.wheelbase], doors = long ? [1.44, -2.95] : [1.44, -2.95, -7.35], nx = AXLE.overhang - 0.5
  shell(kit, { x0: end, x1: nx, axles, doors, front: true, right: [...spread(-2.2, 0.74, 2), [end + 0.05, -3.7, true]].concat(long ? [] : [[-6.65, -3.7, true]]).filter(([a, b]) => b - a > 0.3 && !(!long && a < -8)), left: [[1.0, 1.75, false], ...spread(end + 0.06, 0.95, long ? 5 : 6)] })
  const n = face(kit, nx, 0.5), t = long ? null : tail(kit, end, false)
  const outline = []
  for (let k = n.N; k >= 0; k--) { const p = n.at(k, 3.07); outline.push([p[0], p[2]]) }
  if (t) for (let k = 0; k <= t.N; k++) { const p = t.at(k, 3.07); outline.push([p[0], p[2]]) } else outline.push([end, -0.98], [end, 0.98])
  roof(kit, outline, RED)
  for (const s of [-1, 1]) for (const x of long ? [-4.2] : [-4.3]) if (s < 0 || x < -3.6) battlements(kit, s, s < 0 ? x : -4.85)
  battlements(kit, -1, long ? -2.6 : -2.4)
  const top = kit.get("coach")
  if (long) { hump(top, -7.0, 0.6, 1.0, 3.05, 3.2, RED, 0.7, 0.08); hump(top, -6.9, -1.9, 0.98, 3.15, 3.46, RED, 0.55, 0.12) }
  else { hump(top, -5.6, -2.2, 0.85, 3.05, 3.32, [0.9, 0.9, 0.9], 0.3); hump(top, -8.7, -6.6, 0.9, 3.05, 3.24, RED, 0.3); for (let k = 0; k < 9; k++) kit.get("gloss").box(-5.1 + k * 0.28, 3.32, -0.5, -4.98 + k * 0.28, 3.332, 0.5, TRIM) }
  const rows = [...pairs([[-0.02, -1], [-1.35, -1], [-2.1, -1], [-4.55, -1], [-4.6, 1], [-1.3, 1]]), ...pairs([[-5.9, -1], [-5.9, 1], [0, 1]], -1, 0.42)].concat(long ? pairs([[-6.75, -1]]) : pairs([[-6.6, -1], [-7.5, -1], [-8.4, -1], [-8.5, 1]]))
  cabin(kit, end + 0.02, 1.2, { axles, doors, rows: rows.filter(([x, z]) => !(z > 0 && doors.some((d) => abs(x - d) < 0.95))), seed: 3 + number })
  lining(kit, end + 0.03, 2.05, doors, axles, { nose: 0.3, tail: !long })
  const m = kit.get("inside")
  // Driver's place on the left.
  m.box(0.95, 0.37, -1.2, 1.0, 2.3, -0.35, [0.3, 0.31, 0.33]); m.box(0.95, 0.31, -1.15, 2.35, 0.36, 1.15, [0.2, 0.2, 0.22]); m.box(2.12, 0.37, -1.12, 2.5, 1.12, 0.3, [0.13, 0.13, 0.14]); m.slat([2.05, 1.06, -0.72], [2.35, 1.2, -0.72], [0, 0.05, 0], [0, 0, 0.7], [0.1, 0.1, 0.11], 0.02)
  for (let i = 0; i < 18; i++) { const P = (k) => { const a = (k / 18) * 2 * PI; return [1.98 + sin(a) * 0.1, 1.16 + sin(a) * 0.2, -0.72 + cos(a) * 0.23] }; m.bar(P(i), P(i + 1), 0.016, 0.016, 6, [0.05, 0.05, 0.05]) }
  seat(kit, 1.45, -0.72, 0.52, 1); sitter(kit, 1.45, -0.72, 0.52, 1, [0.16, 0.2, 0.32], HAIR[number % 5])
  // Numbers, name of the company and destination on the sides.
  const label = (s, x, w, y0, y1, name, mat = "texts") => { const z = (y) => s * (wide(y) + 0.005); s > 0 ? text(kit.get(mat), name, [x - w, y0, z(y0)], [x + w, y0, z(y0)], [x + w, y1, z(y1)], [x - w, y1, z(y1)]) : text(kit.get(mat), name, [x + w, y0, z(y0)], [x - w, y0, z(y0)], [x - w, y1, z(y1)], [x + w, y1, z(y1)]) }
  label(-1, 1.62, 0.15, 1.2, 1.36, "number"); label(-1, 1.08, 0.28, 1.17, 1.36, "label"); label(1, 0.5, 0.14, 1.18, 1.34, "number"); label(1, -0.25, 0.72, 2.5, 2.8, "side", "display"); label(-1, -0.6, 0.72, 2.5, 2.8, "side", "display")
  return { mesh: kit.mesh, doors, axles }
}
// Rear half of the articulated trolleybus. Origin on the ground below the joint.
export function rear(number = 0) {
  const kit = new Kit(), x1 = -0.55, x0 = -7.6 + 0.3, axles = [-AXLE.trailer], doors = [-2.55, -6.1]
  shell(kit, { x0, x1, axles, doors, right: [[-1.85, x1 - 0.04, false], [-5.35, -3.3, true], [x0 + 0.04, -6.8, false]], left: spread(x0 + 0.05, x1 - 0.05, 4) })
  const t = tail(kit, x0, true), outline = [[x1, 0.98]]
  outline.length = 0; outline.push([x1, -0.98]); const back = []; for (let k = 0; k <= t.N; k++) { const p = t.at(k, 3.07); back.push([p[0], p[2]]) }
  outline.length = 0; outline.push([x1, 0.98], [x1, -0.98], ...back)
  roof(kit, outline, [0.8, 0.8, 0.8])
  battlements(kit, -1, -2.6); battlements(kit, -1, -6.4); battlements(kit, 1, -5.3 + 0.35)
  const c = kit.get("coach"), g = kit.get("gloss"), rack = [0.05, 0.05, 0.05]
  hump(c, -2.5, -0.65, 1.0, 3.05, 3.42, RED, 0.3); hump(kit.get("inside"), -5.6, -2.8, 0.8, 3.08, 3.28, [0.7, 0.71, 0.72], 0.2)
  // Bases and springs of the poles, and the rack that catches them.
  for (const s of [-1, 1]) { g.lathe(-3.0, 3.25, s * 0.3, [[0.16, 0], [0.16, 0.1], [0.1, 0.13], [0.08, 0.26], [0, 0.27]], 16, [0.75, 0.62, 0.1]); for (const e of [-0.06, 0.06]) g.bar([-3.0, 3.44, s * 0.3 + e], [-3.75, 3.5, s * 0.3 + e], 0.022, 0.022, 8, [0.35, 0.36, 0.38]) }
  const R = [[-7.35, 3.12, -0.75], [-7.45, 3.42, -1.0], [-7.45, 3.5, -0.78], [-7.42, 3.6, -0.62], [-7.42, 3.6, -0.12], [-7.42, 3.48, 0], [-7.42, 3.6, 0.12], [-7.42, 3.6, 0.62], [-7.45, 3.5, 0.78], [-7.45, 3.42, 1.0], [-7.35, 3.12, 0.75]]
  for (let i = 0; i < R.length - 1; i++) g.bar(R[i], R[i + 1], 0.016, 0.016, 7, rack)
  for (const s of [-1, 1]) { g.bar([-7.45, 3.42, s * 1.0], [-6.9, 3.42, s * 0.9], 0.014, 0.014, 6, rack); g.bar([-6.9, 3.42, s * 0.9], [-6.9, 3.1, s * 0.8], 0.014, 0.014, 6, rack); g.bar([-7.42, 3.42, s * 0.3], [-7.35, 3.1, s * 0.2], 0.016, 0.016, 6, rack) }
  g.bar([-7.45, 3.42, -1], [-7.45, 3.42, 1], 0.016, 0.016, 7, rack)
  cabin(kit, x0 + 0.02, x1, { axles, doors, rows: [...pairs([[-1.35, -1], [-2.15, -1], [-5.6, -1], [-6.4, -1], [-7.0, -1]]), ...pairs([[-4.2, -1], [-4.2, 1]], 1, 0.42), ...pairs([[-3.4, -1]], -1)], seed: 11 + number })
  lining(kit, x0 + 0.03, x1, doors, axles, { tail: true })
  for (const y of [1.2]) { const z = -(wide(y) + 0.005); text(kit.get("texts"), "number", [-0.75, y, z], [-1.05, y, z], [-1.05, y + 0.16, z], [-0.75, y + 0.16, z]) }
  return { mesh: kit.mesh, doors, axles }
}
// One leaf of a door, hung on x = 0; w: 1 opens towards +X.
export function leaf(w) {
  const kit = new Kit(), g = kit.get("gloss"), W = DOOR.leaf * 0.985, z = (y) => wide(y) + 0.002, col = [0.06, 0.06, 0.065], E = 0.055, F = [[0, E], [W - E, W]]
  const quad = (m, a, b, lo, hi, c) => { for (let k = 0; k < 4; k++) { const y0 = lo + ((hi - lo) * k) / 4, y1 = lo + ((hi - lo) * (k + 1)) / 4, x = [a * w, b * w].sort((p, q) => p - q); m.quad([x[0], y0, z(y0)], [x[1], y0, z(y0)], [x[1], y1, z(y1)], [x[0], y1, z(y1)], c); if (m === g) m.quad([x[1], y0, z(y0) - 0.04], [x[0], y0, z(y0) - 0.04], [x[0], y1, z(y1) - 0.04], [x[1], y1, z(y1) - 0.04], c) } }
  for (const [a, b] of F) quad(g, a, b, DOOR.low, DOOR.high, col)
  quad(g, E, W - E, DOOR.low, DOOR.low + 0.09, col); quad(g, E, W - E, DOOR.high - 0.07, DOOR.high, col); quad(kit.get("pane"), E, W - E, DOOR.low + 0.09, DOOR.high - 0.07, BLACK)
  kit.get("inside").bar([w * (W - 0.12), 0.95, 1.2], [w * (W - 0.12), 1.75, 1.19], 0.016, 0.016, 8, [0.9, 0.9, 0.9])
  return kit.mesh
}
// Road wheel lying on its axle (Z). out: 1 dished towards +Z.
export function wheel(out, twin = false) {
  const m = new Mesh(), t = new Mesh(), rim = new Mesh(), R = WHEEL, turn = (src, dst) => { const b = dst.position.length / 3; for (let i = 0; i < src.position.length; i += 3) { const [x, y, z] = src.position.slice(i, i + 3), [a, c, e] = src.normal.slice(i, i + 3); dst.position.push(x, -z * out, y * out); dst.normal.push(a, -e * out, c * out); dst.color.push(...src.color.slice(i, i + 3)); dst.uv.push(0, 0) } dst.index.push(...src.index.map((k) => k + b)) }
  const rubber = [0.05, 0.05, 0.052], steel = [0.72, 0.73, 0.75], back = twin ? -0.56 : -0.27
  t.lathe(0, 0, 0, [[0.29, back], [0.4, back + 0.005], [R - 0.02, back + 0.02], [R, back + 0.05], [R, back + 0.115], [R - 0.012, back + 0.12], [R - 0.012, back + 0.13], [R, back + 0.135], [R, -0.14], [R - 0.012, -0.135], [R - 0.012, -0.125], [R, -0.12], [R, -0.05], [R - 0.02, -0.02], [0.41, 0], [0.33, -0.004], [0.3, -0.02]], 56, rubber)
  rim.lathe(0, 0, 0, [[0, -0.075], [0.075, -0.075], [0.085, -0.01], [0.1, -0.012], [0.105, -0.085], [0.19, -0.09], [0.235, -0.16], [0.262, -0.13], [0.285, -0.03], [0.302, -0.012], [0.305, -0.02]], 48, steel)
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI; rim.lathe(cos(a) * 0.145, -0.09, sin(a) * 0.145, [[0.017, 0], [0.017, 0.03], [0, 0.034]], 6, [0.45, 0.46, 0.48]); const b = a + PI / 10; rim.lathe(cos(b) * 0.213, -0.118, sin(b) * 0.213, [[0.026, 0], [0.024, 0.004], [0, 0.004]], 10, [0.02, 0.02, 0.02]) }
  turn(t, m); const chrome = new Mesh(); turn(rim, chrome)
  return { rubber: m, coach: chrome }
}
// One fold of the bellows between the two halves; thin, open below.
export function fold() {
  const m = new Mesh(), P = [[-1.2, 0.36], [-1.235, 0.5], [-1.25, 1.2], [-1.25, 2.3], [-1.2, 2.72], [-1.02, 2.98], [-0.75, 3.06], [0.75, 3.06], [1.02, 2.98], [1.2, 2.72], [1.25, 2.3], [1.25, 1.2], [1.235, 0.5], [1.2, 0.36]], d = 0.041, grey = [0.7, 0.71, 0.73]
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b] = [P[i], P[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]), n = [0, (b[0] - a[0]) / l, -(b[1] - a[1]) / l], o = (p, e) => [0, p[1] + n[1] * e, p[0] + n[2] * e]
    for (const [x0, e0, x1, e1] of [[-d, 0, 0, 0.03], [0, 0.03, d, 0]]) { const q = [[x0, e0, a], [x1, e1, a], [x1, e1, b], [x0, e0, b]].map(([x, e, p]) => { const v = o(p, e); return [x, v[1], v[2]] }); m.quad(q[0], q[1], q[2], q[3], grey, undefined, n.map((v, k) => (k ? v * 0.8 : x0 < 0 ? -0.6 : 0.6))) ; m.quad(q[3], q[2], q[1], q[0], grey, undefined, n) }
    // The valley between two folds: it opens on the outside of a bend, so there is spare cloth behind the next fold.
    { const q = [[d, 0, a], [d + 0.1, -0.02, a], [d + 0.1, -0.02, b], [d, 0, b]].map(([x, e, p]) => { const v = o(p, e); return [x, v[1], v[2]] }), dark = [0.4, 0.41, 0.43]; m.quad(q[0], q[1], q[2], q[3], dark, undefined, n); m.quad(q[3], q[2], q[1], q[0], dark, undefined, n) }
  }
  return { inside: m }
}
