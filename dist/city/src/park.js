// Neptune's fountain, the paths and lawns around it, and the bank in front of the raised houses.
import { triangulate } from "./geometry.js"
import { BASIN, PARK, PATHS, FENCE, TERRACES } from "./terrain.js"
const { cos, sin, hypot, PI, max, min } = Math

const local = (x, y, z) => { const c = cos(BASIN.yaw), s = sin(BASIN.yaw); return [BASIN.x + x * c + z * s, y, BASIN.z - x * s + z * c] }
// A square with a round bay on every side.
function basin() {
  const S = 3.3, R = 1.42, out = []
  for (let q = 0; q < 4; q++) {
    const c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q], add = (x, z) => out.push([x * c - z * s, x * s + z * c])
    add(S, S); add((S + R) / 2, S)
    for (let i = 0; i <= 18; i++) { const a = (i / 18) * PI; add(cos(a) * R, S + sin(a) * R) }
    add(-(S + R) / 2, S)
  }
  return out
}
function offset(p, w) {
  const n = p.length
  return p.map((b, i) => {
    const a = p[(i + n - 1) % n], c = p[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], l = hypot(...u) || 1, m = hypot(...v) || 1
    const N = [u[1] / l + v[1] / m, -u[0] / l - v[0] / m], k = hypot(...N) || 1, cosine = max(0.55, (N[0] * u[1] - N[1] * u[0]) / l / k)
    return [b[0] + (N[0] / k / cosine) * w, b[1] + (N[1] / k / cosine) * w]
  })
}
function fountain(out, world, sculpture) {
  const st = out.at(BASIN.x, BASIN.z).get("plaster"), wa = out.get("water"), white = [0.93, 0.92, 0.88], line = basin(), n = line.length
  const wall = [[0.34, 0], [0.34, 0.11], [0.25, 0.14], [0.22, 0.34], [0.29, 0.38], [0.32, 0.47], [0.24, 0.56], [-0.05, 0.57], [-0.15, 0.5], [-0.15, 0.1]], rings = wall.map(([w, y]) => offset(line, w).map(([x, z]) => local(x, y, z)))
  for (let j = 0; j < wall.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, dirt = j === 0 || j === 8 ? 0.72 : j === 2 ? 0.9 : 1; st.quad(rings[j][k], rings[j][i], rings[j + 1][i], rings[j + 1][k], white.map((v) => v * dirt)) }
  const pool = offset(line, -0.1).map(([x, z]) => local(x, 0.43, z))
  for (let i = 0; i < n; i++) { const a = pool[(i + 1) % n], b = pool[i]; wa.tri(local(0, 0.43, 0), a, b, [0, 1, 0], [[0, 0], [1, 0], [1, 1]], [1, 1, 1]) }
  world.addCircle(BASIN.x, BASIN.z, 4.95)
  if (sculpture) figures(out.get("sculpt"), sculpture, BASIN.x, 0, BASIN.z, BASIN.yaw)
  // Thin jets from the animals' mouths to the rocks, and one at Neptune's feet.
  const jet = (a, b, up, dots = 34) => { for (let i = 0; i < dots; i++) { const q = (t) => local(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 4 * up * t * (1 - t), a[2] + (b[2] - a[2]) * t), t = i / dots, gap = t > 0.55 ? 0.55 : 1; wa.bar(q(t), q(t + gap / dots), 0.009, 0.008, 5, [1, 1, 1]) } }
  jet([0, 1.01, 2.33], [0, 0.95, 0.75], 0.42); jet([2.72, 0.68, 0], [0.8, 0.85, 0], 0.5); jet([0, 0.95, -2.62], [0, 0.95, -0.75], 0.45); jet([-2.52, 0.68, 0], [-0.8, 0.85, 0], 0.5)
  for (const [x, z] of [[0, 1.35], [1.5, 0.5], [-1.4, -0.6], [0.6, -1.5]]) for (let k = 0; k < 3; k++) { const r = 0.07 + k * 0.06, p = (a, q) => local(x + cos(a) * q, 0.436, z + sin(a) * q); for (let i = 0; i < 14; i++) wa.quad(p(i * 0.449, r), p((i + 1) * 0.449, r), p((i + 1) * 0.449, r + 0.012), p(i * 0.449, r + 0.012), [1, 1, 1]) }
}
// tools/city/sculpt.mjs writes positions as sixteen-bit millimetre steps with a baked shade.
export function figures(m, buffer, px, py, pz, yaw, col = [0.92, 0.91, 0.88]) {
  const v = new DataView(buffer), n = v.getUint32(0, true), k = v.getUint32(4, true), c = cos(yaw), s = sin(yaw), base = m.position.length / 3
  for (let i = 0; i < n; i++) {
    const o = 8 + i * 12, [x, y, z] = [0, 2, 4].map((q) => v.getInt16(o + q, true) / 7000), [a, b, d] = [6, 7, 8].map((q) => v.getInt8(o + q) / 127), g = v.getUint8(o + 9) / 255
    m.vertex([px + x * c + z * s, py + y, pz - x * s + z * c], [a * c + d * s, b, -a * s + d * c], (x + z) * 0.8, y * 0.8 + z * 0.3, col.map((q) => q * g))
  }
  for (let i = 0; i < k; i++) m.link(base + v.getUint32(8 + n * 12 + i * 4, true))
}
function smooth(points) {
  const out = [], P = (i) => points[max(0, min(points.length - 1, i))]
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 6; k++) { const t = k / 6; out.push([0, 1].map((q) => { const [a, b, c, d] = [P(i - 1)[q], P(i)[q], P(i + 1)[q], P(i + 2)[q]]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t) })) }
  return [...out, points[points.length - 1]]
}
function lawns(out) {
  out.at(72, 115)
  for (const t of triangulate(PARK)) out.get("grass").tri(...t.map((q) => [q[0], 0.04, q[1]]), [0, 1, 0], t.map((q) => [q[0], -q[1]]), [1, 1, 1])
  let y = 0.05
  for (const [w, points] of PATHS) {
    const p = smooth(points), g = out.get("gravel"), k = out.get("stone"); y += 0.0015
    const edge = (i, o) => { const a = p[max(0, i - 1)], b = p[min(p.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[i][0] + ((b[1] - a[1]) / l) * o, p[i][1] - ((b[0] - a[0]) / l) * o] }
    for (let i = 0; i < p.length - 1; i++) {
      const V = (q, h = y) => [q[0], h, q[1]], up = [0, 1, 0], strip = (m, o0, o1, h, col) => { const c = [edge(i, o1), edge(i, o0), edge(i + 1, o0), edge(i + 1, o1)]; m.quad(...c.map((q) => V(q, h)), col, c.map((q) => [q[0], -q[1]]), up) }
      strip(g, -w / 2, w / 2, y, [1, 1, 1])
      if (w < 3 && w > 2) for (const s of [-1, 1]) strip(k, s < 0 ? -w / 2 - 0.07 : w / 2, s < 0 ? -w / 2 : w / 2 + 0.07, y - 0.004, [0.5, 0.48, 0.44])
    }
  }
  // Round paved court with its courses running in circles.
  const m = out.get("setts"), N = 72
  for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) { const r0 = 3 + j * 1.14, r1 = r0 + 1.14, a = (i / N) * 2 * PI, b = ((i + 1) / N) * 2 * PI, p = (t, r) => [BASIN.x + cos(t) * r, 0.064, BASIN.z - sin(t) * r], u = 24 / N; m.quad(p(a, r0), p(a, r1), p(b, r1), p(b, r0), [0.72, 0.84, 1.05], [[i * u * 2, r0], [i * u * 2, r1], [(i + 1) * u * 2, r1], [(i + 1) * u * 2, r0]], [0, 1, 0]) }
  // Concrete base of the fence.
  for (const line of FENCE) for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]), o = [(-(b[1] - a[1]) / l) * 0.16, ((b[0] - a[0]) / l) * 0.16], c = [0.62, 0.6, 0.56], q = (p, s, y) => [p[0] + o[0] * s, y, p[1] + o[1] * s], k = out.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).get("stone"); k.quad(q(a, 1, 0.24), q(b, 1, 0.24), q(b, -1, 0.24), q(a, -1, 0.24), c); for (const s of [1, -1]) s > 0 ? k.quad(q(a, s, 0), q(b, s, 0), q(b, s, 0.24), q(a, s, 0.24), c) : k.quad(q(b, s, 0), q(a, s, 0), q(a, s, 0.24), q(b, s, 0.24), c) }
}
function terrace(out, T_) {
  const FLAT = T_.flat, STEPS = T_.steps, LENGTH = T_.length, level = (s) => T_.level(s), point = (s, d) => T_.point(s, d)
  const y = (s, d) => 0.03 + (d < T_.bank(s) - 1e-6 ? T_.height(s, d) : 0)
  const marks = [...Array(Math.ceil(LENGTH)).keys(), LENGTH, ...T_.cuts.flatMap((q) => [q.s - q.w, q.s + q.w])].sort((a, b) => a - b), hollow = (s) => T_.cuts.some((q) => Math.abs(s - q.s) < q.w)
  for (let i = 0; i < marks.length - 1; i++) {
    const s = marks[i] + 1e-4, e = marks[i + 1] - 1e-4; if (e - s < 0.01 || hollow((s + e) / 2)) continue
    const BANK = T_.bank(s + 0.5), across = [-14, -7, -1, 0, FLAT / 3, (FLAT * 2) / 3, FLAT, (FLAT + BANK) / 2, BANK], gate = T_.gates.some((q) => e > q.s - q.w && s < q.s + q.w), steps = STEPS.some((q) => s + 1 > q.s - q.w && s < q.s + q.w)
    if (level(s) < 0.02 && level(e) < 0.02) continue
    for (let i = 0; i < across.length - 1; i++) {
      const [d0, d1] = [across[i], across[i + 1]], P = (a, b) => { const q = point(a, b); return [q[0], y(a, b), q[1]] }, c = [P(s, d0), P(e, d0), P(e, d1), P(s, d1)], slope = d0 >= FLAT, bank = slope && !gate
      if (slope && steps) continue
      const m = out.at(c[0][0], c[0][2]).get(bank ? "grass" : "slabs"), col = bank ? [0.8, 0.8, 0.8] : [1, 1, 1]
      m.quad(c[0], c[1], c[2], c[3], col, c.map((q) => [q[0], -q[2]]), slope ? undefined : [0, 1, 0])
    }
    for (const [d, w, h] of [[FLAT - 0.1, 0.24, 0.12], [BANK - 0.05, 0.2, 0.16]]) if (!steps && !(gate && d < BANK - 0.1)) { const A = point(s, d), B = point(e, d), C = point(e, d + w), D = point(s, d + w), y0 = y(s, d) - 0.05, y1 = y(e, d) - 0.05, m = out.get("stone"), col = [0.62, 0.6, 0.56], v = (p, q) => [p[0], q, p[1]]; m.quad(v(A, y0 + h), v(B, y1 + h), v(C, y1 + h), v(D, y0 + h), col); m.quad(v(C, y1 - 0.15), v(D, y0 - 0.15), v(D, y0 + h), v(C, y1 + h), col); m.quad(v(A, y0), v(B, y1), v(B, y1 + h), v(A, y0 + h), col) }
  }
  // Walls and rails beside a way that stays at the level of the street.
  for (const q of T_.cuts) for (const k of [-1, 1]) {
    const s = q.s + k * q.w, st = out.at(...point(s, 4)).get("stone"), iron = out.get("metal"), h = level(s) + 0.2, B = T_.bank(s), v = (a, d, y) => { const p = point(a, d); return [p[0], y, p[1]] }, col = [0.68, 0.66, 0.61], top = (d) => d <= FLAT ? h : max(0.2, h * (B - d) / (B - FLAT)), a = s, b = s + k * 0.3
    for (const [d0, d1] of [[0, FLAT / 2], [FLAT / 2, FLAT], [FLAT, B]]) { const side = (u, g) => { const Q = [v(u, d0, 0), v(u, d1, 0), v(u, d1, top(d1)), v(u, d0, top(d0))]; g > 0 ? st.quad(...Q, col, [[d0, 0], [d1, 0], [d1, top(d1)], [d0, top(d0)]]) : st.quad(Q[1], Q[0], Q[3], Q[2], col, [[d1, 0], [d0, 0], [d0, top(d0)], [d1, top(d1)]]) }; side(a, -k); side(b, k); const t = [v(a, d0, top(d0)), v(a, d1, top(d1)), v(b, d1, top(d1)), v(b, d0, top(d0))]; k > 0 ? st.quad(t[0], t[1], t[2], t[3], col, null, [0, 1, 0]) : st.quad(t[3], t[2], t[1], t[0], col, null, [0, 1, 0]) }
    const c = s + k * 0.15, dark = [0.05, 0.05, 0.05]; for (const y of [0.45, 0.9]) { iron.bar(v(c, 0.1, h + y), v(c, FLAT, h + y), 0.02, 0.02, 6, dark); iron.bar(v(c, FLAT, h + y), v(c, B, top(B) + y), 0.02, 0.02, 6, dark) } for (let d = 0.1; d < B; d += 1.15) iron.bar(v(c, d, top(d)), v(c, d, top(d) + 0.9), 0.018, 0.018, 6, dark)
  }
  for (const { s, w } of STEPS) {
    const BANK = T_.bank(s)
    const H = level(s), n = Math.max(2, Math.round(H / 0.15)), run = (BANK - FLAT) / n, m = out.at(...point(s, 10)).get("stone"), col = [0.72, 0.7, 0.66], v = (a, d, h) => { const p = point(a, d); return [p[0], h, p[1]] }
    const a = s - w + 0.15, b = s + w - 0.15
    for (let k = 0; k < n; k++) { const h = H * (1 - (k + 0.5) / n) + 0.03, d0 = FLAT + k * run, d1 = d0 + run + 0.03; m.quad(v(a, d0, h), v(b, d0, h), v(b, d1, h), v(a, d1, h), col); m.quad(v(b, d1, h - H / n), v(a, d1, h - H / n), v(a, d1, h), v(b, d1, h), col.map((q) => q * 0.8)) }
    // Side walls with handrails.
    const iron = out.get("metal")
    for (const [q, r] of [[a - 0.3, a], [b, b + 0.3]]) {
      const top = H + 0.18, low = 0.22, T = [v(q, FLAT, top), v(q, BANK + 0.1, low), v(r, BANK + 0.1, low), v(r, FLAT, top)], B = [v(q, FLAT, 0), v(q, BANK + 0.1, 0), v(r, BANK + 0.1, 0), v(r, FLAT, 0)]
      m.quad(T[3], T[2], T[1], T[0], col); m.quad(B[2], B[1], T[1], T[2], col); m.quad(B[1], B[0], T[0], T[1], col); m.quad(B[3], B[2], T[2], T[3], col)
      const c = (q + r) / 2, dark = [0.05, 0.05, 0.05]; iron.bar(v(c, FLAT, top + 0.85), v(c, BANK, low + 0.85), 0.022, 0.022, 6, dark); for (const t of [0, 0.5, 1]) { const d = FLAT + (BANK - FLAT) * t, g = top + (low - top) * t; iron.bar(v(c, d, g), v(c, d, g + 0.86), 0.018, 0.018, 6, dark) }
    }
  }
}
export function park(out, world, sculpture) { fountain(out, world, sculpture); lawns(out); for (const t of TERRACES) terrace(out, t) }
// One fence bay, 1.9 m: hoops with rings between two rails.
export function fenceBay(m) {
  const c = [0.045, 0.05, 0.055], b = (x0, y0, x1, y1, r = 0.011) => m.bar([x0, y0, 0], [x1, y1, 0], r, r, 4, c)
  for (const y of [0.34, 0.5, 0.86]) b(-0.95, y, 0.95, y, 0.013)
  m.bar([-0.95, 0.2, 0], [-0.95, 1.02, 0], 0.024, 0.024, 6, c); m.lathe(-0.95, 1.02, 0, [[0.024, 0], [0.036, 0.03], [0, 0.07]], 6, c)
  for (let k = 0; k < 5; k++) {
    const x = -0.76 + k * 0.38, arc = (cx, cy, r, a0, a1, n) => { for (let i = 0; i < n; i++) { const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n; b(cx + cos(p) * r, cy + sin(p) * r, cx + cos(q) * r, cy + sin(q) * r, 0.009) } }
    b(x - 0.12, 0.26, x - 0.12, 0.86); b(x + 0.12, 0.26, x + 0.12, 0.86); arc(x, 0.86, 0.12, 0, PI, 6); arc(x, 0.68, 0.085, 0, 2 * PI, 9)
  }
}
