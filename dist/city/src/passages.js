// Ways through the houses of the main street, where the map has them: vaulted passages to the lanes and courtyards behind.
// [house, from, to, width, height of the crown, look]
import { Room } from "./rooms.js"
import { raised } from "./terrain.js"
import { pierced, outline, shade } from "./facade.js"
import { prepare } from "./florian.js"
import { raise, inside as within } from "./geometry.js"

const WAYS = [
  ["73", [18.2, 105.4], [-11.2, 116.3], 4.4, 3.9, "Floriánova", "hall"], ["", [-159.9, 191.2], [-184.1, 204.1], 4.3, 3.8, "Floriánova brána", "gate"], ["80", [103.8, 55], [91.3, 61.2], 3.6, 3.4, "Metodova"], ["64", [124.1, 142.7], [152.5, 129.6], 3.2, 3.45, "Pasáž Krámiky", "groin"],
  ["67", [48, 147.8], [28, 159.4], 2.4, 3], ["75", [-1.4, 76.3], [-25.1, 88.7], 2.6, 3.05], ["34", [220.3, 289.1], [199, 298.7], 2.6, 3.05], ["40", [181.5, 266], [205.5, 254.5], 2.6, 3.05],
  ["25", [160.7, 330.4], [179.5, 318.4], 2.6, 3.05], ["50", [156, 214.1], [177.4, 203.3], 2.6, 3.05], ["53", [91, 209.6], [64.8, 224.8], 2.6, 3.05], ["57", [79.1, 193.2], [56.5, 205.1], 2.6, 3.05],
  ["33", [136.9, 302.2], [157.9, 289.4], 2.6, 3.05], ["38", [212, 272.8], [190.7, 282.9], 2.6, 3.05], ["29", [170, 304.1], [152.1, 315.7], 2.6, 3.05], ["23", [176.1, 336.8], [190.3, 328.4], 5.4, 3.5, "Tkáčska", "wide"],
]
const ARCH = (q) => (q.look === "wide" || q.look === "hall" ? 0.97 : q.look === "gate" ? 0.9 : 0.8), BARE = new Set(["wide", "hall", "gate"])
// Open wells of the way through the town hall, metres from the street: sky instead of a vault.
export const WELLS = { hall: [[9, 16.8], [18.2, 25.4]] }
// Where the lines o metres beside the axis meet the outline: first and last crossing.
function cross(q, ring, o) {
  const x = q.a[0] - q.u[1] * o, z = q.a[1] + q.u[0] * o, t = []
  ring.forEach((p, i) => { const r = ring[(i + 1) % ring.length], ex = r[0] - p[0], ez = r[1] - p[1], d = q.u[0] * ez - q.u[1] * ex; if (Math.abs(d) < 1e-6) return; const s = ((p[0] - x) * ez - (p[1] - z) * ex) / d, k = ((p[0] - x) * q.u[1] - (p[1] - z) * q.u[0]) / d; if (k >= 0 && k <= 1 && s > -4 && s < q.l + 4) t.push(s) })
  return t.length > 1 ? [Math.min(...t), Math.max(...t)] : null
}
// A front that is drawn in two pieces gets its joint moved along the wall, so that the arch stands in one piece of it.
function straighten(q, ring) {
  const side = (p) => (p[1] - q.a[1]) * q.u[0] - (p[0] - q.a[0]) * q.u[1], along = (p) => (p[0] - q.a[0]) * q.u[0] + (p[1] - q.a[1]) * q.u[1], n = ring.length
  for (let i = 0; i < n; i++) {
    const p = ring[i], o = side(p), s = along(p); if (Math.abs(o) > q.w / 2 + 0.2 || s < -4 || s > q.l + 4) continue
    const e = [ring[(i + n - 1) % n], ring[(i + 1) % n]], d = e.map((r) => { const l = Math.hypot(r[0] - p[0], r[1] - p[1]); return [(r[0] - p[0]) / l, (r[1] - p[1]) / l, l] })
    if (d[0][0] * d[1][0] + d[0][1] * d[1][1] > -0.94) continue
    let best = null
    for (const v of d) for (const g of [-1, 1]) { const k = v[1] * q.u[0] - v[0] * q.u[1], t = (g * (q.w / 2 + 0.3) - o) / k; if (t > 0 && t < v[2] - 0.15 && (!best || t < best[0])) best = [t, v] }
    if (best) ring[i] = [p[0] + best[1][0] * best[0], p[1] + best[1][1] * best[0]]
  }
}
// Finds the houses, gives them their ways and returns one room for each of them.
// Hlavná 144: the map draws the terrace on columns as part of the house; one can walk under it.
function porches(city) {
  const b = (city.buildings || []).find((b) => b.id === 82142834); if (!b || b.porch) return
  b.porch = [b.r[3], b.r[4]]; b.r = b.r.filter((_, i) => i < 2 || i > 5); b.f = [0, 2, 1, 0, 1]
}
export function passages(city) {
  prepare(city); porches(city)
  const rooms = new Map()
  for (const [nr, a, c, w, h, name = "", look = ""] of WAYS) {
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]), u = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], q = { a, u, l, w, h, name, look }, mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
    const b = (city.buildings || []).find((b) => b.nr === nr && Math.hypot(b.r[0][0] - mid[0], b.r[0][1] - mid[1]) < (nr ? 60 : 24) && (nr || within(b.r, ...mid)) && cross(q, b.r, 0)); if (!b) continue
    // Beside a party wall the way moves inwards until its whole width lies in the house.
    const fits = (e) => { for (let t = 0.12; t < 0.89; t += 0.04) for (const o of [-1, 1]) { const k = e + o * (w / 2 + 0.12); if (!within(b.r, a[0] + u[0] * l * t - u[1] * k, a[1] + u[1] * l * t + u[0] * k)) return false } return true }
    for (let k = 0; k < 50; k++) { const e = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.1; if (fits(e)) { q.a = [a[0] - u[1] * e, a[1] + u[0] * e]; break } }
    straighten(q, b.r); q.left = cross(q, b.r, -w / 2); q.right = cross(q, b.r, w / 2); if (!q.left || !q.right) continue
    q.at = (s, o) => [q.a[0] + u[0] * s - u[1] * o, q.a[1] + u[1] * s + u[0] * o]
    const s0 = Math.min(q.left[0], q.right[0]) - 0.7, s1 = Math.max(q.left[1], q.right[1]) + 0.7
    q.ring = [q.at(s0, -w / 2), q.at(s1, -w / 2), q.at(s1, w / 2), q.at(s0, w / 2)]; q.y0 = raised(...q.at(s0 - 0.6, 0)); q.y1 = raised(...q.at(s1 + 0.6, 0)); q.s0 = s0; q.s1 = s1
    q.level = (x, z) => q.y0 + (q.y1 - q.y0) * Math.max(0, Math.min(1, ((x - q.a[0]) * u[0] + (z - q.a[1]) * u[1] - s0) / (s1 - s0)))
    ;(b.ways ??= []).push(q); b.hollow = true; rooms.set(b, b.ways)
  }
  return [...rooms].map(([b, ways]) => {
    const room = new Room({ id: "passage", shell: b.r, floors: [{ y: 0, plus: ways.map((q) => q.ring), ceiling: Math.min(...ways.map((q) => q.h)) - 0.15 }] })
    room.open = true; room.height = (x, z) => ways.map((q) => { const o = Math.abs((z - q.a[1]) * q.u[0] - (x - q.a[0]) * q.u[1]); return [o, q] }).sort((a, b) => a[0] - b[0])[0][1].level(x, z)
    return [room, b]
  })
}
// The opening a way cuts into one wall of its house, v being its threshold above the foot of the wall: { u0, u1, h, arch, q } or null.
export function opening(b, f, up = raise.y) {
  for (const q of b.ways || []) {
    const at = (o) => { const x = q.a[0] - q.u[1] * o, z = q.a[1] + q.u[0] * o, d = q.u[0] * f.u[1] - q.u[1] * f.u[0]; return Math.abs(d) < 0.3 ? null : { u: ((f.a[0] - x) * q.u[1] - (f.a[1] - z) * q.u[0]) / -d * -1, s: ((f.a[0] - x) * f.u[1] - (f.a[1] - z) * f.u[0]) / d } }
    const l = at(-q.w / 2), r = at(q.w / 2); if (!l || !r) continue
    const u0 = Math.min(l.u, r.u), u1 = Math.max(l.u, r.u), s = (l.s + r.s) / 2
    if (u1 < 0.3 || u0 > f.w - 0.3 || s < -4 || s > q.l + 4) continue
    return { u0: Math.max(0.12, u0), u1: Math.min(f.w - 0.12, u1), v: (s < q.l / 2 ? q.y0 : q.y1) - up, h: q.h, arch: ARCH(q), q }
  }
  return null
}
// Wall with the open arch in it from a to b up to height v1; stone frame, for the wide one a ring of rosettes.
export function archway(f, out, a, b, v1, o, col, trim) {
  const m = out.get("plaster"), st = out.get("stone"), top = pierced(f, m, a, b, Math.min(0, o.v), v1, { u0: o.u0, u1: o.u1, v0: o.v, v1: Math.min(o.v + o.h, v1 - 0.12), arch: o.arch }, 0.45, col, o.q.look === "hall" ? [0.98, 0.78, 0.46] : shade(trim, 0.9)), lo = top[0][1], mid = (o.u0 + o.u1) / 2, wide = o.q.look === "wide", t = wide ? 0.42 : 0.2
  for (const [x0, x1] of [[o.u0 - t, o.u0], [o.u1, o.u1 + t]]) if (x0 > -0.02 && x1 < f.w + 0.02) { f.block(m, x0, x1, o.v + 0.5, lo, 0, 0.05, trim); f.block(st, x0 - 0.02, x1 + 0.02, o.v, o.v + 0.5, 0, 0.09, shade(trim, 0.75)) }
  const grow = ([u, v]) => { const l = Math.hypot(u - mid, v - lo + 0.01) || 1; return [u + ((u - mid) / l) * t, v + (Math.max(0, v - lo) / l) * t] }
  for (let i = 0; i < top.length - 1; i++) { const [p, q] = [top[i], top[i + 1]], P = grow(p), Q = grow(q); if (Math.max(P[1], Q[1]) > v1) continue; m.quad(f.p(...p, 0.05), f.p(...q, 0.05), f.p(...Q, 0.05), f.p(...P, 0.05), trim); m.quad(f.p(...P, 0.05), f.p(...Q, 0.05), f.p(...Q, 0), f.p(...P, 0), shade(trim, 0.9)) }
  if (wide) for (let i = 0; i < 25; i++) { const w = (o.u1 - o.u0) / 2 + 0.21, g = (i / 24) * Math.PI, c = [mid - Math.cos(g) * w, lo + Math.sin(g) * (top[Math.floor(top.length / 2)][1] - lo + 0.21)]; if (c[1] + 0.15 > v1) continue; for (let k = 0; k < 6; k++) { const e = (k / 6) * 6.283; f.fan(m, [[c[0], c[1]], [c[0] + Math.cos(e - 0.4) * 0.15, c[1] + Math.sin(e - 0.4) * 0.15], [c[0] + Math.cos(e + 0.4) * 0.15, c[1] + Math.sin(e + 0.4) * 0.15]], 0.075, [0.72, 0.62, 0.68]) } }
}
// Paving, plastered walls, barrel vault with arches across it and lanterns.
export function inside(b, out, wall) {
  for (const q of b.ways || []) {
    if (q.look === "hall") wall = [0.98, 0.78, 0.46]
    const W = q.w / 2, arc = outline(-W, W, q.h, ARCH(q)), lo = arc[0][1], pale = BARE.has(q.look) && q.look !== "wide" ? wall.map((v) => Math.min(1, v * 1.04)) : wall.map((v) => v * 0.35 + 0.55), L = q.right[1] - q.right[0], n = Math.max(3, Math.round(L / 3.4))
    const S = (o, t) => { const k = (o + W) / q.w, s0 = q.left[0] + (q.right[0] - q.left[0]) * k, s1 = q.left[1] + (q.right[1] - q.left[1]) * k; return s0 + (s1 - s0) * t }, P = (o, t, y) => { const [x, z] = q.at(S(o, t), o); return [x, y, z] }, base = (t) => q.y0 + (q.y1 - q.y0) * t - raise.y, n3 = (o) => [q.u[1] * Math.sign(o), 0, -q.u[0] * Math.sign(o)]
    // Bays between the arches; the open wells keep their own.
    const s0 = S(0, 0), len0 = S(0, 1) - s0, bays = [], fill = (a, e) => { const k = Math.max(1, Math.round((e - a) / 3.4)); for (let i = 0; i < k; i++) bays.push([a + ((e - a) * i) / k, a + ((e - a) * (i + 1)) / k]) }
    let from = s0; for (const [a, e] of WELLS[q.look] || []) { fill(from, a); bays.push([a, e, true]); from = e } fill(from, s0 + len0)
    for (let i = 0; i < bays.length; i++) {
      const open = bays[i][2], t0 = (bays[i][0] - s0) / len0, t1 = (bays[i][1] - s0) / len0, [cx, cz] = q.at(S(0, (t0 + t1) / 2), 0); out.at(cx, cz)
      const m = out.get("plaster"), st = out.get("stone"), y = base(t0), e = base(t1), d0 = S(0, t0), d1 = S(0, t1)
      out.get(BARE.has(q.look) ? "cobble" : "slabs").quad(P(W, t0, y + 0.03), P(W, t1, e + 0.03), P(-W, t1, e + 0.03), P(-W, t0, y + 0.03), [0.9, 0.88, 0.85], [[d0, 0], [d1, 0], [d1, q.w], [d0, q.w]], [0, 1, 0])
      for (const o of [-W, W]) {
        const quad = (mat, y0, y1, k, c) => { const A = P(o * k, t0, y + y0), B = P(o * k, t1, e + y0), C = P(o * k, t1, e + y1), D = P(o * k, t0, y + y1), uv = [[d0, y0], [d1, y0], [d1, y1], [d0, y1]]; o < 0 ? mat.quad(A, B, C, D, c, uv, n3(o)) : mat.quad(B, A, D, C, c, [uv[1], uv[0], uv[3], uv[2]], n3(o)) }
        quad(m, 0, lo, 1, pale); quad(st, 0, 0.42, 0.985, [0.55, 0.5, 0.44])
        // Doors and lit windows of the small shops along the way.
        if ((i * 7 + (o > 0 ? 3 : 0) + Math.round(q.a[0])) % 3 === 0 && !BARE.has(q.look)) {
          const k0 = t0 + (t1 - t0) * 0.28, k1 = t0 + (t1 - t0) * 0.68, piece = (mat, a, c, y0, y1, k, col) => { const Q = [P(o * k, a, y + y0), P(o * k, c, y + y0), P(o * k, c, y + y1), P(o * k, a, y + y1)], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; o < 0 ? mat.quad(...Q, col, uv, n3(o)) : mat.quad(Q[1], Q[0], Q[3], Q[2], col, uv, n3(o)) }
          const wood = [0.24, 0.14, 0.09]; piece(out.get("wood"), k0, k1, 0.03, 2.25, 0.97, wood); piece(out.get("window"), k0 + (k1 - k0) * 0.12, k1 - (k1 - k0) * 0.12, 0.75, 2.12, 0.955, [1, 1, 1])
        }
      }
      if (open) { well(q, out, P, S, arc, lo, pale, t0, t1, y); continue }
      if (q.look === "hall") for (const o of [-0.95, 0.95]) out.get("stone").quad(P(o + 0.3, t0, y + 0.036), P(o + 0.3, t1, e + 0.036), P(o - 0.3, t1, e + 0.036), P(o - 0.3, t0, y + 0.036), [0.95, 0.92, 0.86], [[d0, 0], [d1, 0], [d1, 0.6], [d0, 0.6]], [0, 1, 0])
      for (let k = 0; k < arc.length - 1; k++) {
        const [a, c] = [arc[k], arc[k + 1]], len = k * 0.5, nn = [-(c[1] - a[1]), c[0] - a[0]], l = Math.hypot(...nn), v = (nn[0] / l), up = -nn[1] / l, N = [-q.u[1] * -v, up, q.u[0] * -v]
        m.quad(P(a[0], t0, y + a[1]), P(a[0], t1, e + a[1]), P(c[0], t1, e + c[1]), P(c[0], t0, y + c[1]), pale, [[d0, len], [d1, len], [d1, len + 0.5], [d0, len + 0.5]], N)
        // An arch across at every bay.
        for (const t of i && !bays[i - 1][2] ? [t0] : []) { const s = 0.22 / L, r = (p) => [p[0] * 0.93, lo + (p[1] - lo) * 0.95 - 0.03], A = r(a), C = r(c); m.quad(P(A[0], t - s, y + A[1]), P(A[0], t + s, y + A[1]), P(C[0], t + s, y + C[1]), P(C[0], t - s, y + C[1]), shade(pale, 1.06), null, N); for (const g of [-1, 1]) { const Z = [q.u[0] * g, 0, q.u[1] * g], F = [P(a[0], t + g * s, y + a[1]), P(c[0], t + g * s, y + c[1]), P(C[0], t + g * s, y + C[1]), P(A[0], t + g * s, y + A[1])]; g > 0 ? m.quad(F[0], F[1], F[2], F[3], shade(pale, 0.92), null, Z) : m.quad(F[1], F[0], F[3], F[2], shade(pale, 0.92), null, Z) } }
      }
      if (i % 2 === (n > 4 ? 1 : 0) || n < 4 || q.look === "hall") {
        const c = P(0, (t0 + t1) / 2, y + q.h); out.get("metal").bar(c, [c[0], c[1] - 0.42, c[2]], 0.012, 0.012, 5, [0.05, 0.05, 0.05]); lantern(out, [c[0], c[1] - 0.42, c[2]])
      }
    }
  }
}
// A wrought-iron lantern hanging from the point c.
export function lantern(out, c) {
  const iron = out.get("metal"), k = [0.05, 0.05, 0.05], y = c[1] + 0.42
  iron.lathe(c[0], y - 0.5, c[2], [[0.17, 0], [0.12, 0.06], [0.03, 0.16]], 6, k); iron.lathe(c[0], y - 0.92, c[2], [[0.03, -0.06], [0.1, 0], [0.11, 0.03]], 6, k)
  out.get("lamp").lathe(c[0], y - 0.88, c[2], [[0.085, 0], [0.14, 0.38]], 6, [1, 0.86, 0.6]); for (let g = 0; g < 6; g++) { const e = g * 1.0472; iron.bar([c[0] + Math.cos(e) * 0.1, y - 0.9, c[2] + Math.sin(e) * 0.1], [c[0] + Math.cos(e) * 0.155, y - 0.49, c[2] + Math.sin(e) * 0.155], 0.009, 0.009, 4, k) }
}
// An open well on the way: high walls with windows, the arches of the next bays in its end walls.
function well(q, out, P, S, arc, lo, pale, t0, t1, y) {
  const m = out.get("plaster"), W = q.w / 2, top = 11.9 + 0.32, d0 = S(0, t0), d1 = S(0, t1), wn = [q.u[1], 0, -q.u[0]]
  for (const o of [-W, W]) {
    const piece = (mat, a, c, y0, y1, k, col, uv) => { const Q = [P(o * k, a, y0), P(o * k, c, y0), P(o * k, c, y1), P(o * k, a, y1)], n = wn.map((v) => v * Math.sign(o)); o < 0 ? mat.quad(...Q, col, uv, n) : mat.quad(Q[1], Q[0], Q[3], Q[2], col, [uv[1], uv[0], uv[3], uv[2]], n) }
    piece(m, t0, t1, y + lo, top, 1, pale, [[d0, lo], [d1, lo], [d1, top], [d0, top]])
    const L = t1 - t0, box = [[0, 0], [1, 0], [1, 1], [0, 1]]
    for (const [a, c, v0, v1] of o < 0 ? [[0.12, 0.26, 4.3, 6.1], [0.52, 0.66, 4.3, 6.1], [0.12, 0.26, 7.9, 9.4], [0.52, 0.66, 7.9, 9.4], [0.8, 0.88, 1.1, 2.3]] : [[0.3, 0.44, 4.6, 6.2], [0.7, 0.84, 4.6, 6.2]]) { piece(m, t0 + L * a - 0.006, t0 + L * c + 0.006, v0 - 0.14 - q.y0 * 0, v1 + 0.14, 0.985, pale.map((v) => Math.min(1, v * 1.12)), box); piece(out.get("window"), t0 + L * a, t0 + L * c, v0, v1, 0.97, [1, 1, 1], box) }
  }
  for (const [t, g] of [[t0, 1], [t1, -1]]) for (let k = 0; k < arc.length - 1; k++) { const [a, c] = [arc[k], arc[k + 1]], Q = [P(a[0], t, y + a[1]), P(c[0], t, y + c[1]), P(c[0], t, top), P(a[0], t, top)], n = [q.u[0] * g, 0, q.u[1] * g], uv = [[a[0], a[1]], [c[0], c[1]], [c[0], top], [a[0], top]]; g < 0 ? m.quad(...Q, pale, uv, n) : m.quad(Q[1], Q[0], Q[3], Q[2], pale, [uv[1], uv[0], uv[3], uv[2]], n) }
}
