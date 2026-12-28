// Buildings modelled one by one from photographs. Heights are estimates read off the photos.
import { triangulate, normalOf, random } from "./geometry.js"
import { Frame, pierced, outline, glazing, surround, shade, rgb, door } from "./facade.js"

const CREAM = rgb("#e9dcbc"), SAND = [0.60, 0.50, 0.37], DARK = [0.07, 0.07, 0.08], COPPER = [0.40, 0.53, 0.45], IRON = [0.09, 0.09, 0.1]

// Wall with a list of openings { c, w, v0, v1, arch, door, trim }.
export function wall(f, out, H, list, col, opt = {}) {
  const m = out.get("plaster"), holes = list.slice().sort((a, b) => a.c - b.c), r = random(Math.round(f.a[0] * 91 + f.a[1] * 7) || 5)
  let u = 0
  holes.forEach((h, i) => {
    const end = i === holes.length - 1 ? f.w : (h.c + holes[i + 1].c) / 2, o = { u0: h.c - h.w / 2, u1: h.c + h.w / 2, v0: h.v0, v1: h.v1, arch: h.arch }
    const depth = h.depth || 0.55, top = pierced(f, m, u, end, 0, H, o, depth, col, h.reveal || SAND)
    if (h.door) door(f, out, o, top, -depth + 0.04, h.door, r)
    else if (h.arch === "gothic") tracery(f, out, o, top, -depth + 0.04)
    else glazing(f, out, o, top, -depth + 0.04, h.frame || [0.3, 0.25, 0.2], r)
    if (h.trim) surround(f, m, o, top, h.trim, h.style || "none", !h.door)
    u = end
  })
  if (!holes.length) f.rect(m, 0, f.w, 0, H, 0, col)
  if (opt.base) f.block(out.get("stone"), 0, f.w, 0, opt.base, 0, 0.12, SAND, false)
  if (opt.cornice) { f.block(m, 0, f.w, H - 0.5, H - 0.2, 0, 0.18, shade(col, 0.95)); f.block(m, 0, f.w, H - 0.2, H + 0.02, 0, 0.36, shade(col, 1.03)) }
}
// Lead glass behind stone mullions that split near the top.
function tracery(f, out, o, top, d) {
  const w = o.u1 - o.u0, lo = top[0][1], n = w > 2 ? 3 : 2, stone = out.get("paint"), c = [0.5, 0.42, 0.3]
  f.fan(out.get("glass"), [[o.u0, o.v0], [o.u1, o.v0], ...top.slice().reverse()], d, [0.05, 0.06, 0.08], (u, v) => [u, v])
  for (let i = 1; i < n; i++) f.block(stone, o.u0 + (w * i) / n - 0.05, o.u0 + (w * i) / n + 0.05, o.v0, lo + 0.1, d, d + 0.14, c, false)
  for (let v = o.v0 + 1; v < lo; v += 1) f.block(out.get("metal"), o.u0, o.u1, v, v + 0.03, d, d + 0.03, IRON, false)
  const q = w / n
  for (let i = 0; i < n; i++) {
    const arc = outline(o.u0 + i * q, o.u0 + (i + 1) * q, lo + q * 0.86, "gothic")
    for (let k = 0; k < arc.length - 1; k++) stone.quad(f.p(arc[k][0], arc[k][1] - 0.05, d + 0.12), f.p(arc[k + 1][0], arc[k + 1][1] - 0.05, d + 0.12), f.p(arc[k + 1][0], arc[k + 1][1] + 0.06, d + 0.12), f.p(arc[k][0], arc[k][1] + 0.06, d + 0.12), c)
  }
  const cx = (o.u0 + o.u1) / 2, cy = lo + q * 0.86 + w * 0.17, R = w * 0.19
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, b = ((i + 1) / 12) * 6.2832, p = (t, r) => f.p(cx + Math.cos(t) * r, cy + Math.sin(t) * r, d + 0.12); stone.quad(p(a, R), p(b, R), p(b, R + 0.1), p(a, R + 0.1), c, null, [f.n[0], 0, f.n[1]]) }
}
// Stepped buttress with sandstone corners. p: point on the wall, n: outward direction.
export function buttress(out, p, n, w, d, H, col) {
  const l = Math.hypot(...n), nx = n[0] / l, nz = n[1] / l, u = [nz, -nx], f = new Frame([p[0] - (u[0] * w) / 2, p[1] - (u[1] * w) / 2], [p[0] + (u[0] * w) / 2, p[1] + (u[1] * w) / 2])
  const m = out.get("plaster"), s = out.get("stone")
  const cap = (v, d0, d1, rise) => {
    s.quad(f.p(-0.06, v, d0 + 0.08), f.p(w + 0.06, v, d0 + 0.08), f.p(w + 0.06, v + rise, d1), f.p(-0.06, v + rise, d1), shade(SAND, 0.92))
    for (const [k, e] of [[-0.06, 1], [w + 0.06, 0]]) { const t = [f.p(k, v, d0 + 0.08), f.p(k, v + rise, d1), f.p(k, v, d1)]; s.tri(...(e ? t : [t[0], t[2], t[1]]), [f.u[0] * (e ? -1 : 1), 0, f.u[1] * (e ? -1 : 1)], [[0, 0], [1, 1], [1, 0]], shade(SAND, 0.9)) }
    f.block(s, -0.06, w + 0.06, v - 0.14, v, 0, d0 + 0.08, SAND)
  }
  f.block(s, -0.1, w + 0.1, 0, 1.4, 0, d + 0.14, SAND)
  f.block(m, 0, w, 1.4, H * 0.5, 0, d, col, false)
  cap(H * 0.5, d, d * 0.68, 0.9)
  f.block(m, 0, w, H * 0.5, H * 0.86, 0, d * 0.68, col, false)
  cap(H * 0.86, d * 0.68, 0, 1.5)
  for (let v = 1.5, k = 0; v < H * 0.86 - 0.6; v += 0.55, k++) {
    const e = (v < H * 0.5 - 0.5 ? d : v < H * 0.5 ? 0 : d * 0.68) + 0.015, q = k % 2 ? 0.2 : 0.34
    if (e < 0.1) continue
    for (const [a, b] of [[0, q], [w - q, w]]) f.rect(s, a, b, v, v + 0.52, e, shade(SAND, 0.9 + 0.12 * ((k * 7) % 3) / 2))
  }
}
// Roof over a roughly convex outline with a straight ridge.
export function ridgeRoof(out, ring, r0, r1, eaves, top, tint, material = "tiles", over = 0.45, pick) {
  let m = out.get(material)
  const dx = r1[0] - r0[0], dz = r1[1] - r0[1], l2 = dx * dx + dz * dz
  const at = (p) => { const t = Math.max(0, Math.min(1, ((p[0] - r0[0]) * dx + (p[1] - r0[1]) * dz) / l2)); return [r0[0] + dx * t, top, r0[1] + dz * t] }
  ring.forEach((a, i) => {
    if (pick) { const q = pick(i); m = out.get(q ? q[0] : material); if (q) tint = q[1] }
    const b = ring[(i + 1) % ring.length], f = new Frame(a, b), A = at(a), B = at(b), run = Math.hypot(A[0] - a[0], A[2] - a[1]), drop = ((top - eaves) / run) * over
    const p = f.p(-0.1, eaves - drop, over), q = f.p(f.w + 0.1, eaves - drop, over), v = Math.hypot(run, top - eaves), n = normalOf(p, q, B) || normalOf(p, B, A)
    if (Math.hypot(A[0] - B[0], A[2] - B[2]) < 0.05) m.tri(p, q, A, n, [[0, 0], [f.w, 0], [f.w / 2, v]], tint)
    else { m.tri(p, q, B, n, [[0, 0], [f.w, 0], [f.w, v]], tint); m.tri(p, B, A, n, [[0, 0], [f.w, v], [0, v]], tint) }
  })
  m.bar([r0[0], top, r0[1]], [r1[0], top, r1[1]], 0.13, 0.13, 6, shade(tint, 0.8))
}
const square = (cx, cz, h, ang) => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => { const c = Math.cos(ang), s = Math.sin(ang); return [cx + (a * c - b * s) * h, cz + (a * s + b * c) * h] })
const frames = (ring) => ring.map((a, i) => new Frame(a, ring[(i + 1) % ring.length]))
function disc(f, m, u, v, r, d, col, n = 24) { const pts = []; for (let i = 0; i < n; i++) pts.push([u + Math.cos((i / n) * 6.2832) * r, v + Math.sin((i / n) * 6.2832) * r]); f.fan(m, pts, d, col) }
function cross(out, x, y, z, s) {
  const g = out.get("gold")
  g.lathe(x, y, z, [[0, 0], [0.2 * s, 0.12 * s], [0.2 * s, 0.3 * s], [0, 0.42 * s]], 10, [0.85, 0.62, 0.25])
  g.box(x - 0.035 * s, y + 0.3 * s, z - 0.035 * s, x + 0.035 * s, y + 1.9 * s, z + 0.035 * s, [0.85, 0.62, 0.25])
  g.box(x - 0.4 * s, y + 1.25 * s, z - 0.035 * s, x + 0.4 * s, y + 1.33 * s, z + 0.035 * s, [0.85, 0.62, 0.25])
}

function cathedral(b, ring, faces, out) {
  const H = 18.2, col = CREAM, tilt = -0.066
  const body = [[1.9, 16], [2.9, 25.2], [4.7, 43], [43.6, 40.2], [46.9, 35.3], [48.1, 28.1], [47.9, 24], [44.9, 19.4], [41.2, 16.3], [37.6, 14.3]]
  const win = (c, w = 2.5, v0 = 4.6, v1 = 15.2) => ({ c, w, v0, v1, arch: "gothic", depth: 0.75 })
  const holes = [[], [], [win(6.6, 1.7), win(21.6), win(27.5), win(34.3)], [win(2.9, 2.2)], [win(3.6)], [], [win(2.8, 2.2)], [], [], [win(5.5, 2.2, 6), win(14.8), win(22.1, 2.5, 8), win(29)]]
  // The same windows light the nave: middle, size and the direction the light goes.
  b.windows = []; b.high = 18
  frames(body).forEach((f, i) => { for (const o of holes[i]) { const p = f.p(o.c, 0); b.windows.push({ x: p[0], z: p[2], w: o.w, v0: o.v0, v1: o.v1, n: [-f.n[0], 0, -f.n[1]], sun: f.n[0] * -0.82 + f.n[1] * 0.57 > 0.3 }) } })
  frames(body).forEach((f, i) => wall(f, out, H, holes[i], col, { base: 1.4, cornice: true }))
  ridgeRoof(out, body, [1.6, 29.4], [38.8, 27.5], H, 27.6, [1, 0.94, 0.88], "tiles", 0.45, (i) => (i > 7 ? ["sheet", COPPER] : ["tiles", [1, 0.94, 0.88]]))
  // West gable stands behind the tower.
  const west = new Frame([1.9, 16], [4.7, 43])
  west.fan(out.get("plaster"), [[0, H], [west.w, H], [west.w / 2, 27.4]], 0.05, col)
  for (const [p, n, w = 1.2, d = 1.7] of [
    [[4.6, 42.8], [-0.7, 0.75], 1.3, 2], [[9, 42.8], [0.05, 1]], [[29, 41.2], [0.07, 1]], [[35, 40.8], [0.07, 1]], [[43.6, 40.2], [0.45, 1], 1.3, 3], [[46.9, 35.3], [1, 0.3]], [[48.1, 28.1], [1, 0.1]], [[47.9, 24], [1, -0.4]], [[44.9, 19.4], [0.8, -0.7]], [[37.8, 14.4], [0.5, -1]],
    [[30.5, 14.5], [-0.06, -1]], [[19.2, 14.9], [-0.06, -1]], [[12, 15.2], [-0.06, -1]], [[5, 15.7], [-0.06, -1]], [[1.9, 16], [-0.8, -0.7]]]) buttress(out, p, n, w, d, H - 0.6, col)
  // South porch chapel with the main portal and the round stair turret beside it.
  const porch = [[14.5, 42.3], [15.3, 48], [22.6, 47.4], [22.2, 41.8]], pf = frames(porch)
  wall(pf[0], out, H - 1, [], col, { base: 1.4, cornice: true })
  wall(pf[2], out, H - 1, [win(2.6, 1.6)], col, { base: 1.4, cornice: true })
  // Facing wall: portal below, great window above.
  const s = pf[1], m = out.get("plaster"), cu = s.w / 2, portal = { u0: cu - 0.95, u1: cu + 0.95, v0: 0.3, v1: 3.4, arch: 0.95 }, big = { u0: cu - 1.55, u1: cu + 1.55, v0: 6.2, v1: 14.2, arch: "gothic" }
  const pt = pierced(s, m, 0, s.w, 0, 5.4, portal, 0.7, col, SAND)
  // The leaves stand open: people come and go all day.
  void pt; for (const [u, k] of [[cu - 0.95, 1], [cu + 0.95, -1]]) { const l = new Frame([s.p(u, 0, -0.62)[0], s.p(u, 0, -0.62)[2]], [s.p(u + k * 0.1, 0, -1.56)[0], s.p(u + k * 0.1, 0, -1.56)[2]]), w = out.get("wood"), c = [0.2, 0.12, 0.075]; for (const [a, d, col] of [[l, 0.03, c], [new Frame([l.p(l.w, 0)[0], l.p(l.w, 0)[2]], l.a), 0.03, c]]) { a.block(w, 0, a.w, 0.32, 2.7, -d, d, col); for (const [v0, v1] of [[0.45, 1.1], [1.25, 1.9], [2.02, 2.58]]) a.block(w, 0.1, a.w - 0.1, v0, v1, d, d + 0.03, shade(col, 0.85)) } }
  tracery(s, out, big, pierced(s, m, 0, s.w, 5.4, H - 1, big, 0.8, col, SAND), -0.7)
  for (let k = 1; k <= 3; k++) { const arc = outline(cu - 0.95 - k * 0.24, cu + 0.95 + k * 0.24, 3.4 + k * 0.24, 0.95); for (let i = 0; i < arc.length - 1; i++) { const [a, c] = [arc[i], arc[i + 1]]; out.get("stone").quad(s.p(a[0], a[1] - 0.2, k * 0.06), s.p(c[0], c[1] - 0.2, k * 0.06), s.p(...c, k * 0.06), s.p(...a, k * 0.06), shade(SAND, 1.05 - k * 0.06)) } for (const e of [-1, 1]) s.block(out.get("stone"), cu + e * (0.95 + k * 0.24) - 0.1, cu + e * (0.95 + k * 0.24) + 0.1, 0, 2.45, 0, k * 0.06, shade(SAND, 1.05 - k * 0.06)) }
  s.block(out.get("stone"), 0, s.w, 5.3, 5.55, 0, 0.16, SAND)
  s.block(m, 0, s.w, H - 1.4, H - 1, 0, 0.3, col)
  for (const [a, c] of [[0.2, 0.3], [0, 0.6]]) s.block(out.get("stone"), cu - 1.9 - c, cu + 1.9 + c, a ? 0.15 : 0, a ? 0.3 : 0.15, 0, a ? 0.7 : 1.1, SAND)
  buttress(out, [15.4, 47.9], [-0.6, 0.9], 0.95, 1.4, H - 2, col)
  buttress(out, [22.4, 47.4], [0.6, 0.9], 0.95, 1.4, H - 2, col)
  ridgeRoof(out, porch, [18.4, 44], [18.1, 36], H - 1, 22.6, [1, 0.94, 0.88])
  m.lathe(23.7, 0, 42.9, [[1.45, 0], [1.45, 16.4], [1.65, 16.6], [1.65, 17]], 20, col)
  out.get("tiles").lathe(23.7, 17, 42.9, [[1.8, 0], [0, 2.2]], 16, [0.95, 0.9, 0.85])
  // Sanctus turret on the ridge above the choir.
  const c2 = out.get("copper")
  c2.lathe(37.5, 26.6, 27.6, [[0.9, 0], [0.9, 2.2], [1.15, 2.35], [1.0, 2.7], [0.35, 4.3], [0.06, 6.6]], 8, [0.22, 0.24, 0.23])
  cross(out, 37.5, 33.1, 27.6, 0.7)

  // Tower
  const tx = 3.1, tz = 30.4, h = 5.2, sides = frames(square(tx, tz, h, tilt)), quoin = shade(SAND, 0.98), base = 40.4
  sides.forEach((f, i) => {
    // The nave begins inside the tower's footprint: below its roof nothing of the tower may stand in the church.
    const inner = f.n[0] > 0.7 ? 1 : f.n[0] < -0.7 ? 0 : f.u[0] > 0 ? 3 : 2, cut0 = inner === 2 ? 5.6 : 0, cut1 = inner === 3 ? f.w - 5.6 : f.w
    const slit = (v0, v1, w) => ({ u0: h - w / 2, u1: h + w / 2, v0, v1, arch: "gothic" })
    const parts = [[0, 12.4, i === 0 ? { u0: h - 1.3, u1: h + 1.3, v0: 0.2, v1: 5, arch: "gothic", d: 1 } : null], [12.4, 22.6, slit(15, 18.4, 1)], [22.6, 32, slit(25, 29.6, 1.5)], [32, base, slit(33.2, 36, 1.3)]]
    for (const [v0, v1, o] of parts) {
      if (v0 < 12 && inner === 1) continue
      if (v0 < 12 && inner > 1) { f.rect(m, cut0, cut1, v0, v1, 0, col); continue }
      if (!o) f.rect(m, 0, f.w, v0, v1, 0, col)
      else { const t = pierced(f, m, 0, f.w, v0, v1, o, 0.8, col, SAND); if (o.d) door(f, out, o, t, -0.7, [0.24, 0.14, 0.08], () => 0.5); else { f.fan(out.get("paint"), [[o.u0, o.v0], [o.u1, o.v0], ...t.slice().reverse()], -0.7, [0.1, 0.09, 0.08]); for (let v = o.v0 + 0.15; v < t[0][1]; v += 0.3) f.block(out.get("wood"), o.u0, o.u1, v, v + 0.05, -0.7, -0.45, [0.35, 0.28, 0.2]) } }
      if (v0) { f.block(out.get("stone"), -0.05, f.w + 0.05, v0 - 0.12, v0 + 0.18, 0, 0.22, SAND) }
    }
    for (let v = 0.1, k = 0; v < base - 0.6; v += 0.62, k++) { const q = k % 2 ? 0.55 : 0.95, t = shade(quoin, 0.88 + ((k * 5) % 4) * 0.06), low = v < 17.4; if (!(low && (inner === 1 || inner === 2))) f.rect(out.get("stone"), 0, q, v, v + 0.58, 0.02, t); if (!(low && (inner === 1 || inner === 3))) f.rect(out.get("stone"), f.w - q, f.w, v, v + 0.58, 0.02, t) }
    // Clock
    disc(f, out.get("paint"), h, 38.5, 1.55, 0.1, [0.2, 0.17, 0.14], 32)
    disc(f, out.get("paint"), h, 38.5, 1.42, 0.13, [0.93, 0.9, 0.82], 32)
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832, x = h + Math.sin(a) * 1.18, y = 38.5 + Math.cos(a) * 1.18; f.rect(out.get("paint"), x - 0.06, x + 0.06, y - 0.12, y + 0.12, 0.15, DARK) }
    const hand = (a, l, w) => { const x = Math.sin(a), y = Math.cos(a); f.fan(out.get("paint"), [[h - y * w - x * 0.2, 38.5 + x * w - y * 0.2], [h + y * w - x * 0.2, 38.5 - x * w - y * 0.2], [h + x * l, 38.5 + y * l]], 0.17, DARK) }
    hand(((4 + 40 / 60) / 12) * 6.2832, 0.8, 0.09); hand((40 / 60) * 6.2832, 1.2, 0.06)
  })
  // Gallery on corbels: dark weathered stone with an open arcade.
  const g = square(tx, tz, h + 1.05, tilt), old = [0.33, 0.27, 0.22]
  sides.forEach((f) => { for (let u = 0.3; u < f.w; u += 0.98) f.prism(out.get("stone"), [[u, base - 1.1], [u + 0.4, base - 1.1], [u + 0.4, base], [u, base]], 0, 0.55, shade(old, 1.1)); f.block(out.get("stone"), -0.6, f.w + 0.6, base - 0.35, base, 0, 0.75, shade(old, 1.1)) })
  frames(g).forEach((f) => {
    const st = out.get("stone")
    f.rect(st, 0, f.w, base, base + 0.7, 0, old)
    const n = 7, q = f.w / n
    for (let i = 0; i < n; i++) {
      const o = { u0: i * q + 0.22, u1: (i + 1) * q - 0.22, v0: base + 1.9, v1: base + 5, arch: 0.95 }, t = pierced(f, st, i * q, (i + 1) * q, base + 0.7, base + 5.9, o, 0.35, old)
      f.fan(out.get("paint"), [[o.u0, o.v0], [o.u1, o.v0], ...t.slice().reverse()], -0.34, [0.035, 0.03, 0.03])
    }
    f.block(st, -0.1, f.w + 0.1, base + 1.55, base + 1.78, 0, 0.16, shade(old, 1.25))
    f.block(st, -0.2, f.w + 0.2, base + 5.7, base + 6.1, 0, 0.3, shade(old, 1.25))
  })
  for (const t of triangulate(square(tx, tz, h + 1.05, tilt))) out.get("stone").tri(...t.map((p) => [p[0], base, p[1]]).reverse(), [0, -1, 0], [[0, 0], [1, 0], [0, 1]], old)
  const y = base + 6.1, tint = [COPPER, shade(COPPER, 0.86), shade(COPPER, 1.1)]
  c2.lathe(tx, y, tz, [[7.6, 0], [4.7, 2.6], [3.3, 6.5], [2.1, 11.6], [1.05, 17.4], [0.12, 23.6]], 8, tint, 0.3927 - tilt)
  cross(out, tx, y + 23.4, tz, 1.25)
  for (const p of square(tx, tz, h + 0.35, tilt)) {
    out.get("stone").lathe(p[0], base + 1.2, p[1], [[0.3, -1.6], [1.25, 0], [1.25, 5.6], [1.42, 5.8]], 8, old)
    c2.lathe(p[0], y + 0.5, p[1], [[1.5, 0], [0.95, 1.7], [0.5, 4.2], [0.06, 8.2]], 8, tint)
    cross(out, p[0], y + 8.6, p[1], 0.45)
  }
  return true
}

function lutheran(b, ring, faces, out) {
  const H = 14.5, col = rgb("#e8d9b0"), trim = rgb("#f3ead2")
  frames(ring).forEach((f) => {
    const n = f.w > 20 ? 4 : f.w > 9 ? 2 : f.w > 4 ? 1 : 0, list = []
    for (let i = 0; i < n; i++) list.push({ c: ((i + 0.5) / n) * f.w, w: 1.7, v0: 4.2, v1: 10.6, arch: 0.95, trim, style: "key", reveal: trim })
    wall(f, out, H, list, col, { base: 0.9, cornice: true })
    for (let i = 0; i <= n && n > 1; i++) { const u = Math.max(0, Math.min(f.w - 0.9, (i / n) * f.w - 0.45)); f.block(out.get("plaster"), u, u + 0.9, 0.9, H - 0.5, 0, 0.16, trim, false) }
  })
  ridgeRoof(out, ring, [17.8, -31], [28.6, -8.6], H, 24, [1, 0.9, 0.8])
  out.get("copper").lathe(26.6, 21.8, -13, [[1.5, 0], [1.5, 2.4], [1.75, 2.6], [1.5, 3.4], [0.8, 4.4], [0.5, 4.8], [0.5, 5.6], [0.1, 7]], 8, [0.3, 0.42, 0.36])
  cross(out, 26.6, 28.6, -13, 0.7)
  return true
}
function stJohn(b, ring, faces, out) {
  const col = rgb("#f0ede4"), trim = rgb("#fbf9f3"), body = [[213.8, 477], [219, 483], [263, 464], [256, 449.5], [224, 466]].reverse()
  let s = 0
  body.forEach((a, i) => { const c = body[(i + 1) % body.length]; s += a[0] * c[1] - c[0] * a[1] })
  const r = s < 0 ? body : body.slice().reverse()
  for (const f of frames(r)) { const n = Math.floor(f.w / 6), list = []; for (let i = 0; i < n; i++) list.push({ c: ((i + 0.5) / n) * f.w, w: 1.6, v0: 4, v1: 9, arch: 0.95, trim, style: "key", reveal: trim }); wall(f, out, 13, list, col, { base: 0.8, cornice: true }) }
  ridgeRoof(out, r, [222, 474.5], [258, 458], 13, 20.5, [0.95, 0.9, 0.86])
  const tw = square(237.4, 457.7, 3.7, -0.42)
  for (const f of frames(tw)) {
    let v = 0
    for (const [top, o] of [[11, null], [18, { c: 3.7, w: 1.1, v0: 12.6, v1: 15.6 }], [27, { c: 3.7, w: 1.5, v0: 20, v1: 24.6 }]]) {
      if (o) { const q = { u0: o.c - o.w / 2, u1: o.c + o.w / 2, v0: o.v0, v1: o.v1, arch: 0.95 }, t = pierced(f, out.get("plaster"), 0, f.w, v, top, q, 0.4, col); glazing(f, out, q, t, -0.36, [0.3, 0.26, 0.2], () => 0.8); surround(f, out.get("plaster"), q, t, trim, "key") } else f.rect(out.get("plaster"), 0, f.w, v, top, 0, col)
      f.block(out.get("plaster"), -0.2, f.w + 0.2, top - 0.35, top, 0, 0.3, trim)
      v = top
    }
    for (const u of [0, f.w - 0.7]) f.block(out.get("plaster"), u, u + 0.7, 0, 26.6, 0, 0.1, trim, false)
  }
  out.get("copper").lathe(237.4, 27, 457.7, [[4.6, 0], [4.4, 0.6], [2.6, 1.8], [2.4, 2.6], [3.1, 3.8], [2.9, 5.2], [1.3, 6.8], [1.0, 7.4], [1.0, 9], [1.35, 9.3], [1.2, 10.4], [0.3, 11.8], [0.08, 14]], 16, [0.2, 0.19, 0.19])
  cross(out, 237.4, 41, 457.7, 1)
  return true
}
// Town hall: the façade generator draws the front, this adds steps, roof tower and flags.
function townHall(b, ring, faces, out) {
  const f = frames(ring).filter((_, i) => faces[i] === 2).sort((a, c) => c.w - a.w)[0], st = out.get("stone"), pale = [0.74, 0.71, 0.66], c = (f.w * 2.5) / 7
  for (let k = 0; k < 6; k++) {
    const r = 6.2 - k * 0.42, y0 = k * 0.0, y1 = 0.13 + k * 0.13, n = 18, arc = []
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; arc.push([c + Math.cos(a) * r, Math.sin(a) * r * 0.52]) }
    for (let i = 0; i < n; i++) {
      const [a, e] = [arc[i], arc[i + 1]]
      st.quad(f.p(e[0], y0, e[1]), f.p(a[0], y0, a[1]), f.p(a[0], y1, a[1]), f.p(e[0], y1, e[1]), pale)
      st.tri(f.p(c, y1, 0), f.p(e[0], y1, e[1]), f.p(a[0], y1, a[1]), [0, 1, 0], [[0, 0], [1, 0], [1, 1]], shade(pale, 1.08))
    }
  }
  const p = f.p(f.w / 2, 0, -3.4), y = 14.2, sl = out.get("slate"), g = [0.62, 0.62, 0.66]
  const box = square(p[0], p[2], 3.4, Math.atan2(f.u[1], f.u[0]))
  frames(box).forEach((q) => { q.rect(out.get("plaster"), 0, q.w, y - 3, y, 0, rgb("#f1efe9")); sl.quad(q.p(-0.2, y, 0.25), q.p(q.w + 0.2, y, 0.25), q.p(q.w - 0.8, y + 3, -0.8), q.p(0.8, y + 3, -0.8), g); q.block(out.get("metal"), 0.7, q.w - 0.7, y + 3, y + 3.2, -0.8, -0.65, IRON); for (let u = 0.9; u < q.w - 0.8; u += 0.45) q.block(out.get("metal"), u, u + 0.04, y + 3.2, y + 3.75, -0.75, -0.71, IRON, false) })
  sl.quad([box[0][0], y + 3, box[0][1]], [box[1][0], y + 3, box[1][1]], [box[2][0], y + 3, box[2][1]], [box[3][0], y + 3, box[3][1]], g)
  out.get("copper").lathe(p[0], y + 3, p[2], [[0.7, 0], [0.7, 1.4], [0.95, 1.5], [0.6, 2.2], [0.1, 3.4]], 8, [0.2, 0.22, 0.22])
  // Slovak and city flags over the balcony.
  for (const [u, cols] of [[c - 0.8, [[0.92, 0.92, 0.92], [0.05, 0.13, 0.42], [0.66, 0.05, 0.07]]], [c + 0.8, [[0.92, 0.92, 0.92], [0.05, 0.22, 0.5], [0.7, 0.06, 0.08]]]]) {
    const a = f.p(u, 6.2, 0.95), e = f.p(u, 8.6, 1.9)
    out.get("metal").bar(a, e, 0.025, 0.02, 6, [0.8, 0.78, 0.72])
    cols.forEach((col, i) => { const P = (k, s) => { const q = f.p(u + s * 0.12 + Math.sin(k * 2 + s * 3) * 0.05, 8.6 - i * 0.02 - k * 1.7, 1.9 - s * 0.95 + (i + 0) * 0); return q }; const w0 = i / 3, w1 = (i + 1) / 3; for (let k = 0; k < 4; k++) out.get("cloth").quad(P((k + 1) / 4, w0), P((k + 1) / 4, w1), P(k / 4, w1), P(k / 4, w0), col) })
  }
  return false
}
export const landmarks = { 141: cathedral, 143: lutheran, "1A": stJohn, 73: townHall }
