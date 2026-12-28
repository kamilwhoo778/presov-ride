// City geometry from map data: walls, roofs, ground. Landmarks add their own models.
import { Collector, triangulate, clipBand, counterClockwise, normalOf, raise, light } from "./geometry.js"
import { Frame, describe, eaves, streetFront, plainWall, cornice, shade, mix, rgb } from "./facade.js"
import { landmarks } from "./landmarks.js"
import { lift, inPark } from "./terrain.js"
import { park } from "./park.js"
import { square, theatre } from "./south.js"
import { shell as novum } from "./novum.js"
import { opening, inside, passages } from "./passages.js"
import { corner, townHall, gate, prison, street } from "./florian.js"
Object.assign(landmarks, { 82142672: theatre, 82412536: novum, 73: townHall, 82410117: gate, 82410773: prison, 82411460: corner })

const TILE = [[1, 1, 1], [0.92, 0.88, 0.86], [1.05, 0.98, 0.92], [0.82, 0.76, 0.74]].map((c) => c.map((v) => Math.min(1, v)))

export function buildCity(city, options = {}) {
  const out = new Collector()
  if (!city.florian) passages(city)
  for (const b of city.buildings) {
    let front = null, wide = 0
    b.f.forEach((k, i) => { const p = b.r[i], q = b.r[(i + 1) % b.r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (k === 2 && l > wide) { wide = l; front = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] } })
    const up = front ? lift(b.r, front) : 0
    if (up > 0.02) { const r = counterClockwise(b.r), m = out.at(...b.r[0]).get("plaster"); r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.05 && !(b.ways && (opening(b, new Frame(p, q), up)?.v ?? 0) < -0.05)) m.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], up, q[1]], [p[0], up, p[1]], [0.5, 0.48, 0.44]) }) }
    raise.y = up
    building(b, out, options)
    raise.y = 0
  }
  light.now = null
  ground(city, out)
  if (options.world) park(out, options.world, options.sculpture)
  square(out, options.world)
  if (city.florian) street(out, options.world)
  return out
}
function building(b, out, options) {
  let ring = b.r, faces = b.f
  if (counterClockwise(ring) !== ring) {
    // Reversing the ring moves edge i to position n - 2 - i.
    const n = ring.length
    ring = counterClockwise(ring)
    faces = faces.map((_, i) => b.f[(2 * n - 2 - i) % n])
  }
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length
  out.at(cx, cz); light.now = null
  if ((landmarks[b.nr] || landmarks[b.id])?.(b, ring, faces, out, options)) return
  const s = describe(b), edges = ring.map((a, i) => ({ f: new Frame(a, ring[(i + 1) % ring.length]), kind: i === b.fi ? 2 : faces[i], i })).filter((e) => e.f.w > 0.05)
  if (b.small) { s.levels = 1; s.gh = 2.7 }
  const H = eaves(s) - (b.small ? 0.3 : 0); b.top = H
  s.width = Math.max(...edges.map((e) => (e.kind === 2 ? e.f.w : 0)))
  // The roof ridge runs parallel to the street front.
  const fronts = edges.filter((e) => e.kind === 2), pool = fronts.length ? fronts : edges
  const front = pool.reduce((a, e) => (e.f.w > a.f.w ? e : a)).f
  const depth = (p) => (front.a[0] - p[0]) * front.n[0] + (front.a[1] - p[1]) * front.n[1]
  const D = Math.max(...ring.map(depth))
  const roof = roofProfile(b, s, D, H, fronts.length > 0)
  for (const { f, kind, i } of edges) {
    s.way = opening(b, f)
    const main = b.fi === undefined || i === b.fi
    // One plot can hold two houses that look different.
    if (kind === 2 && main && b.parts) {
      let from = 0
      b.parts.forEach((q, k) => {
        const g = new Frame(f.p(from * f.w, 0, 0).filter((_, j) => j !== 1), f.p(q.to * f.w, 0, 0).filter((_, j) => j !== 1)), n = b.parts.length
        streetFront(g, out, Object.assign(describe({ ...b, ...q, id: b.id + k, shops: (b.shops || []).filter((_, j) => j % n === k) }), { gh: s.gh, uh: s.uh, levels: s.levels, width: g.w, way: opening(b, g) }), options.sign); from = q.to
      })
    } else if (kind === 2) streetFront(f, out, main ? s : { ...s, gf: null }, options.sign)
    else plainWall(f, out, s, H, kind === 1 && !b.small)
    // Wall above the eaves up to the roof line.
    const a = [f.a[0], f.a[1]], q = [a[0] + f.u[0] * f.w, a[1] + f.u[1] * f.w], da = depth(a), dq = depth(q), cuts = [0, 1]
    for (const [d] of roof) if ((d - da) * (d - dq) < 0) cuts.push((d - da) / (dq - da))
    cuts.sort((x, y) => x - y)
    const col = mix(s.wall, [0.7, 0.67, 0.6], 0.35), m = out.get("plaster")
    for (let i = 0; i < cuts.length - 1; i++) {
      const u0 = cuts[i] * f.w, u1 = cuts[i + 1] * f.w, h0 = height(roof, da + (dq - da) * cuts[i]), h1 = height(roof, da + (dq - da) * cuts[i + 1])
      if (h0 < H + 0.02 && h1 < H + 0.02) continue
      m.quad(f.p(u0, H), f.p(u1, H), f.p(u1, h1), f.p(u0, h0), col, [[u0, H], [u1, H], [u1, h1], [u0, h0]], [f.n[0], 0, f.n[1]])
    }
  }
  const slate = b.roof === "slate", mat = slate ? "slate" : b.roof === "sheet" ? "sheet" : "tiles", tint = b.rc ? rgb(b.rc) : slate ? [1, 1, 1] : TILE[Math.floor(s.r() * TILE.length)]
  const m = out.get(mat); light.now = null
  for (const t of triangulate(ring, b.h))
    for (let i = 0; i < roof.length - 1; i++) {
      const [d0, h0] = roof[i], [d1, h1] = roof[i + 1], poly = clipBand(t, depth, i ? d0 : -1e3, i === roof.length - 2 ? 1e3 : d1)
      const slope = (h1 - h0) / (d1 - d0), len = Math.hypot(1, slope)
      const p3 = poly.map((p) => { const d = depth(p), y = d <= 0 ? H : height(roof, d); return { p: [p[0], y + 0.03, p[1]], uv: [p[0] * front.u[0] + p[1] * front.u[1], (slope < 0 ? -d : d) * len] } })
      for (let k = 1; k < p3.length - 1; k++) {
        const n = normalOf(p3[0].p, p3[k].p, p3[k + 1].p)
        if (n) m.tri(p3[0].p, p3[k].p, p3[k + 1].p, n[1] < 0 ? n.map((v) => -v) : n, [p3[0].uv, p3[k].uv, p3[k + 1].uv], tint)
      }
    }
  inside(b, out, s.wall)
  if (b.small) return
  // Overhanging eaves, gutter, dormers and chimneys on the street side.
  const slope = (roof[1][1] - roof[0][1]) / (roof[1][0] - roof[0][0]), len = Math.hypot(1, slope), zinc = [0.42, 0.35, 0.3]
  for (const { f, kind } of edges) {
    if (kind !== 2 || f.n[0] * front.n[0] + f.n[1] * front.n[1] < 0.9 || b.attic) continue
    const o = 0.42, y = H + 0.03
    m.quad(f.p(0, y - o * slope, o), f.p(f.w, y - o * slope, o), f.p(f.w, y, 0), f.p(0, y, 0), tint, [[0, -o * len], [f.w, -o * len], [f.w, 0], [0, 0]])
    out.get("metal").bar(f.p(0, y - o * slope - 0.03, o + 0.05), f.p(f.w, y - o * slope - 0.03, o + 0.05), 0.07, 0.07, 6, zinc)
  }
  const ridge = roof[1][0]
  if (fronts.length && front.w > 5) {
    if (b.dormers || (!b.gf && s.r() < 0.35 && !b.attic)) {
      const n = b.dormers || Math.max(1, Math.round(front.w / 6))
      for (let i = 0; i < n; i++) dormer(front, out, ((i + 0.5) / n) * front.w, H, slope, s, mat, tint)
    } else for (let i = 0; i < 2; i++) if (s.r() < 0.5) {
      const u = front.w * (0.2 + 0.6 * s.r()), d = ridge * 0.45, h = 0.55, q = (uu, dd) => { const p = front.p(uu, H + slope * dd + 0.1, -dd); return p }
      out.get("glass").quad(q(u - 0.4, d - h), q(u + 0.4, d - h), q(u + 0.4, d + h), q(u - 0.4, d + h), [0.2, 0.24, 0.3], [[0, 0], [1, 0], [1, 1], [0, 1]])
    }
    for (let i = 0; i < 2; i++) {
      const u = front.w * (0.12 + 0.76 * s.r()), d = ridge + (s.r() - 0.3) * 1.6, p = front.p(u, 0, -Math.max(1.2, d)), top = roof[1][1] + 0.9
      if (!inHouse(ring, p)) continue
      const c = out.get("plaster"), col = [0.72, 0.64, 0.54]
      c.box(p[0] - 0.3, H, p[2] - 0.3, p[0] + 0.3, top, p[2] + 0.3, col)
      c.box(p[0] - 0.37, top, p[2] - 0.37, p[0] + 0.37, top + 0.12, p[2] + 0.37, shade(col, 0.8))
    }
  }
}
function inHouse(ring, p) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    if (zi > p[2] !== zj > p[2] && p[0] < ((xj - xi) * (p[2] - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}
function roofProfile(b, s, D, H, street) {
  if (b.small || b.roof === "flat") return [[0, H], [Math.max(1, D), H + 0.35]]
  const span = Math.min(D, street ? 12.5 : 22), rise = b.rise || Math.min(street ? 4.8 : 4.2, (span / 2) * (street ? 0.82 + s.r() * 0.12 : 0.6))
  const list = [[0, H], [span / 2, H + rise], [span, H]]
  if (D > span + 0.5) list.push([D, H + Math.min(2.2, (D - span) * 0.12)])
  return list
}
function height(profile, d) {
  if (d <= 0) return profile[0][1]
  for (let i = 0; i < profile.length - 1; i++) {
    const [d0, h0] = profile[i], [d1, h1] = profile[i + 1]
    if (d <= d1) return h0 + ((h1 - h0) * (d - d0)) / (d1 - d0)
  }
  return profile[profile.length - 1][1]
}
function dormer(f, out, u, H, slope, s, mat, tint) {
  const d = 1.1, w = 0.62, y = H + slope * d, top = y + 1.25, m = out.get("plaster"), t = out.get(mat), back = d + 1.25 / slope, peak = top + 0.5
  f.rect(m, u - w, u + w, y - 0.1, top, -d, s.trim)
  f.rect(out.get("window"), u - 0.42, u + 0.42, y + 0.05, top - 0.12, -d + 0.015, [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]])
  for (const k of [-1, 1]) {
    const e = u + w * k, tri = [f.p(e, y - 0.1, -d), f.p(e, top, -d), f.p(e, top, -back)], n = [f.u[0] * k, 0, f.u[1] * k]
    m.tri(...(k > 0 ? [tri[0], tri[2], tri[1]] : tri), n, [[0, 0], [1, 1], [0, 1]], s.trim)
    const a = f.p(u + (w + 0.15) * k, top - 0.1, -d + 0.2), b = f.p(u, peak, -d + 0.2), c = f.p(u, peak, -back - 0.7), e2 = f.p(u + (w + 0.15) * k, top - 0.1, -back)
    if (k > 0) t.quad(a, e2, c, b, tint)
    else t.quad(a, b, c, e2, tint)
  }
  m.tri(f.p(u - w, top, -d), f.p(u + w, top, -d), f.p(u, peak - 0.05, -d), [f.n[0], 0, f.n[1]], [[0, 0], [1, 0], [0.5, 0.5]], s.trim)
}
const SURFACE = { road: ["asphalt", -0.12], grass: ["grass", 0.03], gravel: ["setts", 0.01], plaza: ["slabs", 0], yard: ["asphalt", 0], rest: ["cobble", 0] }
// Cobbles around the church and the paved path across them, traced from the aerial photograph.
const COBBLES = [[-3.8, 36], [2.6, 49.2], [30.9, 86.8], [64, 70], [63.2, 60], [50.5, 24], [42.5, 4], [30, 6.5], [13.7, 4.3], [-1, 3], [-2.5, 20]]
const PATH = [[5, 52.4], [64.6, 67.2], [63.6, 63.2], [3.2, 49.4]]
function ground(city, out) {
  for (const [ring, material, y] of [[COBBLES, "cobble", 0.012], [PATH, "slabs", 0.024]]) for (const t of triangulate(ring)) out.at(...t[0]).get(material).tri(...t.map((q) => [q[0], y, q[1]]), [0, 1, 0], t.map((q) => [q[0], -q[1]]), [1, 1, 1])
  for (let x = -384; x < 512; x += 64) for (let z = -640; z < 832; z += 64) out.at(x + 1, z + 1).get("slabs").quad([x, -0.14, z + 64], [x + 64, -0.14, z + 64], [x + 64, -0.14, z], [x, -0.14, z], [0.8, 0.8, 0.8])
  for (const [kind, list] of Object.entries(city.ground || {})) {
    const [material, y] = SURFACE[kind]
    for (const p of list) for (const t of triangulate(p.r, p.h)) {
      if ((kind === "grass" || kind === "gravel") && inPark((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3)) continue
      // Split large triangles so cells cull well and vertex fog stays smooth.
      out.at((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3)
      out.get(material).tri(...t.map((q) => [q[0], y, q[1]]), [0, 1, 0], t.map((q) => [q[0], -q[1]]), [1, 1, 1])
    }
    const edge = kind === "road" ? [-0.12, 0.012, 0.16, [0.72, 0.7, 0.67]] : kind === "grass" ? [0, 0.09, 0.1, [0.6, 0.58, 0.54]] : null
    if (edge) for (const p of list) for (const ring of [p.r, ...p.h]) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (l < 0.05 || (kind === "grass" && inPark((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))) continue
      out.at(a[0], a[1])
      kerb(out.get("stone"), a, b, l, edge, kind === "road")
    }
  }
}
function kerb(m, a, b, l, [low, high, w, col], road) {
  const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = -uz, nz = ux
  // Rings are counter-clockwise, so (nx, nz) points out of the surface being edged.
  const A = [a[0], a[1]], B = [b[0], b[1]], Ao = [a[0] + nx * w, a[1] + nz * w], Bo = [b[0] + nx * w, b[1] + nz * w], v = (p, y) => [p[0], y, p[1]], uv = (p, k) => [p[0] * ux + p[1] * uz, k]
  const t = [uv(A, 0), uv(B, 0), uv(B, w), uv(A, w)]
  m.quad(v(A, high), v(Ao, high), v(Bo, high), v(B, high), col, [t[0], t[3], t[2], t[1]], [0, 1, 0])
  m.quad(v(B, low), v(A, low), v(A, high), v(B, high), shade(col, 0.8), t, [-nx, 0, -nz])
  if (!road) m.quad(v(Ao, low), v(Bo, low), v(Bo, high), v(Ao, high), shade(col, 0.9), t, [nx, 0, nz])
}
