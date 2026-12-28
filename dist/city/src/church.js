// Inside the Co-Cathedral of St Nicholas: a hall church of three aisles with a star vault, drawn after its ground plan.
// Local axes: u runs east along the nave, v south across it, both in metres; y is the height above the street.
import { Room, LitCollector, lighting } from "./rooms.js"
import { Frame, pierced, outline, shade } from "./facade.js"

const W = (u, v) => [1.9 + 0.998 * u + 0.1 * v, 16 - 0.06 * u + 0.997 * v], FLOOR = 0.3, SPRING = 8.3, RISE = 7.2, TOP = SPRING + RISE + 0.1
const RING = [[1.24, 1.15], [35.66, 1.15], [35.66, 7.59], [41.85, 7.59], [44.2, 11.04], [44.2, 15.64], [42.3, 17.8], [41.85, 22.2], [38.9, 25.76], [1.24, 26], [1.24, 17.8], [3.8, 17.8], [3.8, 8.2], [1.24, 8.2]]
const US = [1.24, 3.8, 10.35, 17, 23.96, 29.9, 35.7, 41.85, 45.4], VS = [1.15, 8.85, 17.1, 26]
const PILLARS = [[10.35, 8.85], [17, 8.85], [10.35, 17.1], [17, 17.1], [23.96, 8.85, 1], [23.96, 17.1, 1], [29.9, 8.85], [29.9, 17.1], [35.7, 17.1]]
export const WHITE = [0.83, 0.85, 0.83], RIB = [0.52, 0.47, 0.41], STONE = [0.8, 0.73, 0.63], OAK = [0.27, 0.17, 0.1], EBONY = [0.1, 0.075, 0.06], GOLD = [0.78, 0.5, 0.17], LINEN = [0.93, 0.92, 0.9], SKIN = [0.8, 0.62, 0.5]

const local = (list) => list.map(([u, v]) => W(u, v)), rect = (u0, v0, u1, v1) => local([[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
const octagon = (u, v, r) => local(Array.from({ length: 8 }, (_, i) => [u + Math.cos((i + 0.5) * 0.7854) * r, v + Math.sin((i + 0.5) * 0.7854) * r]))
// Rows of pews: [u of the seat, v0, v1].
const PEWS = []
for (let i = 0; i < 15; i++) { const u = 8.4 + i * 0.98; PEWS.push([u, 9.95, 12.05], [u, 13.95, 16.0]); if (u > 11.6) PEWS.push([u, 2.7, 6.9]); if (u > 18.4) PEWS.push([u, 18.9, 23.6]) }

export function plan(shell) {
  // Through the porch to the main portal in the south.
  const f = new Frame([15.3, 48], [22.6, 47.4]), c = f.w / 2, q = (u, d) => { const p = f.p(u, 0, d); return [p[0], p[2]] }
  const porch = [[16.25, 41.2], [16.6, 47.0], [21.5, 46.6], [21.1, 40.9]], [ax, az] = W(14.4, 25.8), [bx, bz] = W(14.4, 27.4)
  const pass = [[ax - 1.5, az], [bx - 1.5, bz], [bx + 1.5, bz], [ax + 1.5, az]]
  const furniture = [
    ...PEWS.map(([u, a, b]) => rect(u - 0.42, a, u + 0.42, b)),
    rect(40.2, 9.6, 44.3, 15.6), rect(29.6, 9.2, 29.8, 11.7), rect(29.6, 14.3, 29.8, 16.7), rect(37.6, 11.9, 39, 14.2), // high altar, rail, table
    rect(30.9, 9.0, 35.4, 9.9), rect(30.9, 16.1, 35.2, 17.0), rect(39.4, 21.6, 42, 25.8), rect(32.9, 1.1, 35.7, 5), // stalls, side altars
    rect(1.2, 1.1, 2.9, 5), rect(1.2, 21.4, 2.8, 25.4), rect(18.6, 1.1, 22.8, 2.2), rect(25.6, 24.6, 29, 26), rect(4, 12.1, 4.7, 13.9),
    rect(24.9, 7.6, 26, 10), rect(8.7, 24.9, 11, 26),
  ]
  const room = new Room({
    id: "church", shell, echo: 1,
    floors: [{ y: FLOOR, plus: [local(RING), pass, porch, [q(c - 0.95, -1.4), q(c + 0.95, -1.4), q(c + 0.95, 0.75), q(c - 0.95, 0.75)]], minus: furniture, walls: PILLARS.map(([u, v, big]) => octagon(u, v, big ? 1.12 : 0.92)), ceiling: 14.5 }],
  })
  room.veil = { a: [ax - 2.6, az - 0.1], b: [ax + 2.6, az - 0.1], y0: 0.2, y1: 5.4, tone: [0.035, 0.03, 0.026] }
  room.eye = 1.55; room.glow = [0.5, 0.49, 0.48, 1]; room.tone = "church"
  room.nodes = [[7, 13], [12, 13], [18, 13], [22.6, 13], [26.8, 13], [28.6, 13], [7, 7.6], [12, 7.7], [22.6, 7.7], [26.8, 5], [31, 5], [7, 18.4], [9.4, 21], [13, 20], [14.4, 23.5], [16.4, 20.5], [22.9, 21], [26, 20], [30, 21], [34, 21.5], [37, 20], [36.5, 23]].map(([u, v]) => W(u, v))
  room.benches = PEWS.filter((_, i) => i % 3 !== 1).map(([u, a, b]) => { const [x, z] = W(u, (a + b) / 2); return { x, y: FLOOR, z, yaw: Math.PI / 2 + 0.06, room: "church" } })
  return room
}
// Pointed vault over one bay; -1..1 across it both ways.
const arch = (t) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(t)), 1.75))), dome = (x, z) => SPRING + RISE * Math.max(arch(x), arch(z)) * (1 - 0.02 * (x * x + z * z))

function vault(out, u0, u1, v0, v1) {
  const at = (x, z) => { const [a, b] = W(u0 + ((x + 1) / 2) * (u1 - u0), v0 + ((z + 1) / 2) * (v1 - v0)); return [a, dome(x, z), b] }, [cx, cz] = W((u0 + u1) / 2, (v0 + v1) / 2)
  out.at(cx, cz); const m = out.get("r-wall"), r = out.get("r-rib"), N = 14, ids = []
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = (i / N) * 2 - 1, z = (j / N) * 2 - 1, e = 0.05, q = (s) => Math.max(-0.999, Math.min(0.999, s)), p = at(q(x), q(z)), dx = (dome(q(x + e), q(z)) - dome(q(x - e), q(z))) / (e * (u1 - u0)), dz = (dome(q(x), q(z + e)) - dome(q(x), q(z - e))) / (e * (v1 - v0)), l = Math.hypot(dx, 1, dz)
    ids.push(m.vertex(p, [dx / l, -1 / l, dz / l], p[0], p[2], WHITE))
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = ids[i * (N + 1) + j], b = ids[(i + 1) * (N + 1) + j]; m.link(a, b, a + 1, b, b + 1, a + 1) }
  const run = (a, b, r0, n) => { for (let k = 0; k < n; k++) { const s = (t) => { const q = at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); q[1] -= r0 * 0.6; return q }; r.bar(s(k / n), s((k + 1) / n), r0, r0, 6, RIB) } }, z = 0.995
  for (const [a, b] of [[[-z, -z], [z, z]], [[-z, z], [z, -z]]]) run(a, b, 0.11, 16)
  run([-z, -z], [-z, z], 0.2, 14); run([-z, -z], [z, -z], 0.17, 14)
  for (const x of [-z, z]) for (const q of [-z, z]) { run([x, q], [0, q * 0.36], 0.075, 9); run([x, q], [x * 0.36, 0], 0.075, 9) }
  for (const [a, b] of [[[0, -0.36], [0, 0.36]], [[-0.36, 0], [0.36, 0]]]) run(a, b, 0.07, 3)
  const c = at(0, 0); out.get("r-gold").lathe(c[0], c[1] - 0.24, c[2], [[0, 0], [0.24, 0.03], [0.28, 0.12]], 12, GOLD)
}
// Carved surface: rings of an ellipse whose radius may ripple, with smooth normals.
// rows: [height, half width, half depth, ripple, forward], at() maps local [across, up, forward] into the world.
function carve(m, at, turn, rows, sides, col, folds = 9, seed = 0) {
  const pt = (r, a) => { const [h, w, d, f, o = 0] = r, k = 1 + f * (Math.sin(a * folds + seed + h * 2.2) + 0.45 * Math.sin(a * (folds * 2 + 1) - h * 5 + seed)); return [Math.sin(a) * w * k, h, Math.cos(a) * d * k + o] }, ids = []
  rows.forEach((r, i) => { for (let j = 0; j <= sides; j++) {
    const a = (j / sides) * 6.28319, q = pt(r, a), e = pt(r, a + 0.06), b = pt(rows[Math.max(0, i - 1)], a), t = pt(rows[Math.min(rows.length - 1, i + 1)], a)
    const x = [e[0] - q[0], e[1] - q[1], e[2] - q[2]], y = [t[0] - b[0], t[1] - b[1], t[2] - b[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1, v = n.map((c) => c / l), c = Array.isArray(col[0]) ? col[Math.min(col.length - 1, i)] : typeof col === "function" ? col(i, a) : col
    const cave = 0.8 + 0.2 * Math.min(1, Math.max(-1, 1 + (Math.hypot(q[0], q[2] - (r[4] || 0)) / Math.max(r[1], r[2]) - 1) * 6)); ids.push(m.vertex(at(...q), turn(...v), 0, 0, c.map((k) => k * cave)))
  } })
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < sides; j++) { const a = ids[i * (sides + 1) + j], b = ids[(i + 1) * (sides + 1) + j]; m.link(a, a + 1, b + 1, a, b + 1, b) }
}
// A robed figure of carved and painted wood; s is its height.
export function saint(out, x, y, z, s, yaw, robe, cloak, opt = {}) {
  const m = out.get(opt.gold ? "r-gold" : "r-flat"), g = out.get("r-gold"), k = s / 1.75, c = Math.cos(yaw), q = Math.sin(yaw), seed = x * 3 + z * 5
  const P = (a, h, d) => [x + (c * a + q * d) * k, y + h * k, z + (-q * a + c * d) * k], T = (a, h, d) => [c * a + q * d, h, -q * a + c * d], skin = opt.gold ? GOLD : SKIN, hair = opt.gold ? shade(GOLD, 0.8) : opt.crown ? [0.3, 0.18, 0.09] : [0.42, 0.38, 0.33]
  carve(m, P, T, [[0, 0.27, 0.22, 0.09], [0.12, 0.25, 0.2, 0.1], [0.45, 0.22, 0.18, 0.09, 0.02], [0.8, 0.19, 0.155, 0.06, 0.03], [1.02, 0.165, 0.13, 0.03, 0.01], [1.2, 0.185, 0.13, 0.025], [1.36, 0.2, 0.115, 0.01], [1.44, 0.13, 0.085, 0], [1.48, 0.062, 0.062, 0]], 34, robe, 9, seed)
  // The mantle hangs from the shoulders, open in front.
  const wrap = [[0.2, 0.31, 0.24, 0.07, -0.05], [0.6, 0.29, 0.22, 0.07, -0.045], [1.0, 0.265, 0.19, 0.05, -0.035], [1.28, 0.25, 0.16, 0.02, -0.02], [1.42, 0.18, 0.11, 0, -0.01], [1.47, 0.085, 0.08, 0, -0.01]]
  { const n = 26, open = 0.62, ids = [[], []]; wrap.forEach((r) => { for (let j = 0; j <= n; j++) { const a = open + (j / n) * (6.28319 - 2 * open), w = 1 + r[3] * Math.sin(a * 8 + seed + r[0] * 3), v = [Math.sin(a) * r[1] * w, r[0], Math.cos(a) * r[2] * w + r[4]], nn = T(Math.sin(a) * (1 - r[3] * 4 * Math.cos(a * 8 + seed + r[0] * 3)), 0.12, Math.cos(a)); ids[0].push(m.vertex(P(...v), nn, 0, 0, shade(cloak, 0.86 + 0.14 * Math.sin(a * 8 + seed + r[0] * 3)))); ids[1].push(m.vertex(P(...v), nn.map((e) => -e), 0, 0, shade(cloak, 0.55))) } }); for (let i = 0; i < wrap.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; m.link(ids[0][a], ids[0][a + 1], ids[0][b + 1], ids[0][a], ids[0][b + 1], ids[0][b]); m.link(ids[1][a], ids[1][b + 1], ids[1][a + 1], ids[1][a], ids[1][b], ids[1][b + 1]) } }
  for (const d of [-1, 1]) {
    const far = opt.open, el = [0.27 * d, 1.08, 0.08], ha = [(far ? 0.36 : 0.075) * d, far ? 1.24 : 1.13, far ? 0.24 : 0.24]
    m.bar(P(0.185 * d, 1.36, 0), P(...el), 0.07 * k, 0.085 * k, 10, cloak); m.bar(P(...el), P(...ha), 0.09 * k, 0.062 * k, 10, cloak); m.lathe(...P(el[0], el[1] - 0.07, el[2]), [[0, 0], [0.07, 0.03], [0.088, 0.08], [0.06, 0.14], [0, 0.16]].map(([r, h]) => [r * k, h * k]), 9, cloak)
    m.bar(P(...ha), P(ha[0] - 0.03 * d, ha[1] + 0.075, ha[2] + 0.055), 0.036 * k, 0.018 * k, 7, skin)
  }
  // Head: skull, face with nose and brow, hair, beard.
  carve(m, P, T, [[1.44, 0.05, 0.05, 0], [1.5, 0.05, 0.052, 0, 0.004]], 12, skin, 3)
  carve(m, P, T, [[1.5, 0.012, 0.012, 0, 0.045], [1.515, 0.045, 0.05, 0, 0.03], [1.55, 0.062, 0.074, 0, 0.018], [1.6, 0.072, 0.086, 0, 0.012], [1.65, 0.074, 0.09, 0, 0.008], [1.69, 0.064, 0.08, 0, 0.002], [1.72, 0.04, 0.05, 0], [1.735, 0.006, 0.008, 0]], 18, skin, 3)
  m.bar(P(0, 1.63, 0.092), P(0, 1.592, 0.114), 0.007 * k, 0.012 * k, 6, skin); for (const d of [-1, 1]) { m.lathe(...P(0.027 * d, 1.614, 0.0865), [[0, 0], [0.011, 0.007], [0, 0.014]].map(([r, h]) => [r * k, h * k]), 6, shade(skin, 0.25)); m.bar(P(0.012 * d, 1.636, 0.096), P(0.046 * d, 1.634, 0.083), 0.006 * k, 0.004 * k, 5, hair) }
  m.bar(P(-0.02, 1.565, 0.0925), P(0.02, 1.565, 0.0925), 0.005 * k, 0.005 * k, 5, shade(skin, 0.6))
  carve(m, P, T, [[opt.crown ? 1.36 : 1.5, 0.075, 0.035, 0.08, -0.065], [1.56, 0.083, 0.06, 0.05, -0.035], [1.64, 0.084, 0.075, 0.04, -0.02], [1.7, 0.074, 0.08, 0.04, -0.008], [1.745, 0.04, 0.045, 0.03, -0.004], [1.752, 0.004, 0.004, 0]], 20, hair, 11, seed)
  if (!opt.crown && !opt.wings) carve(m, P, T, [[1.42, 0.012, 0.012, 0, 0.09], [1.46, 0.035, 0.026, 0.1, 0.075], [1.52, 0.052, 0.034, 0.08, 0.055], [1.56, 0.06, 0.03, 0.04, 0.05]], 14, hair, 7, seed)
  const ring = (n, r, h, d, t) => { for (let i = 0; i < n; i++) { const e = (j) => P(Math.sin((j / n) * 6.28319) * r, h + Math.cos((j / n) * 6.28319) * r, d); g.bar(e(i), e(i + 1), t * k, t * k, 5, GOLD) } }
  if (!opt.wings || opt.staff) { ring(20, 0.17, 1.63, -0.07, 0.008); ring(20, 0.145, 1.63, -0.07, 0.005) }
  if (opt.mitre) { carve(g, P, T, [[1.67, 0.082, 0.09, 0], [1.73, 0.092, 0.09, 0], [1.84, 0.07, 0.05, 0], [1.95, 0.006, 0.01, 0]], 14, GOLD, 3) }
  if (opt.crown) { carve(g, P, T, [[1.68, 0.082, 0.088, 0], [1.72, 0.09, 0.095, 0]], 16, GOLD, 3); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.bar(P(Math.sin(a) * 0.09, 1.72, Math.cos(a) * 0.095), P(Math.sin(a) * 0.105, 1.8, Math.cos(a) * 0.11), 0.014 * k, 0.004 * k, 5, GOLD) } }
  if (opt.staff) { g.bar(P(0.36, 0, 0.26), P(0.36, 1.78, 0.26), 0.013 * k, 0.013 * k, 7, GOLD); for (let i = 0; i < 12; i++) { const e = (j) => { const a = (j / 12) * 6.8 - 1.57, r = 0.1 * (1 - (j / 12) * 0.62); return P(0.36 - 0.1 + Math.cos(a + 1.57) * r + 0.0, 1.86 + Math.sin(a + 1.57) * r, 0.26) }; g.bar(e(i), e(i + 1), 0.013 * k, 0.012 * k, 6, GOLD) } }
  if (opt.child) { const b = (a, h, d) => P(-0.15 + a, 1.04 + h, 0.22 + d); carve(m, b, T, [[0, 0.075, 0.07, 0.05], [0.1, 0.065, 0.055, 0.05], [0.2, 0.05, 0.04, 0.02], [0.235, 0.022, 0.022, 0], [0.25, 0.03, 0.034, 0], [0.29, 0.044, 0.048, 0], [0.33, 0.036, 0.04, 0], [0.35, 0.004, 0.004, 0]], 14, (i) => (i < 3 ? shade(GOLD, 0.9) : i > 5 ? hair : skin), 7) }
  if (opt.wings) for (const d of [-1, 1]) for (let i = 0; i < 9; i++) { const a = 0.25 + i * 0.17, l = 0.62 - i * 0.035; g.bar(P(0.07 * d, 1.32 - i * 0.015, -0.11), P((0.07 + Math.sin(a) * l) * d, 1.32 + Math.cos(a) * l * 0.9 - i * 0.05, -0.17), 0.028 * k, 0.012 * k, 5, i % 2 ? GOLD : shade(GOLD, 0.8)) }
}
// Column with a twist, vine leaves and a capital.
function twisted(out, p, h, r, col = OAK) {
  const m = out.get("r-flat"), g = out.get("r-gold"), n = 22, at = (i, k) => { const a = (i / n) * 15 + k * 3.14159, y = 0.35 * r * 4 + (i / n) * (h - r * 4); return [p[0] + Math.cos(a) * r * 0.42, p[1] + y, p[2] + Math.sin(a) * r * 0.42] }
  for (let i = 0; i < n; i++) { m.bar(at(i, 0), at(i + 1, 0), r * 0.72, r * 0.72, 7, col); g.bar(at(i, 1), at(i + 1, 1), r * 0.42, r * 0.42, 5, GOLD) }
  g.lathe(p[0], p[1], p[2], [[r * 1.7, 0], [r * 1.7, r * 0.5], [r, r * 1.4]], 10, GOLD); g.lathe(p[0], p[1] + h - r * 2.6, p[2], [[r * 0.9, 0], [r * 1.2, r * 0.9], [r * 1.9, r * 2.2], [r * 1.9, r * 2.6]], 10, GOLD)
}
function candle(out, p, h = 0.5) { out.get("r-gold").lathe(...p, [[0.09, 0], [0.03, 0.05], [0.025, 0.28], [0.06, 0.32]], 8, GOLD); out.get("r-flat").lathe(p[0], p[1] + 0.32, p[2], [[0.022, 0], [0.022, h - 0.32]], 6, LINEN); out.get("glow-flame").lathe(p[0], p[1] + h, p[2], [[0.004, 0], [0.013, 0.02], [0, 0.07]], 5, [1, 0.78, 0.4]) }
function flowers(out, p, s = 1) { const m = out.get("r-flat"); m.lathe(...p, [[0.07 * s, 0], [0.11 * s, 0.2 * s], [0.08 * s, 0.24 * s]], 8, GOLD); for (let i = 0; i < 15; i++) { const a = i * 2.4, r = Math.sqrt(i / 15) * 0.26 * s, q = [p[0] + Math.cos(a) * r, p[1] + (0.34 + 0.2 * (1 - i / 15)) * s, p[2] + Math.sin(a) * r]; m.lathe(q[0], q[1], q[2], [[0, 0], [0.062 * s, 0.04 * s], [0, 0.09 * s]], 6, i % 4 ? LINEN : [0.25, 0.4, 0.16]) } }
// Baroque altar on a wall: table, columns, picture or niches, entablature and an upper storey. f looks at the congregation.
function altar(out, f, W0, H, o = {}) {
  const m = out.get("r-flat"), g = out.get("r-gold"), c = f.w / 2, y0 = FLOOR + (o.step ?? 0.2), body = o.wood || OAK, w = W0 / 2, a = y0 + 1.05, base = a + H * 0.1, top = base + H * 0.5, col = W0 * 0.028 + 0.035
  if (o.step !== 0) f.block(out.get("r-stone"), c - w - 0.4, c + w + 0.4, FLOOR, y0, 0, 1.75, STONE)
  f.block(m, c - W0 * 0.34, c + W0 * 0.34, y0, a, 0.2, 1.05, body); f.block(m, c - W0 * 0.37, c + W0 * 0.37, a - 0.08, a, 0.2, 1.15, LINEN); f.rect(m, c - W0 * 0.36, c + W0 * 0.36, a - 0.36, a - 0.07, 1.16, LINEN)
  for (const e of [-0.26, -0.13, 0, 0.13, 0.26]) f.block(g, c + e * W0 - W0 * 0.05, c + e * W0 + W0 * 0.05, y0 + 0.14, a - 0.42, 1.05, 1.08, GOLD)
  f.block(m, c - w, c + w, FLOOR, base, 0, 0.62, body); f.block(g, c - w - 0.04, c + w + 0.04, base - 0.07, base, 0, 0.68, GOLD); f.block(m, c - w * 0.86, c + w * 0.86, base, top, 0, 0.22, shade(body, 0.8))
  for (const e of o.inner ? [-0.43, -0.325, 0.325, 0.43] : [-0.42, 0.42]) twisted(out, f.p(c + e * W0, base, 0.46), top - base, col, body)
  // Entablature and a broken pediment.
  f.block(m, c - w, c + w, top, top + H * 0.045, 0, 0.6, body); f.block(g, c - w - 0.07, c + w + 0.07, top + H * 0.045, top + H * 0.06, 0, 0.7, GOLD); f.block(m, c - w - 0.12, c + w + 0.12, top + H * 0.06, top + H * 0.075, 0, 0.78, body)
  const t2 = top + H * 0.075, hi = t2 + H * 0.2, ww = W0 * 0.24
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const q = (k) => f.p(c + s * (w * 1.02 - Math.sin((k / 6) * 1.5) * W0 * 0.2), t2 + (1 - Math.cos((k / 6) * 1.5)) * H * 0.12 + 0.05, 0.42); g.bar(q(i), q(i + 1), 0.07 + W0 * 0.01, 0.07 + W0 * 0.006, 7, i % 2 ? GOLD : shade(GOLD, 0.8)) }
  f.block(m, c - ww, c + ww, t2, hi, 0, 0.34, body); for (const s of [-1, 1]) twisted(out, f.p(c + s * ww, t2, 0.4), hi - t2, col * 0.75, body)
  f.block(g, c - ww - 0.12, c + ww + 0.12, hi, hi + H * 0.022, 0, 0.5, GOLD)
  const pic = out.get("r-picture"), cell = (k) => { const x = (k % 4) / 4, y = 1 - Math.floor(k / 4) / 2; return [[x, y - 0.5], [x + 0.25, y - 0.5], [x + 0.25, y], [x, y]] }
  f.rect(pic, c - ww * 0.72, c + ww * 0.72, t2 + 0.12, hi - 0.1, 0.36, [1, 1, 1], cell(o.upper ?? 6))
  // Glory with rays.
  const s0 = f.p(c, hi + H * 0.09, 0.2)
  for (let i = 0; i < 24; i++) { const an = (i / 24) * 6.2832, l = H * (i % 2 ? 0.062 : 0.085), p = f.p(c + Math.cos(an) * l, hi + H * 0.09 + Math.sin(an) * l, 0.2); g.bar(s0, p, 0.035, 0.006, 4, GOLD) }
  g.lathe(s0[0], s0[1] - 0.17, s0[2], [[0, 0], [0.13, 0.05], [0.18, 0.17], [0.13, 0.29], [0, 0.34]], 12, LINEN)
  const yaw = Math.atan2(f.n[0], f.n[1]), stand = (u, y, d, s, robe, cloak, opt) => saint(out, ...f.p(u, y, d), s, yaw, robe, cloak, opt)
  if (o.niches) {
    // Gothic shrine: three gilded niches under tracery.
    o.niches.forEach((q, i) => {
      const n = o.niches.length, nw = (W0 * 0.58) / n, u = c - W0 * 0.29 + nw * i, big = i === 1 ? 1.12 : 1, u1 = u + nw, vt = base + (top - base) * 0.96
      f.rect(g, u + 0.05, u1 - 0.05, base + 0.1, vt, 0.235, shade(GOLD, 0.62)); for (const e of [u + 0.04, u1 - 0.04]) f.block(g, e - 0.04, e + 0.04, base, vt, 0.2, 0.6, GOLD)
      const ar = outline(u + 0.08, u1 - 0.08, vt - 0.12, "gothic"); for (let k = 0; k < ar.length - 1; k++) for (const [d, r] of [[0.55, 0.045], [0.42, 0.03]]) g.bar(f.p(ar[k][0], ar[k][1] - d * 0.3 + 0.16, d), f.p(ar[k + 1][0], ar[k + 1][1] - d * 0.3 + 0.16, d), r, r, 5, GOLD)
      f.block(g, u + 0.1, u1 - 0.1, base, base + 0.22, 0.2, 0.62, shade(GOLD, 0.9)); stand((u + u1) / 2, base + 0.22, 0.42, (top - base) * 0.6 * big, q[0], q[1], q[2])
    })
  } else {
    f.block(g, c - W0 * 0.29, c + W0 * 0.29, base + 0.12, top - 0.1, 0.2, 0.27, GOLD); f.rect(pic, c - W0 * 0.26, c + W0 * 0.26, base + 0.24, top - 0.22, 0.285, [1, 1, 1], cell(o.picture ?? 0))
  }
  for (const s of [-1, 1]) { stand(c + s * (w + 0.22), base - 0.1, 0.5, H * 0.2, GOLD, shade(GOLD, 0.85), { gold: true, open: true, wings: o.angels }); g.lathe(...f.p(c + s * (w + 0.22), base - 0.42, 0.5), [[0.05, 0], [0.24, 0.24], [0.24, 0.32]], 10, GOLD) }
  f.block(g, c - 0.28, c + 0.28, a, a + 0.62, 0.5, 0.85, GOLD); f.fan(g, [[c - 0.3, a + 0.62], [c + 0.3, a + 0.62], [c, a + 0.9]], 0.86, GOLD)
  for (const e of [-0.31, -0.22, -0.14, 0.14, 0.22, 0.31]) candle(out, f.p(c + e * W0, a, 0.72), 0.62)
  for (const e of o.flowers || []) flowers(out, f.p(c + e * W0, a, 0.95), 0.8)
}
function organ(out, f, y, H, towers, col, metal = [0.72, 0.72, 0.7]) {
  const m = out.get("r-flat"), g = out.get("r-gold"), p = out.get("r-metal"), sum = towers.reduce((s, t) => s + t.w, 0); let u = (f.w - sum) / 2
  f.block(m, u - 0.1, u + sum + 0.1, y, y + 1.3, 0, 1, col); f.block(g, u - 0.18, u + sum + 0.18, y + 1.3, y + 1.4, 0, 1.12, GOLD); f.block(m, u, u + sum, y + 1.4, y + H * 0.6, 0, 0.45, shade(col, 0.55))
  for (const t of towers) {
    const h = H * t.h, n = t.n, r = (t.w - 0.16) / n / 2
    for (const e of [u + 0.04, u + t.w - 0.04]) f.block(m, e - 0.06, e + 0.06, y + 1.4, y + h, 0.4, 0.95, col)
    for (let i = 0; i < n; i++) { const x = (i + 0.5) / n, k = t.flat ? 1 - (t.flat > 0 ? x : 1 - x) * 0.35 : 1 - Math.abs(x - 0.5) * 0.35, d = t.flat ? 0.68 : 0.72 + Math.cos((x - 0.5) * 3) * 0.24, q = f.p(u + 0.08 + r * (2 * i + 1), y + 1.42, d), l = (h - 1.75) * k; p.lathe(...q, [[r * 0.25, 0], [r * 0.94, 0.42], [r * 0.94, l]], 9, metal); f.rect(m, u + 0.08 + r * (2 * i + 0.6), u + 0.08 + r * (2 * i + 1.4), y + 1.9, y + 2.02, d + r * 0.97, EBONY) }
    f.block(m, u - 0.05, u + t.w + 0.05, y + h - 0.12, y + h + 0.1, 0.1, 1.08, col); f.block(g, u - 0.1, u + t.w + 0.1, y + h + 0.1, y + h + 0.2, 0.05, 1.16, GOLD)
    for (let i = 0; i < 7; i++) { const e = u + ((i + 0.5) / 7) * t.w; g.bar(f.p(e, y + h - 0.12, 0.98), f.p(e + (i % 2 ? 0.1 : -0.1), y + h - 0.45 - 0.2 * Math.abs(i - 3) / 3, 0.94), 0.05, 0.02, 5, GOLD) }
    g.lathe(...f.p(u + t.w / 2, y + h + 0.2, 0.55), [[0.16, 0], [0.06, 0.14], [0.17, 0.3], [0.1, 0.46], [0, 0.6]], 9, GOLD); u += t.w
  }
}
function gallery(out, f, u0, u1, y, d, col) {
  const m = out.get("r-flat"), g = out.get("r-gold"), n = Math.round((u1 - u0) / 1.05)
  f.block(m, u0, u1, y - 0.32, y, 0, d, col); f.block(m, u0, u1, y, y + 1.05, d - 0.14, d, col); f.block(m, u0 - 0.04, u1 + 0.04, y + 1.05, y + 1.14, d - 0.2, d + 0.07, shade(col, 0.8)); f.block(g, u0, u1, y - 0.05, y + 0.02, d, d + 0.05, GOLD)
  for (let i = 0; i < n; i++) { const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n; f.block(g, a + 0.1, b - 0.1, y + 0.16, y + 0.92, d, d + 0.025, GOLD); f.block(m, a + 0.15, b - 0.15, y + 0.21, y + 0.87, d + 0.02, d + 0.03, shade(col, 1.5)) }
}
function chandelier(out, u, v, s, top) {
  const [x, z] = W(u, v), y = 6.2, g = out.get("r-gold"), c = out.get("glow-crystal"); g.bar([x, y + 1.3 * s, z], [x, top, z], 0.014, 0.014, 5, EBONY)
  g.lathe(x, y - 0.5 * s, z, [[0, 0], [0.12, 0.1], [0.05, 0.3], [0.16, 0.55], [0.05, 0.8], [0.09, 1.3], [0.02, 1.8]].map(([r, h]) => [r * s, h * s]), 10, GOLD)
  for (const [R, h, n] of [[1.05, 0, 14], [0.62, 0.62, 8]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832, e = (r, q) => [x + Math.cos(a) * r * s, y + q * s, z + Math.sin(a) * r * s]
    g.bar(e(0.05, h + 0.1), e(R * 0.6, h - 0.22), 0.016, 0.014, 5, GOLD); g.bar(e(R * 0.6, h - 0.22), e(R, h), 0.014, 0.014, 5, GOLD); out.get("r-flat").lathe(...e(R, h), [[0.018, 0], [0.018, 0.13]], 6, LINEN); out.get("glow-flame").lathe(...e(R, h + 0.13), [[0.008, 0], [0.02, 0.03], [0, 0.1]], 6, [1, 0.82, 0.5])
    for (const [r, q] of [[R, -0.1], [R * 0.8, -0.24], [R * 0.45, -0.1 + h * 0.2]]) c.lathe(...e(r, h + q), [[0, 0], [0.028, 0.05], [0, 0.11]], 4, [0.72, 0.74, 0.78])
  }
}
// Pictures of the altars, drawn small and dark as old canvas looks in a dim church.
export function pictures(k = 1) {
  const c = document.createElement("canvas"); c.width = 1024 * k; c.height = 1024 * k; const g = c.getContext("2d"); g.scale(k, k)
  const robes = [["#4a3524", "#5a4029"], ["#c9bfa6", "#a9a898"], ["#54483f", "#8a6a3a"], ["#6b302a", "#3a4a60"], ["#3d5046", "#74402f"], ["#5e2c26", "#94753c"], ["#8b6f3f", "#66302a"], ["#3f4f63", "#73392f"]]
  robes.forEach(([a, b], i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 512; g.save(); g.beginPath(); g.rect(x, y, 256, 512); g.clip(); g.translate(x, y)
    const s = g.createRadialGradient(128, 130, 10, 128, 240, 330); s.addColorStop(0, i % 2 ? "#e7c987" : "#a9814b"); s.addColorStop(0.45, "#5b4229"); s.addColorStop(1, "#1a130d"); g.fillStyle = s; g.fillRect(0, 0, 256, 512)
    const blob = (cx, cy, w, h, col) => { const q = g.createRadialGradient(cx - w * 0.2, cy - h * 0.25, 1, cx, cy, Math.max(w, h)); q.addColorStop(0, col); q.addColorStop(1, "rgba(20,12,8,0)"); g.fillStyle = q; g.beginPath(); g.ellipse(cx, cy, w, h, 0, 0, 7); g.fill() }
    for (let n = 0; n < 16; n++) blob(20 + ((n * 67) % 230), 60 + ((n * 113) % 420), 44, 22, n % 3 ? "rgba(150,120,90,.35)" : "rgba(210,190,160,.3)")
    const person = (px, py, h, ra, rb, face = 1) => {
      const w = h * 0.2, fold = g.createLinearGradient(px - w, 0, px + w, 0); fold.addColorStop(0, "#120c08"); fold.addColorStop(0.35, ra); fold.addColorStop(0.55, ra); fold.addColorStop(1, "#1d120c"); g.fillStyle = fold
      g.beginPath(); g.moveTo(px - w * 0.5, py - h * 0.8); g.bezierCurveTo(px - w * 1.3, py - h * 0.5, px - w * 0.9, py - h * 0.2, px - w * 1.2, py); g.lineTo(px + w * 1.1, py); g.bezierCurveTo(px + w * 0.8, py - h * 0.3, px + w * 1.3, py - h * 0.55, px + w * 0.5, py - h * 0.8); g.fill()
      const mantle = g.createLinearGradient(px, py - h, px + w, py); mantle.addColorStop(0, rb); mantle.addColorStop(1, "#1c100c"); g.fillStyle = mantle; g.beginPath(); g.moveTo(px + w * 0.45, py - h * 0.8); g.bezierCurveTo(px - w * 0.6, py - h * 0.55, px + w * 0.9, py - h * 0.3, px + w * 0.2, py - h * 0.04); g.lineTo(px + w * 1.2, py - h * 0.08); g.bezierCurveTo(px + w * 1.1, py - h * 0.4, px + w * 1.2, py - h * 0.6, px + w * 0.45, py - h * 0.8); g.fill()
      blob(px, py - h * 0.9, h * 0.12, h * 0.12, "rgba(255,225,150,.75)"); g.fillStyle = "#d9ab85"; g.beginPath(); g.ellipse(px, py - h * 0.875, h * 0.05, h * 0.066, 0.1 * face, 0, 7); g.fill(); g.fillStyle = "#3a2415"; g.beginPath(); g.ellipse(px - 1, py - h * 0.915, h * 0.056, h * 0.04, 0, Math.PI, 7); g.fill()
      g.strokeStyle = "#cf9f79"; g.lineWidth = h * 0.028; g.lineCap = "round"; g.beginPath(); g.moveTo(px - w * 0.7, py - h * 0.55); g.quadraticCurveTo(px - w * 0.2, py - h * 0.5, px + w * 0.05 * face, py - h * 0.6); g.stroke()
    }
    if (i === 1) { person(60, 480, 150, "#6b2a22", "#a77f35"); person(196, 485, 150, "#31506f", "#8c6a33", -1); person(128, 330, 250, a, b) } else if (i === 3) { for (const q of [40, 92, 160, 214]) person(q, 500, 140, q % 3 ? "#5a3420" : "#2c4a3c", "#8a5a2c"); person(128, 320, 220, a, b) } else { person(128, 470, 350, a, b); person(78 + (i % 2) * 100, 300, 90, "#d8c7a8", "#b98a5c") }
    g.globalAlpha = 0.3; g.fillStyle = "#3a2615"; g.fillRect(0, 0, 256, 512); g.globalAlpha = 0.25; for (let n = 0; n < 60; n++) { g.strokeStyle = n % 2 ? "#000" : "#caa66e"; g.lineWidth = 0.5; g.beginPath(); g.moveTo((n * 53) % 256, (n * 97) % 512); g.lineTo((n * 53) % 256 + 9, (n * 97) % 512 + 14); g.stroke() }
    g.restore()
  })
  return c
}
// The nave is a little wider than the outer walls leave room for in the choir. Whatever comes closer to the outside than
// 1.2 m is drawn in, the more the further out it stands, so that nothing shows in the windows from the street. The
// porch stays as it is.
const SHELL = [[1.9, 16], [2.9, 25.2], [4.7, 43], [43.6, 40.2], [46.9, 35.3], [48.1, 28.1], [47.9, 24], [44.9, 19.4], [41.2, 16.3], [37.6, 14.3]]
  .map((a, i, l) => { const b = l[(i + 1) % l.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0], a[1], (b[1] - a[1]) / w, -(b[0] - a[0]) / w] })
function within(out) {
  for (const { mesh: m } of out.entries()) for (let i = 0; i < m.count * 3; i += 3) {
    if (m.p[i] > 14 && m.p[i] < 23.5 && m.p[i + 2] > 39.5) continue
    for (let k = 0; k < 2; k++) {
      let d = 1e9, e = null; for (const q of SHELL) { const l = (m.p[i] - q[0]) * q[2] + (m.p[i + 2] - q[1]) * q[3]; if (l < d) { d = l; e = q } }
      if (d >= 1.2) break
      const to = 0.8 + 0.4 * Math.exp((d - 1.2) / 0.4); m.p[i] += e[2] * (to - d); m.p[i + 2] += e[3] * (to - d); if (k === 0 && d > 0.9) break
    }
  }
}
// windows: [{ x, z, w, v0, v1, sun }] as the outer walls have them.
export function build(windows) {
  const lamps = windows.map((q) => ({ p: [q.x, (q.v0 + q.v1) / 2, q.z], n: q.n, e: (q.sun ? [30, 27, 23] : [15, 17, 20]).map((v) => (v * (q.v1 - q.v0) * q.w) / 26), r: 9, far: 1600 }))
  for (const [u, v] of [[14, 13], [27, 13]]) { const [x, z] = W(u, v); lamps.push({ p: [x, 6.4, z], e: [5, 3.7, 2.2], r: 1.5, far: 260 }) }
  for (const [u, v, y, k] of [[37.6, 13, 4.5, 5], [38, 23, 5, 2.2], [33, 4, 5, 2.2], [4.5, 4, 5, 1.4], [4.5, 23, 5, 1.4]]) { const [x, z] = W(u, v); lamps.push({ p: [x, y, z], e: [2.3 * k, 1.75 * k, 1.1 * k], r: 2, far: 200 }) }
  const near = PILLARS.map(([u, v]) => W(u, v))
  const light = lighting({
    lamps, base: (p, n) => { const h = Math.min(1, Math.max(0, p[1] / 15)), s = 0.5 + 0.5 * n[2], a = 0.33 + 0.1 * s + 0.08 * h + 0.05 * n[0]; return [a, a, a * 1.03] },
    // Corners, the foot of the pillars and the pockets of the vault are darker.
    shade: (p, n) => { let k = 1; if (p[1] < 0.6 && n[1] > 0.5) for (const [x, z] of near) { const d = Math.hypot(p[0] - x, p[2] - z); if (d < 2) k *= 0.55 + 0.45 * (d / 2) } if (p[1] < 1.5 && n[1] < 0.5) k *= 0.72 + 0.28 * Math.max(0, (p[1] - 0.3) / 1.2); if (p[1] > SPRING && n[1] < 0) k *= 0.74 + 0.26 * ((p[1] - SPRING) / RISE); return k },
  })
  const out = new LitCollector(light, 1.3), ring = local(RING)
  // Floor of old slabs.
  for (let u = 1.24; u < 44.2; u += 1.95) for (let v = 1.15; v < 26; v += 1.95) { const q = [[u, v], [u, v + 1.95], [u + 1.95, v + 1.95], [u + 1.95, v]].map(([a, b]) => { const w = W(Math.min(44.3, a), Math.min(26.05, b)); return [w[0], FLOOR, w[1]] }); out.at(q[0][0], q[0][2]).get("r-floor").quad(...q, [0.62, 0.6, 0.56], null, [0, 1, 0]) }
  const P = [[16.2, 40.6], [16.6, 47.0], [21.5, 46.6], [21.1, 40.4]]; out.at(18, 44).get("r-floor").quad(...P.map(([x, z]) => [x, FLOOR, z]), [0.62, 0.6, 0.56], null, [0, 1, 0])
  // Walls with the windows of the outer walls, seen from inside.
  const mine = new Map()
  for (const q of windows) { let best = null; ring.forEach((a, i) => { const f = new Frame(a, ring[(i + 1) % ring.length]), u = (q.x - a[0]) * f.u[0] + (q.z - a[1]) * f.u[1], d = Math.abs((q.x - a[0]) * f.n[0] + (q.z - a[1]) * f.n[1]); if (u > q.w / 2 && u < f.w - q.w / 2 && d < 3 && (!best || d < best.d)) best = { i, u, d } }); if (best) { if (!mine.has(best.i)) mine.set(best.i, []); mine.get(best.i).push({ u0: best.u - q.w / 2 - 0.25, u1: best.u + q.w / 2 + 0.25, v0: q.v0 - 0.3, v1: q.v1, arch: "gothic", sun: q.sun }) } }
  ring.forEach((a, i) => {
    const f = new Frame(a, ring[(i + 1) % ring.length]), mid = f.p(f.w / 2, 0), holes = [...(mine.get(i) || [])]; out.at(mid[0], mid[2])
    if (i === 8) { const [x, z] = W(14.4, 26), u = (x - a[0]) * f.u[0] + (z - a[1]) * f.u[1]; holes.push({ u0: u - 1.6, u1: u + 1.6, v0: FLOOR - 0.03, v1: 5.3, arch: 0.95, door: true }) }
    holes.sort((p, q) => p.u0 - q.u0); let u = 0
    holes.forEach((o, k) => {
      const end = k < holes.length - 1 ? (o.u1 + holes[k + 1].u0) / 2 : f.w, q = f.p((o.u0 + o.u1) / 2, 0); out.at(q[0], q[2]); const m = out.get("r-wall"), t = pierced(f, m, u, end, FLOOR, TOP, o, o.door ? 0.55 : 0.34, WHITE, o.door ? STONE : WHITE)
      if (!o.door) {
        const w = o.u1 - o.u0, n = w > 2.2 ? 3 : 2, d = -0.3, st = out.get("r-rib")
        f.fan(out.get(o.sun ? "r-glass-sun" : "r-glass"), [[o.u0, o.v0], [o.u1, o.v0], ...t.slice().reverse()], d, [1, 1, 1])
        for (let j = 1; j < n; j++) f.block(st, o.u0 + (w * j) / n - 0.06, o.u0 + (w * j) / n + 0.06, o.v0, o.v1 - w * 0.62, d, d + 0.16, RIB)
        for (let v = o.v0 + 1.1; v < o.v1 - w * 0.9; v += 1.1) f.block(out.get("r-flat"), o.u0, o.u1, v - 0.012, v + 0.012, d, d + 0.03, EBONY)
        for (let j = 0; j < n; j++) { const s = outline(o.u0 + (w * j) / n, o.u0 + (w * (j + 1)) / n, o.v1 - w * 0.42, "gothic"); for (let e = 0; e < s.length - 1; e++) st.bar(f.p(s[e][0], s[e][1], d + 0.08), f.p(s[e + 1][0], s[e + 1][1], d + 0.08), 0.06, 0.06, 5, RIB) }
        const cu = (o.u0 + o.u1) / 2, cv = o.v1 - w * 0.33; for (let e = 0; e < 14; e++) { const q = (k) => f.p(cu + Math.cos((k / 14) * 6.2832) * w * 0.17, cv + Math.sin((k / 14) * 6.2832) * w * 0.17, d + 0.08); st.bar(q(e), q(e + 1), 0.05, 0.05, 5, RIB) }
      }
      u = end
    })
    if (u < f.w) f.rect(out.get("r-wall"), u, f.w, FLOOR, TOP, 0, WHITE)
    f.block(out.get("r-stone"), 0, holes.some((o) => o.door) ? holes.find((o) => o.door).u0 : f.w, FLOOR, FLOOR + 0.5, 0, 0.07, STONE)
  })
  // Porch: walls, a low vault, the open leaves of the portal.
  { out.at(18, 44); const m = out.get("r-wall"), q = [[16.2, 40.6], [21.1, 40.4], [21.5, 46.6], [16.6, 47.0]]; for (const i of [1, 3]) { const f = new Frame(q[i], q[(i + 1) % 4]); f.rect(m, 0, f.w, FLOOR, 6, 0, WHITE) }
    const s = new Frame(q[2], q[3]), g = new Frame([15.3, 48], [22.6, 47.4]), mid = g.p(g.w / 2, 0, -0.9), u = (mid[0] - q[2][0]) * s.u[0] + (mid[2] - q[2][1]) * s.u[1]; pierced(s, m, 0, s.w, FLOOR, 6, { u0: u - 1.05, u1: u + 1.05, v0: FLOOR, v1: 3.5, arch: 0.95 }, 0.45, WHITE, STONE)
    m.quad([q[0][0], 6, q[0][1]], [q[1][0], 6, q[1][1]], [q[2][0], 6, q[2][1]], [q[3][0], 6, q[3][1]], WHITE, null, [0, -1, 0]) }
  for (let i = 0; i < US.length - 1; i++) for (let j = 0; j < 3; j++) { if (i === 0 && j === 1) continue; if (i === 6 && j === 0) continue; if (i === 7 && j === 0) continue; if (i === 7 && j === 2) continue; vault(out, US[i], US[i + 1], VS[j], VS[j + 1]) }
  // Pillars, chancel arch, shafts on the walls.
  for (const [u, v, big] of PILLARS) { const [x, z] = W(u, v), r = big ? 0.95 : 0.76; out.at(x, z); out.get("r-stone").lathe(x, FLOOR, z, [[r + 0.22, 0], [r + 0.22, 0.45], [r + 0.05, 0.7], [r, 0.75], [r, 3], [r, 5.5], [r, SPRING - 0.6], [r * 0.8, SPRING + 1.6], [r * 0.3, SPRING + 4]], 8, STONE, 0.39) }
  for (const u of US.slice(1, 7)) for (const v of [1.15, 26]) { if (u > 36 && v < 2) continue; const [x, z] = W(u, v); out.at(x, z).get("r-rib").lathe(x, FLOOR, z, [[0.3, 0], [0.3, 0.5], [0.17, 0.6], [0.17, SPRING + 0.4]], 10, RIB) }

  // High altar: dark wood and gold, three saints in the Gothic shrine, Trinity above.
  const facing = (u, v0, v1) => new Frame(W(u, v0), W(u, v1)), north = (v, u0, u1) => new Frame(W(u0, v), W(u1, v)), south = (v, u0, u1) => new Frame(W(u1, v), W(u0, v)), east = (u, v0, v1) => new Frame(W(u, v1), W(u, v0)) // looks: west, south, north, east
  { const [x, z] = W(42, 12.6); out.at(x, z); const st = out.get("r-stone"); for (const [k, y] of [[0, 0.18], [0.4, 0.36], [0.8, 0.54]]) { const q = [[40.2 + k, 9.6], [40.2 + k, 15.6]].map((p) => W(...p)), f = new Frame(q[0], q[1]); f.block(st, 0, f.w, FLOOR, FLOOR + y, -4, 0, STONE) }
    altar(out, facing(43.4, 9.4, 15.8), 5.4, 12.6, { step: 0.54, inner: true, wood: EBONY, angels: true, upper: 5, flowers: [-0.27, -0.18, 0.18, 0.27], niches: [[[0.36, 0.09, 0.08], shade(GOLD, 0.8), { mitre: true, staff: true }], [shade(GOLD, 0.85), [0.12, 0.19, 0.33], { crown: true, child: true }], [[0.6, 0.55, 0.46], shade(GOLD, 0.8), { mitre: true, staff: true }]] })
    const f = facing(43.4, 9.4, 15.8), yaw = Math.atan2(f.n[0], f.n[1]); for (const s of [-1, 1]) saint(out, ...f.p(f.w / 2 + s * 2.05, FLOOR + 1.6, 1.0), 1.25, yaw + s * 0.6, GOLD, GOLD, { gold: true, wings: true }) }
  { // Table of the priest, ambo and seat.
    const [x, z] = W(38.3, 13); out.at(x, z); const f = facing(39, 11.9, 14.2); f.block(out.get("r-stone"), 0, f.w, FLOOR + 0.9, FLOOR + 1.02, 0, 1.3, LINEN); f.block(out.get("r-flat"), 0.15, f.w - 0.15, FLOOR, FLOOR + 0.9, 0.15, 1.15, OAK); f.block(out.get("r-gold"), f.w / 2 - 0.6, f.w / 2 + 0.6, FLOOR + 0.25, FLOOR + 0.75, 1.15, 1.18, GOLD); candle(out, f.p(0.25, FLOOR + 1.02, 0.6), 0.45); candle(out, f.p(f.w - 0.25, FLOOR + 1.02, 0.6), 0.45); flowers(out, f.p(f.w - 0.5, FLOOR + 1.02, 0.9), 0.7) }
  // Side altars.
  out.at(...W(41, 23)); altar(out, new Frame(W(41.6, 21.9), W(39.4, 25.2)), 3.1, 8.4, { picture: 0, upper: 6, flowers: [-0.2, 0.2] })
  out.at(...W(34, 3)); altar(out, facing(35.5, 1.5, 6.2), 3.2, 8.6, { picture: 2, upper: 7, flowers: [-0.2, 0.2] })
  out.at(...W(2, 3)); altar(out, east(1.3, 1.4, 5.2), 2.8, 7.6, { picture: 3, upper: 6 })
  out.at(...W(2, 23)); altar(out, east(1.3, 21.4, 25.4), 2.8, 7.6, { picture: 4, upper: 7 })
  out.at(...W(20.6, 1.4)); altar(out, north(1.18, 18.4, 23), 3, 7, { picture: 1, upper: 5, wood: [0.25, 0.24, 0.22] })
  out.at(...W(27.3, 25.7)); altar(out, south(25.95, 25.4, 29.2), 2.7, 7, { picture: 7, upper: 4 })
  // Pulpit of the 17th century on the south pillar of the nave.
  { const green = [0.13, 0.3, 0.24], [x, z] = W(23.96, 9.95 - 2.3), m = out.at(x, z).get("r-flat"), g = out.get("r-gold"); const q = W(25.4, 8.8); m.lathe(q[0], FLOOR, q[1], [[0.34, 0], [0.18, 0.2], [0.16, 1.3], [0.6, 2.0], [0.88, 2.1], [0.92, 3.15]], 8, [green, green, green, OAK, green]); for (const h of [2.08, 3.12]) g.lathe(q[0], FLOOR + h, q[1], [[0.95, 0], [1.0, 0.05], [0.95, 0.1]], 8, GOLD)
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.3927, p = [q[0] + Math.cos(a) * 0.93, FLOOR + 2.2, q[1] + Math.sin(a) * 0.93]; g.bar(p, [p[0], p[1] + 0.86, p[2]], 0.045, 0.045, 6, GOLD); if (i % 2) saint(out, q[0] + Math.cos(a + 0.39) * 0.92, FLOOR + 2.22, q[1] + Math.sin(a + 0.39) * 0.92, 0.72, Math.PI / 2 - a - 0.39, GOLD, GOLD, { gold: true }) }
    m.lathe(q[0], FLOOR + 5.2, q[1], [[1.12, 0], [1.2, 0.12], [1.0, 0.3], [0.5, 0.7], [0.3, 1.2], [0.12, 1.5]], 8, green); g.lathe(q[0], FLOOR + 5.14, q[1], [[1.22, 0], [1.27, 0.08], [1.22, 0.16]], 8, GOLD); saint(out, q[0], FLOOR + 6.7, q[1], 1.05, Math.PI, GOLD, GOLD, { gold: true, staff: true })
    const w = W(24.4, 8.8); m.lathe(w[0], FLOOR + 3, w[1], [[0.3, 0], [0.3, 2.3]], 6, OAK) }
  // West gallery with the great organ; St Michael on top.
  { out.at(...W(4.5, 13)); const f = east(3.82, 3.2, 21.6); gallery(out, f, 0, f.w, 5.6, 2.5, OAK); organ(out, new Frame(W(3.86, 18.2), W(3.86, 7.8)), 5.6, 7.6, [{ w: 1.5, h: 0.8, n: 5 }, { w: 1.7, h: 0.62, n: 8, flat: 1 }, { w: 2, h: 1, n: 7 }, { w: 1.7, h: 0.62, n: 8, flat: -1 }, { w: 1.5, h: 0.8, n: 5 }], OAK)
    const p = W(4.5, 13); saint(out, p[0], 13.7, p[1], 1.5, Math.PI / 2, GOLD, [0.6, 0.2, 0.16], { wings: true, staff: true })
    for (const v of [3.6, 7.6, 10.9, 15.1, 18.4, 21.2]) { const [x, z] = W(6.0, v); out.get("r-stone").lathe(x, FLOOR, z, [[0.27, 0], [0.2, 0.3], [0.17, 4.7], [0.28, 5]], 10, STONE) }
    const d = east(3.84, 11.8, 14.2); d.block(out.get("r-flat"), 0.1, d.w - 0.1, FLOOR, 3.4, 0, 0.1, OAK); for (const e of [0.25, 1.3]) for (const [a, b] of [[0.6, 1.5], [1.8, 3.1]]) d.block(out.get("r-flat"), e, e + 0.85, a, b, 0.1, 0.14, shade(OAK, 1.35)) }
  // Tribune with the small painted organ north of the choir, stalls, communion rail.
  { const f = north(7.62, 35.9, 41.4); out.at(...W(38.5, 8)); gallery(out, f, 0, f.w, 4.4, 1.7, [0.32, 0.12, 0.1]); organ(out, north(7.64, 36.6, 40.6), 4.4, 5, [{ w: 1, h: 0.8, n: 5 }, { w: 1.2, h: 1, n: 7 }, { w: 1, h: 0.8, n: 5 }], [0.36, 0.13, 0.1]); const p = f.p(f.w / 2, 9.7, 0.6); saint(out, ...p, 0.9, 0, [0.2, 0.3, 0.6], [0.7, 0.2, 0.15], { crown: true }) }
  for (const f of [north(8.95, 30.9, 35.3), south(17.05, 30.9, 35.1)]) { const p = f.p(f.w / 2, 0), m = out.at(p[0], p[2]).get("r-flat"), n = 6, w = f.w / n; f.block(m, 0, f.w, FLOOR, 3.2, 0, 0.12, OAK); f.block(m, -0.05, f.w + 0.05, 3.2, 3.45, 0, 0.75, OAK); f.block(out.get("r-gold"), 0, f.w, 3.12, 3.2, 0.12, 0.16, GOLD); f.block(m, 0, f.w, FLOOR + 0.42, FLOOR + 0.48, 0.1, 0.62, OAK)
    for (let i = 0; i <= n; i++) f.block(m, Math.max(0, i * w - 0.04), i * w + 0.04, FLOOR, i % n ? FLOOR + 1.1 : 3.2, 0.1, 0.72, shade(OAK, 1.2)); for (let i = 0; i < n; i++) { f.block(m, i * w + 0.12, (i + 1) * w - 0.12, 1.35, 2.9, 0.12, 0.15, shade(OAK, 1.7)); f.block(out.get("r-gold"), i * w + 0.18, (i + 1) * w - 0.18, 2.2, 2.75, 0.15, 0.16, shade(GOLD, 0.8)) } }
  for (const [a, b] of [[9.2, 11.7], [14.3, 16.7]]) { const f = facing(29.7, a, b), m = out.at(...W(29.7, a)).get("r-stone"); f.block(m, 0, f.w, FLOOR + 0.78, FLOOR + 0.92, -0.14, 0.14, STONE); for (let u = 0.15; u < f.w; u += 0.27) { const p = f.p(u, 0); m.lathe(p[0], FLOOR, p[2], [[0.08, 0], [0.05, 0.12], [0.09, 0.32], [0.04, 0.62], [0.08, 0.78]], 8, STONE) } }
  // Pews.
  for (const [u, a, b] of PEWS) { const f = east(u - 0.36, a, b), p = f.p(f.w / 2, 0), m = out.at(p[0], p[2]).get("r-flat"), c = [0.36, 0.235, 0.14]; f.block(m, 0, f.w, FLOOR + 0.42, FLOOR + 0.46, 0.06, 0.48, c); f.block(m, 0, f.w, FLOOR + 0.16, FLOOR + 0.98, 0, 0.045, c); { const r = new Frame([f.p(f.w, 0)[0], f.p(f.w, 0)[2]], f.a); r.block(m, 0, f.w, FLOOR + 0.16, FLOOR + 0.98, -0.01, 0.01, c); r.block(m, 0, f.w, FLOOR + 0.12, FLOOR + 0.17, 0.2, 0.38, c); r.block(m, -0.02, f.w + 0.02, FLOOR + 0.98, FLOOR + 1.03, -0.07, 0.12, shade(c, 1.3)); for (const e of [0, f.w - 0.06]) r.block(m, e, e + 0.06, FLOOR, FLOOR + 1.05, -0.02, 0.06, shade(c, 1.15)) }; f.block(m, -0.02, f.w + 0.02, FLOOR + 0.98, FLOOR + 1.03, -0.12, 0.07, shade(c, 1.3)); f.block(m, 0, f.w, FLOOR + 0.12, FLOOR + 0.17, -0.38, -0.2, c); for (const e of [0, f.w - 0.06]) { f.block(m, e, e + 0.06, FLOOR, FLOOR + 0.62, -0.02, 0.5, shade(c, 1.15)); f.block(m, e, e + 0.06, FLOOR + 0.62, FLOOR + 1.05, -0.06, 0.12, shade(c, 1.15)) } }
  chandelier(out.at(...W(14, 13)), 14, 13, 1.35, 15.3); chandelier(out.at(...W(27, 13)), 27, 13, 1, 15.3)
  // Font, candle stand, confessional, stations of the cross, board with the songs.
  { const [x, z] = W(9.9, 25.4), f = south(25.95, 8.8, 10.9), m = out.at(x, z).get("r-flat"); f.block(m, 0, f.w, FLOOR, 2.5, 0, 0.95, OAK); f.block(m, -0.06, f.w + 0.06, 2.5, 2.7, 0, 1.05, OAK); for (const i of [0, 1, 2]) f.block(m, 0.1 + i * 0.66, 0.68 + i * 0.66, FLOOR + 0.1, 2.35, 0.95, 0.97, i === 1 ? [0.32, 0.06, 0.07] : shade(OAK, 1.6)) }
  for (let i = 0; i < 10; i++) { const s = i < 5, f = s ? north(1.18, 5 + i * 3.1 + (i > 3 ? 8 : 0), 5.7 + i * 3.1 + (i > 3 ? 8 : 0)) : south(25.95, 17.6 + (i - 5) * 3.2, 18.3 + (i - 5) * 3.2), p = f.p(0, 0); out.at(p[0], p[2]); f.block(out.get("r-gold"), 0, f.w, 2.1, 3.1, 0, 0.06, GOLD); const k = i % 8, x = (k % 4) / 4, y = 1 - Math.floor(k / 4) / 2; f.rect(out.get("r-picture"), 0.06, f.w - 0.06, 2.16, 3.04, 0.065, [1, 1, 1], [[x, y - 0.5], [x + 0.25, y - 0.5], [x + 0.25, y], [x, y]]) }
  within(out)
  return out
}
