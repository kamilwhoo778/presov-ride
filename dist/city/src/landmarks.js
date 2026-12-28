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
    if (h.open) { pierced(f, m, u, end, 0, H, o, h.depth, col, h.reveal || SAND); u = end; return }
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

// The co-cathedral. Sizes on the south side and the tower were measured on a photograph whose viewpoint was worked out
// from the surveyed outline (about 15 cm on the wall); the roof planes follow the aerial picture.
const WARM = rgb("#f2cd98"), ASHLAR = rgb("#e2ab68"), LEDGE = rgb("#8d8375"), BROWN = rgb("#6a5140"), SEAM = [0.33, 0.45, 0.38], RUST = [0.27, 0.12, 0.075]
// Buttress: ashlar front, plastered cheeks with toothed corners, two set-backs and one long sloping cap.
function pier(out, p, n, w, d, H, opt = {}) {
  const l = Math.hypot(...n), nx = n[0] / l, nz = n[1] / l, f = new Frame([p[0] - (nz * w) / 2, p[1] + (nx * w) / 2], [p[0] + (nz * w) / 2, p[1] - (nx * w) / 2])
  const s = out.get("stone"), m = out.get("plaster"), sheet = out.get("sheet"), front = H - (opt.cap || 1.4), steps = [[0, 1.15, d + 0.16], [1.15, H * 0.31, d], [H * 0.31, H * 0.51, d - 0.12], [H * 0.51, front, d - 0.24]], full = opt.full
  steps.forEach(([v0, v1, e], k) => {
    const x = k ? 0 : 0.12
    if (!k || full) f.block(s, -x, w + x, v0, v1, 0, e, k ? ASHLAR : shade(ASHLAR, 0.94), false)
    else {
      f.block(m, 0, w, v0, v1, 0, e - 0.02, WARM, false)
      f.rect(s, 0, w, v0, v1, e, ASHLAR)
      for (let v = v0, i = 0; v < v1 - 0.2; v += 0.42, i++) { const q = i % 2 ? 0.22 : 0.4, t = shade(ASHLAR, 0.88 + ((i * 5 + k) % 4) * 0.06), h = Math.min(0.42, v1 - v); f.block(s, -0.012, w + 0.012, v, v + h, e - q, e + 0.004, t, false) }
    }
    if (k) f.block(s, -0.07, w + 0.07, v1 - 0.09, v1 + 0.04, 0, e + 0.09, shade(ASHLAR, 0.78))
  })
  const e = d - 0.14, a = [f.p(-0.08, front, e), f.p(w + 0.08, front, e), f.p(w + 0.08, H, 0), f.p(-0.08, H, 0)]
  sheet.quad(...a, LEDGE)
  for (const [k, u] of [[0, -0.02], [1, w + 0.02]]) { const t = [f.p(u, front, e - 0.02), f.p(u, H, 0), f.p(u, front, 0)], g = k ? 1 : -1; m.tri(...(k ? [t[0], t[2], t[1]] : t), [f.u[0] * g, 0, f.u[1] * g], [[0, 0], [1, 1], [1, 0]], WARM) }
  return f
}
// One roof plane between an edge of the eaves and an edge above it, with its overhang.
function plane(out, a, b, B, A, e0, material = "tiles", tint = [1, 0.8, 0.66], over = 0.45) {
  const m = out.get(material), f = new Frame(a, b), run = Math.max(0.5, ((A[0] - a[0]) * -f.n[0] + (A[2] - a[1]) * -f.n[1])), k = ((A[1] - e0) / run) * over
  const p = f.p(-0.12, e0 - k, over), q = f.p(f.w + 0.12, e0 - k, over), uv = (t) => [(t[0] - p[0]) * f.u[0] + (t[2] - p[2]) * f.u[1], Math.hypot(t[1] - p[1], (t[0] - p[0]) * f.n[0] + (t[2] - p[2]) * f.n[1])]
  const face = (x, y, z) => { let n = normalOf(x, y, z); if (!n) return; if (n[1] < 0) { [y, z] = [z, y]; n = n.map((v) => -v) } m.tri(x, y, z, n, [uv(x), uv(y), uv(z)], tint) }
  face(p, q, B); if (A !== B) face(p, B, A)
}
function deck(out, col, ...pts) { const m = out.get("sheet"); for (let i = 1; i < pts.length - 1; i++) { let [a, b, c] = [pts[0], pts[i], pts[i + 1]], n = normalOf(a, b, c); if (!n) continue; if (n[1] < 0) { [b, c] = [c, b]; n = n.map((v) => -v) } m.tri(a, b, c, n, [a, b, c].map((p) => [p[0], p[2]]), col) } }
function cathedral(b, ring, faces, out) {
  const H = 18.05, col = WARM, tilt = -0.066, tile = [1, 0.8, 0.66], m = out.get("plaster"), st = out.get("stone"), c2 = out.get("copper")
  const body = [[1.9, 16], [2.9, 25.2], [4.7, 43], [43.6, 40.2], [46.9, 35.3], [48.1, 28.1], [47.9, 24], [44.9, 19.4], [41.2, 16.3], [37.6, 14.3]]
  const win = (c, w, v0, v1) => ({ c, w, v0, v1, arch: "gothic", depth: 0.75, trim: ASHLAR, style: "none", reveal: ASHLAR })
  const holes = [[], [], [win(6.93, 1.7, 4.3, 14.65), { c: 14.22, w: 3, v0: 0, v1: 5.2, arch: 0.6, depth: 0.7, open: true }, win(20.2, 1.7, 3.88, 15.1), win(27.13, 1.66, 3.83, 14.53), win(34.9, 2.52, 3.71, 13.94)], [win(2.9, 2.2, 3.8, 14.2)], [win(3.6, 2.5, 3.8, 14.2)], [], [win(2.8, 2.2, 3.8, 14.2)], [], [], [win(5.5, 2.2, 6, 14.4), win(14.8, 2.5, 3.8, 14.4), win(22.1, 2.5, 8, 14.4), win(29, 2.5, 3.8, 14.4)]]
  // The same windows light the nave: middle, size and the direction the light goes.
  b.windows = []; b.high = 18
  frames(body).forEach((f, i) => { for (const o of holes[i]) if (!o.open) { const p = f.p(o.c, 0); b.windows.push({ x: p[0], z: p[2], w: o.w, v0: o.v0, v1: o.v1, n: [-f.n[0], 0, -f.n[1]], sun: f.n[0] * -0.82 + f.n[1] * 0.57 > 0.3 }) } })
  frames(body).forEach((f, i) => {
    wall(f, out, H, holes[i], col, { cornice: true })
    // The porch opens into the nave: neither wall nor plinth may close the way.
    for (const [a, c] of i === 2 ? [[0, 12.4], [15.6, f.w]] : [[0, f.w]]) f.block(st, a, c, 0, 1.05, 0, 0.12, ASHLAR)
    for (const o of holes[i]) if (!o.open) f.block(st, o.c - o.w / 2 - 0.3, o.c + o.w / 2 + 0.3, o.v0 - 0.24, o.v0 - 0.04, 0, 0.16, shade(ASHLAR, 0.7))
  })
  // Roof: steep tiles below, a shallow copper deck on top, two hips over the choir with a valley between them.
  const SW = [4.7, 25.6, 34.9], SE = [38.6, 25.6, 32.4], NW = [4.7, 25.6, 27.6], NE = [42.4, 26.2, 26.7], N9 = [38.4, 25.7, 26.5], V = [41.4, 24.6, 29.8], R0 = [4.7, 26.3, 31.4], R1 = [38.4, 26.3, 29.5], v = [47.5, 31.7]
  const E = body.map((p, i) => [p, [NW, NW, SW, SE, SE, NE, NE, NE, NE, N9][i]])
  E.forEach(([a, A], i) => { const [c, C] = E[(i + 1) % 10]; if (i === 4) { plane(out, a, v, V, SE, H, "tiles", tile); plane(out, v, c, NE, V, H, "tiles", tile) } else if (i !== 0 && i !== 1) plane(out, a, c, C, A, H, "tiles", tile) })
  deck(out, SEAM, SW, SE, R1, R0); deck(out, shade(SEAM, 0.85), R0, R1, NE, N9, NW); deck(out, SEAM, SE, V, R1); deck(out, SEAM, R1, V, NE)
  for (const [a, c] of [[SW, SE], [SE, [43.6, H, 40.2]], [SE, [46.9, H, 35.3]], [NE, [48.1, H, 28.1]], [NE, [47.9, H, 24]], [NE, [44.9, H, 19.4]], [NE, [41.2, H, 16.3]], [NE, N9], [N9, NW]]) out.get("tiles").bar([a[0], a[1] + 0.05, a[2]], [c[0], c[1] + 0.05, c[2]], 0.13, 0.13, 6, shade(tile, 0.85))
  // West gable stands behind the tower; its coping climbs above the tiles.
  const west = new Frame([1.9, 16], [4.7, 43]), at = (z, y, d) => { const u = (z - 16) / (43 - 16) * west.w; return west.p(u, y, d) }
  west.fan(m, [[0, H], [west.w, H], [west.w * 0.7, 25.8], [west.w * 0.43, 25.8]], 0.05, col)
  for (const [z0, z1] of [[43.2, 34.8], [15.8, 27.8]]) {
    const y0 = H + 1.3, y1 = 26.9, q = (z, y, d) => at(z, y, d), n = z0 > z1 ? 1 : -1
    for (const [mat, c, lo, hi, d0, d1] of [[m, col, -1.7, 0, -0.45, 0.12], [out.get("sheet"), LEDGE, 0, 0.09, -0.55, 0.22]]) {
      const P = [q(z0, y0 + lo, d1), q(z1, y1 + lo, d1), q(z1, y1 + hi, d1), q(z0, y0 + hi, d1)], Q = [q(z0, y0 + lo, d0), q(z1, y1 + lo, d0), q(z1, y1 + hi, d0), q(z0, y0 + hi, d0)], quad = (a, b2, c3, d4) => { const g = normalOf(a, b2, c3); if (g) mat.quad(a, b2, c3, d4, c) }
      if (n > 0) { quad(P[1], P[0], P[3], P[2]); quad(Q[0], Q[1], Q[2], Q[3]); quad(P[3], Q[3], Q[2], P[2]); quad(P[0], Q[0], Q[3], P[3]) } else { quad(P[0], P[1], P[2], P[3]); quad(Q[1], Q[0], Q[3], Q[2]); quad(Q[3], P[3], P[2], Q[2]); quad(Q[0], P[0], P[3], Q[3]) }
    }
    const e = q(z0, 0, -0.15); st.box(e[0] - 0.42, H - 0.2, e[2] - 0.42, e[0] + 0.42, y0 + 0.4, e[2] + 0.42, shade(ASHLAR, 1.1)); st.lathe(e[0], y0 + 0.4, e[2], [[0.5, 0], [0.5, 0.14], [0.2, 0.5], [0.24, 0.72], [0, 1]], 8, shade(ASHLAR, 0.9))
  }
  const S = new Frame(body[2], body[3]), on = (u) => { const p = S.p(u, 0, -0.05); return [p[0], p[2]] }
  for (const [p, n, w, d, h] of [
    [[4.6, 42.8], [-0.7, 0.75], 1.1, 2.1, 15.4], [on(3.75), [0.07, 1], 0.95, 1.7, 16], [on(24.28), [0.07, 1], 0.9, 1.5, 16.7], [on(30.1), [0.07, 1], 0.95, 1.5, 16.6], [[43.6, 40.2], [0.45, 1], 1.2, 3.2, 16.9], [[46.9, 35.3], [1, 0.3], 1.15, 1.7, 16.7], [[48.1, 28.1], [1, 0.4], 1.15, 2.2, 16.7], [[47.9, 24], [1, -0.3], 1.15, 2, 16.7], [[44.9, 19.4], [0.8, -0.7], 1.1, 1.4, 16.7], [[37.8, 14.4], [0.5, -1], 1.1, 1.5, 16.7],
    [[34.05, 14.2], [-0.06, -1], 1.1, 1.4, 16.7], [[26.5, 14.6], [-0.06, -1], 1.1, 1.7, 16.7], [[19.2, 14.9], [-0.06, -1], 1.1, 1.8, 16.7], [[12, 15.2], [-0.06, -1], 1.1, 1.6, 16.7], [[5, 15.7], [-0.06, -1], 1.1, 1.6, 16.7]]) pier(out, p, n, w, d, h, { cap: w > 1 ? 1.8 : 1.35 })
  // South porch chapel with the main portal, all in ashlar below its great window; the round stair turret beside it.
  const porch = [[14.5, 42.3], [15.3, 48], [22.6, 47.4], [22.2, 41.8]], pf = frames(porch), PH = 18.3
  wall(pf[0], out, PH, [], col, { cornice: true }); wall(pf[2], out, PH, [], col, { cornice: true })
  for (const k of [0, 2]) pf[k].block(st, 0, pf[k].w, 0, 1.05, 0, 0.12, ASHLAR)
  const s = pf[1], cu = 3.66, white = rgb("#efe2c6"), portal = { u0: cu - 0.95, u1: cu + 0.95, v0: 0.3, v1: 3.4, arch: 0.95 }, big = { u0: cu - 1.44, u1: cu + 1.44, v0: 8.55, v1: 15.75, arch: "gothic" }
  pierced(s, st, 0, s.w, 0, 8, portal, 0.7, ASHLAR, SAND)
  // The leaves stand open: people come and go all day.
  for (const [u, k] of [[cu - 0.95, 1], [cu + 0.95, -1]]) { const l = new Frame([s.p(u, 0, -0.62)[0], s.p(u, 0, -0.62)[2]], [s.p(u + k * 0.1, 0, -1.56)[0], s.p(u + k * 0.1, 0, -1.56)[2]]), w = out.get("wood"), c = [0.2, 0.12, 0.075]; for (const [a, d] of [[l, 0.03], [new Frame([l.p(l.w, 0)[0], l.p(l.w, 0)[2]], l.a), 0.03]]) { a.block(w, 0, a.w, 0.32, 2.7, -d, d, c); for (const [v0, v1] of [[0.45, 1.1], [1.25, 1.9], [2.02, 2.58]]) a.block(w, 0.1, a.w - 0.1, v0, v1, d, d + 0.03, shade(c, 0.85)) } }
  const topw = pierced(s, m, 0, s.w, 8, PH, big, 0.8, col, white); tracery(s, out, big, topw, -0.7); surround(s, m, big, topw, white, "none", false)
  s.block(st, cu - 1.95, cu + 1.95, 8.12, 8.42, 0, 0.22, shade(ASHLAR, 0.85)); s.block(st, 0.6, s.w - 0.6, 7.9, 8.06, 0, 0.14, shade(ASHLAR, 0.8))
  // Portal: five receding orders, columns with capitals below and round mouldings above.
  for (let k = 0; k < 5; k++) {
    const r = 0.95 + 0.13 + k * 0.27, d = 0.05 + k * 0.045, y = 2.55, t = shade(ASHLAR, 1.12 - k * 0.05)
    for (let i = 0; i < 20; i++) { const a = Math.PI * (i / 20), c = Math.PI * ((i + 1) / 20), p = (q) => s.p(cu + Math.cos(q) * r, y + 0.15 + Math.sin(q) * (r + 0.12 - k * 0.02), d); st.bar(p(a), p(c), 0.115, 0.115, 6, t) }
    for (const e of [-1, 1]) { const x = cu + e * r, p = s.p(x, 0, d); st.lathe(p[0], 0.3, p[2], [[0.15, 0], [0.15, 0.35], [0.1, 0.45], [0.1, 1.95], [0.16, 2.25], [0.16, 2.4]], 8, t) }
  }
  s.block(st, cu - 2.35, cu + 2.35, 2.62, 2.74, 0, 0.26, shade(ASHLAR, 0.9))
  for (const [a, c] of [[0.2, 0.3], [0, 0.6]]) s.block(st, cu - 1.9 - c, cu + 1.9 + c, a ? 0.15 : 0, a ? 0.3 : 0.15, 0, a ? 0.7 : 1.1, SAND)
  // Paired corner buttresses, ashlar throughout, with slim panelled shafts, crockets and gablets.
  for (const [p, n, w, d] of [[[16.3, 48], [0.06, 1], 0.95, 1.35], [[15.25, 47.95], [-1, 0.06], 0.9, 1], [[21.85, 47.5], [0.06, 1], 0.95, 1.25], [[22.55, 47], [1, -0.06], 0.95, 0.9]]) {
    const f = pier(out, p, n, w, d, 17.4, { full: true, cap: 0.5 })
    for (const u of [0.1, w - 0.1]) { const e = d - 0.2; st.bar(f.p(u, 8.9, e), f.p(u, 16.6, e), 0.06, 0.06, 5, shade(ASHLAR, 1.1)); for (let v = 9.4; v < 16.4; v += 0.62) st.box(...[f.p(u, v, e + 0.06)].flatMap((q) => [q[0] - 0.07, v, q[2] - 0.07, q[0] + 0.07, v + 0.16, q[2] + 0.07]), shade(ASHLAR, 1.12)) }
    f.prism(st, [[0.1, 8.75], [w - 0.1, 8.75], [w / 2, 9.75]], d - 0.24, d - 0.1, shade(ASHLAR, 1.12)); for (const [v0, v1] of [[5.6, 8.6], [10, 16.2]]) f.block(st, w / 2 - 0.17, w / 2 + 0.17, v0, v1, 0, d - 0.17, shade(ASHLAR, 0.86))
  }
  const AP = [18.5, 21.4, 44.3], RR = [17.9, 21.4, 39.6]
  plane(out, porch[1], porch[2], AP, AP, PH, "tiles", tile, 0.35); plane(out, porch[0], porch[1], AP, RR, PH, "tiles", tile, 0.35); plane(out, porch[2], porch[3], RR, AP, PH, "tiles", tile, 0.35)
  for (const c of [[15.3, 48], [22.6, 47.4]]) out.get("tiles").bar([AP[0], AP[1] + 0.05, AP[2]], [c[0], PH, c[1]], 0.12, 0.12, 6, tile); out.get("tiles").bar(AP, RR, 0.13, 0.13, 6, tile)
  c2.lathe(AP[0], AP[1], AP[2], [[0.06, 0], [0.06, 0.45], [0.22, 0.6], [0.22, 0.8], [0, 0.98]], 10, [0.16, 0.15, 0.13])
  m.lathe(22.9, 0, 43.1, [[1.45, 0], [1.4, 8.8], [1.4, 17.3], [1.58, 17.55], [1.58, 17.95]], 24, col); st.lathe(22.9, 0, 43.1, [[1.58, 0], [1.58, 1.05], [1.45, 1.12]], 24, ASHLAR); st.lathe(22.9, 8.85, 43.1, [[1.4, 0], [1.52, 0.06], [1.52, 0.16], [1.4, 0.24]], 24, shade(ASHLAR, 0.8)); out.get("sheet").lathe(22.9, 17.95, 43.1, [[1.7, 0], [0, 0.95]], 20, LEDGE)
  { const f = new Frame([22.3, 44.44], [24.1, 43.95]); for (const y of [2, 4.8, 7.6, 10.4, 13, 15.6]) { f.block(out.get("paint"), 0.8, 1.12, y, y + 0.72, -0.2, 0.055, [0.05, 0.045, 0.04]); f.block(st, 0.7, 1.22, y - 0.1, y, -0.2, 0.09, ASHLAR) } }
  // Sanctus turret on the deck above the choir: eight dark sides, louvred openings under little gables, a needle roof.
  const lead = [0.14, 0.135, 0.12], tx0 = 39, tz0 = 27.6
  c2.lathe(tx0, 25.4, tz0, [[1.15, 0], [1.05, 0.9], [0.98, 1], [0.98, 3.1], [1.25, 3.2]], 8, lead); c2.lathe(tx0, 28.55, tz0, [[1.28, 0], [0.8, 0.9], [0.34, 2.4], [0.06, 3.7], [0.05, 4.3]], 8, shade(lead, 1.3)); cross(out, tx0, 32.6, tz0, 0.5)
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 6.2832, n = [Math.cos(a), -Math.sin(a)], c = [tx0 + n[0] * 0.905, tz0 + n[1] * 0.905], f = new Frame([c[0] - n[1] * -0.36, c[1] + n[0] * -0.36], [c[0] + n[1] * -0.36, c[1] - n[0] * -0.36]); if (f.n[0] * n[0] + f.n[1] * n[1] < 0) continue; f.fan(out.get("paint"), [[0.14, 26.7], [0.58, 26.7], [0.58, 28], [0.36, 28.4], [0.14, 28]], 0.02, [0.03, 0.028, 0.025]); f.prism(c2, [[-0.04, 28.35], [0.76, 28.35], [0.36, 29.25]], 0, 0.36, shade(lead, 1.1)) }

  // Tower
  const tx = 2.6, tz = 30.3, h = 4.8, sides = frames(square(tx, tz, h, tilt)), base = 39.85, EAVES = 43.75, old = BROWN
  sides.forEach((f, i) => {
    // The nave begins inside the tower's footprint: below its roof nothing of the tower may stand in the church.
    const inner = f.n[0] > 0.7 ? 1 : f.n[0] < -0.7 ? 0 : f.u[0] > 0 ? 3 : 2, cut0 = inner === 2 ? 5.4 : 0, cut1 = inner === 3 ? f.w - 5.4 : f.w
    const slit = (v0, v1, w) => ({ u0: h - w / 2, u1: h + w / 2, v0, v1, arch: "gothic", tr: w > 1 })
    const parts = [[0, 17, i === 0 ? { u0: h - 1.3, u1: h + 1.3, v0: 0.2, v1: 5, arch: "gothic", d: 1 } : null], [17, 22.55, null], [22.55, 28.35, slit(23.1, 26.7, 1.35)], [28.35, 33.9, slit(29.5, 32.9, 1.1)], [33.9, base, null]]
    for (const [v0, v1, o] of parts) {
      if (v0 < 12 && inner === 1) continue
      if (v0 < 12 && inner > 1) { f.rect(m, cut0, cut1, v0, v1, 0, col); continue }
      if (!o) f.rect(m, 0, f.w, v0, v1, 0, col)
      else {
        const t = pierced(f, m, 0, f.w, v0, v1, o, 0.9, col, ASHLAR)
        if (o.d) door(f, out, o, t, -0.7, [0.24, 0.14, 0.08], () => 0.5)
        else { f.fan(out.get("paint"), [[o.u0, o.v0], [o.u1, o.v0], ...t.slice().reverse()], -0.8, [0.05, 0.045, 0.04]); surround(f, m, o, t, ASHLAR, "none", false); f.block(st, o.u0 - 0.2, o.u1 + 0.2, o.v0 - 0.18, o.v0, 0, 0.16, shade(ASHLAR, 0.8))
          const lo = t[0][1], c = shade(ASHLAR, 0.95), w = o.u1 - o.u0; f.block(st, h - 0.06, h + 0.06, o.v0, lo, -0.6, -0.42, c); for (const e of [0, 1]) { const arc = outline(o.u0 + (e * w) / 2, o.u0 + ((e + 1) * w) / 2, lo + 0.45, "gothic"); for (let q = 0; q < arc.length - 1; q++) st.bar(f.p(...arc[q], -0.5), f.p(...arc[q + 1], -0.5), 0.055, 0.055, 5, c) } for (let q = 0; q < 10; q++) { const p = (x) => f.p(h + Math.cos(x * 0.6283) * w * 0.17, lo + 0.62 + Math.sin(x * 0.6283) * w * 0.17, -0.5); st.bar(p(q), p(q + 1), 0.05, 0.05, 5, c) } }
      }
      if (v0) f.block(st, -0.06, f.w + 0.06, v0 - 0.12, v0 + 0.12, 0, 0.2, shade(ASHLAR, 0.62))
    }
    // Carved frieze under the second string course.
    f.block(m, 0, f.w, 27.85, 28.2, 0, 0.1, shade(col, 1.02)); for (let u = 0.25; u < f.w - 0.2; u += 0.42) { const p = [f.p(u, 27.92, 0.12), f.p(u + 0.2, 28.13, 0.12), f.p(u + 0.4, 27.92, 0.12)]; m.bar(p[0], p[1], 0.03, 0.03, 4, shade(col, 0.86)); m.bar(p[1], p[2], 0.03, 0.03, 4, shade(col, 0.86)) }
    f.block(st, -0.06, f.w + 0.06, 27.7, 27.85, 0, 0.16, shade(ASHLAR, 0.62))
    // A pair of small windows beside the clock.
    for (const e of [-1.95, 1.95]) { const o = outline(h + e - 0.24, h + e + 0.24, 36.3, 0.95); f.fan(out.get("paint"), [[h + e - 0.24, 35], [h + e + 0.24, 35], ...o.slice().reverse()], 0.03, [0.045, 0.04, 0.035]); f.block(st, h + e - 0.36, h + e + 0.36, 34.85, 35, 0, 0.12, shade(ASHLAR, 0.7)); for (let k = 0; k < o.length - 1; k++) st.bar(f.p(...o[k], 0.04), f.p(...o[k + 1], 0.04), 0.06, 0.06, 4, ASHLAR); for (const x of [-0.27, 0.27]) f.block(st, h + e + x - 0.05, h + e + x + 0.05, 35, 36.08, 0, 0.07, ASHLAR) }
    // Clock: gilded numerals and hands on a pale painted face in a square frame.
    const Y = 37.5, R = 1.3, gold = out.get("gold"), paint = out.get("paint"), G = [0.8, 0.58, 0.22]
    f.rect(m, h - 1.36, h + 1.36, Y - 1.36, Y + 1.36, 0.02, shade(col, 0.94)); for (const [a, b2, c, d] of [[-1.4, 1.4, -1.4, -1.34], [-1.4, 1.4, 1.34, 1.4], [-1.4, -1.34, -1.4, 1.4], [1.34, 1.4, -1.4, 1.4]]) f.block(paint, h + a, h + b2, Y + c, Y + d, 0, 0.05, [0.35, 0.22, 0.15])
    disc(f, paint, h, Y, R, 0.04, [0.3, 0.2, 0.14], 40); disc(f, paint, h, Y, R - 0.06, 0.05, [0.86, 0.76, 0.6], 40); disc(f, paint, h, Y, R * 0.54, 0.055, [0.3, 0.2, 0.14], 32); disc(f, paint, h, Y, R * 0.5, 0.06, [0.62, 0.5, 0.38], 32)
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832, x = Math.sin(a), y = Math.cos(a), bars = [1, 1, 2, 3, 2, 1, 2, 3, 3, 2, 1, 2][k]; for (let q = 0; q < bars; q++) { const o = (q - (bars - 1) / 2) * 0.1; paint.bar(f.p(h + x * 0.78 + y * o, Y + y * 0.78 - x * o, 0.06), f.p(h + x * 1.1 + y * o, Y + y * 1.1 - x * o, 0.06), 0.022, 0.022, 4, DARK) } }
    const hand = (a, l, w) => { const x = Math.sin(a), y = Math.cos(a); f.fan(gold, [[h - y * w - x * 0.2, Y + x * w - y * 0.2], [h + y * w - x * 0.2, Y - x * w - y * 0.2], [h + x * l, Y + y * l]], 0.13, G) }
    hand(((4 + 40 / 60) / 12) * 6.2832, 0.72, 0.09); hand((40 / 60) * 6.2832, 1.08, 0.065)
    // Below the gallery the brown stone runs down in steps at the corners.
    for (let k = 0; k < 5; k++) for (const e of [0, 1]) { const q = 2.6 - k * 0.45 - (k % 2) * 0.2, v = 38.35 - k * 0.5; f.block(st, e ? f.w - q : -0.02, e ? f.w + 0.02 : q, v, v + 0.5, 0, 0.03, shade(old, 0.95 + (k % 3) * 0.08), false) }
    // Gallery between the corner turrets: corbels, traceried parapet, two columns, a painted wall behind.
    const u0 = 2.05, u1 = f.w - 2.05, w = u1 - u0, D = 0.95
    for (let u = u0 - 0.1; u < u1; u += 0.62) { f.prism(st, [[u, base - 0.95], [u + 0.3, base - 0.95], [u + 0.3, base - 0.2], [u, base - 0.2]], 0, 0.45, shade(old, 0.9)); f.block(st, u, u + 0.3, base - 0.5, base - 0.1, 0.4, D - 0.05, old) }
    f.block(st, 0, f.w, base - 0.22, base + 0.12, 0, D + 0.1, shade(old, 1.15))
    f.block(st, u0, u1, base + 0.92, base + 1.08, D - 0.22, D + 0.06, shade(old, 1.25))
    for (let k = 0; k < 6; k++) { const a = u0 + (k * w) / 6, r = w / 12; f.block(st, a - 0.06, a + 0.06, base + 0.1, base + 0.95, D - 0.16, D, old); for (let q = 0; q < 12; q++) { const p = (x) => f.p(a + r + Math.cos(x * 0.5236) * (r - 0.12), base + 0.52 + Math.sin(x * 0.5236) * 0.33, D - 0.08); st.bar(p(q), p(q + 1), 0.045, 0.045, 4, shade(old, 1.2)) } st.bar(f.p(a + 0.1, base + 0.15, D - 0.08), f.p(a + 2 * r - 0.1, base + 0.9, D - 0.08), 0.035, 0.035, 4, old) }
    f.block(st, u0, u1, base + 0.1, base + 0.95, D - 0.24, D - 0.18, [0.16, 0.11, 0.08])
    for (const k of [1, 2]) { const p = f.p(u0 + (k * w) / 3, 0, D - 0.12); st.lathe(p[0], base + 1.05, p[2], [[0.24, 0], [0.17, 0.16], [0.15, 1.65], [0.3, 1.95], [0.3, 2.15]], 8, shade(old, 1.2)) }
    f.rect(m, 0, f.w, base, EAVES, 0, shade(col, 0.72))
    for (const e of [-1.5, 1.5]) { f.block(out.get("paint"), h + e - 0.36, h + e + 0.36, base + 1.3, base + 2.35, 0, 0.03, [0.05, 0.045, 0.04]); for (const x of [-0.42, 0.36]) f.block(st, h + e + x, h + e + x + 0.08, base + 1.2, base + 2.45, 0, 0.08, old) }
    f.block(st, u0 - 0.1, u1 + 0.1, base + 3.15, EAVES, D - 0.35, D + 0.05, old); f.block(st, u0 - 0.1, u1 + 0.1, base + 3.55, EAVES + 0.05, 0, D + 0.22, shade(old, 0.85))
    // Dormer gable at the foot of the spire.
    f.prism(c2, [[h - 1.3, EAVES + 0.4], [h + 1.3, EAVES + 0.4], [h, EAVES + 4.4]], -2.6, -0.9, shade(SEAM, 0.8)); f.fan(out.get("paint"), [[h - 0.35, EAVES + 1], [h + 0.35, EAVES + 1], [h + 0.35, EAVES + 2.1], [h, EAVES + 2.6], [h - 0.35, EAVES + 2.1]], -0.88, [0.04, 0.04, 0.035])
    for (const e of [-1.36, 1.36]) c2.bar(f.p(h + e, EAVES + 0.35, -0.82), f.p(h, EAVES + 4.6, -0.82), 0.09, 0.09, 5, shade(SEAM, 0.6))
  })
  // Corner turrets on stepped corbels; copper caps with a ball and vane, and the long iron spouts.
  for (const p of square(tx, tz, h + 0.15, tilt)) {
    st.lathe(p[0], base, p[1], [[0.25, -1.75], [0.6, -1.4], [0.75, -1], [1.1, -0.65], [1.25, -0.2], [1.38, -0.15], [1.38, 0.12], [1.25, 0.18], [1.25, 0.9], [1.36, 0.98], [1.36, 1.12], [1.22, 1.18], [1.22, 3.3], [1.4, 3.5], [1.4, 3.75]], 8, [shade(old, 0.9), old, shade(old, 0.85), old, shade(old, 1.1), old], 0.3927 - tilt)
    for (let i = 0; i < 8; i++) { const a = i * 0.7854 - tilt, n = [Math.cos(a + 0.7854), -Math.sin(a + 0.7854)]; if ((p[0] - tx) * n[0] + (p[1] - tz) * n[1] < 0.5) continue; const c = [p[0] + n[0] * 1.13, p[1] + n[1] * 1.13], f = new Frame([c[0] + n[1] * 0.4, c[1] - n[0] * 0.4], [c[0] - n[1] * 0.4, c[1] + n[0] * 0.4]), g = f.n[0] * n[0] + f.n[1] * n[1] > 0 ? f : new Frame(f.b || [c[0] - n[1] * 0.4, c[1] + n[0] * 0.4], f.a); g.block(out.get("paint"), 0.18, 0.62, base + 1.45, base + 2.9, 0, 0.03, [0.05, 0.05, 0.05]); for (const x of [0.08, 0.62]) g.block(st, x, x + 0.1, base + 1.3, base + 3.1, 0, 0.1, shade(old, 1.2)) }
    c2.lathe(p[0], base + 3.75, p[1], [[1.62, 0], [1.2, 0.45], [0.95, 1.3], [0.45, 4.4], [0.09, 6.6], [0.05, 7.4]], 8, [shade(SEAM, 0.95), shade(SEAM, 1.05), SEAM, shade(SEAM, 0.9)], 0.3927 - tilt); c2.lathe(p[0], base + 11, p[1], [[0, 0], [0.17, 0.12], [0.17, 0.26], [0.03, 0.4], [0.02, 1.7]], 8, [0.07, 0.07, 0.07])
    const l = Math.hypot(p[0] - tx, p[1] - tz), n = [(p[0] - tx) / l, (p[1] - tz) / l]; for (const y of [3.4]) { out.get("metal").bar([p[0] + n[0] * 1.2, base + y, p[1] + n[1] * 1.2], [p[0] + n[0] * 3, base + y + 0.25, p[1] + n[1] * 3], 0.07, 0.05, 6, IRON); out.get("metal").bar([p[0] + n[0] * 1.2, base + y - 0.7, p[1] + n[1] * 1.2], [p[0] + n[0] * 2.3, base + y + 0.12, p[1] + n[1] * 2.3], 0.025, 0.025, 4, IRON) }
  }
  // Main spire: green copper below, old brown sheet above.
  deck(out, shade(SEAM, 0.8), ...square(tx, tz, h + 1.1, tilt).map((p) => [p[0], EAVES + 0.08, p[1]])); const sp = 0.3927 - tilt, dull = [0.2, 0.17, 0.135]
  c2.lathe(tx, EAVES + 0.05, tz, [[6.6, 0], [4.2, 0.9], [3.05, 2.2], [2.55, 4.5], [2.1, 8.4]], 8, [shade(SEAM, 0.75), shade(SEAM, 0.85), SEAM, shade(SEAM, 1.05)], sp); c2.lathe(tx, EAVES + 8.45, tz, [[2.1, 0], [1.66, 3.9], [0.95, 9.3], [0.34, 13.6], [0.13, 15.6], [0.09, 17.6]], 8, [shade(SEAM, 1), dull, shade(dull, 0.9), dull], sp)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + sp, p = (r, y) => [tx + Math.cos(a) * r, y, tz - Math.sin(a) * r]; c2.bar(p(3.05, EAVES + 2.25), p(2.1, EAVES + 8.45), 0.05, 0.05, 4, shade(SEAM, 0.7)); c2.bar(p(2.1, EAVES + 8.45), p(0.34, EAVES + 22.05), 0.05, 0.03, 4, shade(dull, 0.7)) }
  c2.lathe(tx, EAVES + 23.4, tz, [[0, 0], [0.38, 0.2], [0.42, 0.45], [0.38, 0.7], [0, 0.9]], 14, [0.1, 0.09, 0.08]); cross(out, tx, EAVES + 24, tz, 1.3)
  // Diagonal buttresses of the west front carry crocketed pinnacles.
  for (const [p, n] of [[[-2.05, 34.9], [-0.75, 0.65]], [[-2, 25.6], [-0.75, -0.65]]]) { pier(out, p, n, 1.05, 2.2, 19.3, { cap: 2.2 }); const l = Math.hypot(...n), x = p[0] + (n[0] / l) * 1.75, z = p[1] + (n[1] / l) * 1.75, g = shade(BROWN, 1.25); st.lathe(x, 16.5, z, [[0.42, 0], [0.42, 2.2], [0.55, 2.3], [0.34, 2.6], [0.06, 5]], 4, g, 0.785); for (let k = 0; k < 6; k++) for (let i = 0; i < 4; i++) { const a = i * 1.5708, r = 0.32 - k * 0.045; st.box(x + Math.cos(a) * r - 0.06, 19.3 + k * 0.36, z + Math.sin(a) * r - 0.06, x + Math.cos(a) * r + 0.06, 19.42 + k * 0.36, z + Math.sin(a) * r + 0.06, g) } st.lathe(x, 21.4, z, [[0.05, 0], [0.2, 0.15], [0.05, 0.3], [0, 0.5]], 6, g) }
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
