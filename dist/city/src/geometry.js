// Mesh building helpers. No engine dependency, so tests can run them in Node.
import earcut from "../lib/earcut.js"

// Raises everything built while it is set, for houses on higher ground.
export const raise = { y: 0 }
// The map of baked light. Every wall plane (Frame) that is built looks up its place in it by where it stands; whatever is
// drawn on that plane afterwards gets the matching second pair of texture coordinates. Zero means: no baked light here.
// tools/light/ sets `record` to learn which planes there are and how far each reaches.
export const light = {
  now: null, book: null, record: null,
  open(a, b, u, n, w) {
    if (!this.book && !this.record) return null
    const key = [a[0], a[1], b[0], b[1]].map((v) => Math.round(v * 20)).join(",")
    let c = (this.record || this.book).get(key)
    if (!c && this.record) this.record.set(key, (c = { a: [...a], u, n, w, lo: [1e9, 1e9], hi: [-1e9, -1e9] }))
    return c || null
  },
  load({ size, charts }) { this.book = new Map(charts.map(([key, ax, az, ux, uz, u0, v0, x, y, k]) => [key, { a: [ax, az], u: [ux, uz], n: [-uz, ux], u0, v0, x: x / size[0], y: y / size[1], kx: k / size[0], ky: k / size[1] }])) },
}
// Corners that are the same in every respect are kept once: less to store and less to work out for the graphics card.
// lists: [array, numbers per corner]. Returns the corners to keep and the index that goes with them.
export function weld(count, lists, index) {
  let size = 64; while (size < count * 2) size *= 2
  const table = new Int32Array(size).fill(-1), to = new Uint32Array(count), keep = new Uint32Array(count), views = lists.map(([a, k]) => [a.BYTES_PER_ELEMENT === 4 ? new Uint32Array(a.buffer, a.byteOffset, a.length) : a, k])
  let n = 0
  for (let i = 0; i < count; i++) {
    let h = 17; for (const [a, k] of views) for (let j = i * k; j < i * k + k; j++) h = Math.imul(h ^ a[j], 0x9e3779b1) ^ (h >>> 15)
    let at = (h ^ (h >>> 13)) & (size - 1)
    for (; ; at = (at + 1) & (size - 1)) {
      const o = table[at]; if (o < 0) { table[at] = i; to[i] = n; keep[n++] = i; break }
      let same = true; for (const [a, k] of views) for (let j = 0; j < k && same; j++) same = a[i * k + j] === a[o * k + j]
      if (same) { to[i] = to[o]; break }
    }
  }
  return { keep: keep.subarray(0, n), index: Uint32Array.from(index, (i) => to[i]) }
}
const grown = (a, size) => { const b = new a.constructor(size); b.set(a); return b }
export class Mesh {
  constructor() { this.clear() }
  // Plain number lists of a whole city take several times the room, so the data goes straight into packed arrays.
  clear() { this.count = this.links = 0; this.room = 32; this.space = 64; this.p = new Float32Array(96); this.n = new Float32Array(96); this.t = new Float32Array(64); this.c = new Float32Array(96); this.l = new Uint16Array(64); this.i = new Uint32Array(64) }
  get position() { return this.p.subarray(0, this.count * 3) }
  get normal() { return this.n.subarray(0, this.count * 3) }
  get uv() { return this.t.subarray(0, this.count * 2) }
  get color() { return this.c.subarray(0, this.count * 3) }
  get lit() { return this.l.subarray(0, this.count * 2) }
  get index() { return this.i.subarray(0, this.links) }
  vertex(p, n, u, v, c) {
    if (this.count === this.room) { this.room = Math.ceil(this.room * 1.6); this.p = grown(this.p, this.room * 3); this.n = grown(this.n, this.room * 3); this.t = grown(this.t, this.room * 2); this.c = grown(this.c, this.room * 3); this.l = grown(this.l, this.room * 2) }
    const k = this.count++, q = k * 3
    this.p[q] = p[0]; this.p[q + 1] = p[1] + raise.y; this.p[q + 2] = p[2]
    this.n[q] = n[0]; this.n[q + 1] = n[1]; this.n[q + 2] = n[2]
    this.t[k * 2] = u; this.t[k * 2 + 1] = v
    this.c[q] = c[0]; this.c[q + 1] = c[1]; this.c[q + 2] = c[2]
    const f = light.now
    if (f) {
      const dx = p[0] - f.a[0], dz = p[2] - f.a[1], e = dx * f.u[0] + dz * f.u[1], d = dx * f.n[0] + dz * f.n[1], y = p[1] + raise.y
      if (d < -0.95 || d > 1.7) this.l[k * 2] = this.l[k * 2 + 1] = 0
      else if (light.record) { this.l[k * 2] = 1; (this.f ??= new Map()).set(k, [f, e, y]) }
      else { this.l[k * 2] = Math.max(1, Math.min(65535, (f.x + (e - f.u0) * f.kx) * 65535)); this.l[k * 2 + 1] = Math.max(1, Math.min(65535, (f.y + (y - f.v0) * f.ky) * 65535)) }
    } else this.l[k * 2] = this.l[k * 2 + 1] = 0
    return k
  }
  link(...ids) {
    if (this.links + ids.length > this.space) { this.space = Math.ceil(this.space * 1.6) + ids.length; this.i = grown(this.i, this.space) }
    for (const id of ids) this.i[this.links++] = id
    // A shape lies in one map or in none.
    if (light.now && ids.some((id) => !this.l[id * 2])) for (const id of ids) this.l[id * 2] = this.l[id * 2 + 1] = 0
    else if (light.record && light.now) for (const id of ids) { const [f, e, y] = this.f.get(id); f.lo[0] = Math.min(f.lo[0], e); f.hi[0] = Math.max(f.hi[0], e); f.lo[1] = Math.min(f.lo[1], y); f.hi[1] = Math.max(f.hi[1], y) }
  }
  tri(a, b, c, n, uvs, col) {
    const i = this.vertex(a, n, uvs[0][0], uvs[0][1], col)
    this.vertex(b, n, uvs[1][0], uvs[1][1], col)
    this.vertex(c, n, uvs[2][0], uvs[2][1], col)
    this.link(i, i + 1, i + 2)
  }
  // Corners counter-clockwise when seen from the front.
  quad(a, b, c, d, col, uvs, n = normalOf(a, b, c)) {
    if (!n) return
    const t = uvs || planar(n, a, b, c, d)
    const i = this.vertex(a, n, t[0][0], t[0][1], col)
    this.vertex(b, n, t[1][0], t[1][1], col)
    this.vertex(c, n, t[2][0], t[2][1], col)
    this.vertex(d, n, t[3][0], t[3][1], col)
    this.link(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  box(x0, y0, z0, x1, y1, z1, col) {
    const p = (x, y, z) => [x, y, z]
    this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), col)
    this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), col)
    this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), col)
    this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), col)
    this.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), col)
  }
  // Board from a to b with softened edges; h and w are its height and depth as vectors.
  slat(a, b, h, w, col, bevel = 0.007) {
    const H = Math.hypot(...h), W = Math.hypot(...w), p = 0.5 - bevel / H, q = 0.5 - bevel / W
    const ring = [[-p, 0.5], [p, 0.5], [0.5, q], [0.5, -q], [p, -0.5], [-p, -0.5], [-0.5, -q], [-0.5, q]], at = (o, k) => [0, 1, 2].map((i) => o[i] + h[i] * ring[k % 8][0] + w[i] * ring[k % 8][1])
    for (let k = 0; k < 8; k++) this.quad(at(a, k), at(b, k), at(b, k + 1), at(a, k + 1), col)
    for (const [o, s] of [[a, 1], [b, -1]]) for (let k = 1; k < 7; k++) { const t = [at(o, 0), at(o, k + (s > 0 ? 0 : 1)), at(o, k + (s > 0 ? 1 : 0))], n = normalOf(...t); if (n) this.tri(...t, n, [[0, 0], [1, 0], [1, 1]], col) }
  }
  // Surface of revolution. profile: [radius, y] from bottom to top.
  lathe(x, y, z, profile, sides, col, phase = 0) {
    for (let j = 0; j < profile.length - 1; j++) {
      const [r0, y0] = profile[j], [r1, y1] = profile[j + 1]
      const len = Math.hypot(r1 - r0, y1 - y0) || 1
      const ny = (r0 - r1) / len, nr = (y1 - y0) / len
      const c = Array.isArray(col[0]) ? col[j % col.length] : col
      for (let i = 0; i < sides; i++) {
        const base = this.count
        for (const [k, r, h] of [[i, r0, y0], [i + 1, r0, y0], [i + 1, r1, y1], [i, r1, y1]]) {
          const a = (k / sides) * Math.PI * 2 + phase, flat = sides < 9 ? ((i + 0.5) / sides) * Math.PI * 2 + phase : a
          this.vertex([x + Math.cos(a) * r, y + h, z - Math.sin(a) * r], [Math.cos(flat) * nr, ny, -Math.sin(flat) * nr],
            (k / sides) * Math.max(1, Math.round(6.28 * Math.max(r0, r1))), y + h, c)
        }
        this.link(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }
  }
  // Round bar between two points.
  bar(a, b, r0, r1, sides, col) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d)
    if (len < 1e-5) return
    const w = d.map((v) => v / len)
    const u = norm(cross(w, Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(w, u)
    const base = this.count
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2, n = [0, 1, 2].map((k) => u[k] * Math.cos(t) + v[k] * Math.sin(t))
      this.vertex([0, 1, 2].map((k) => a[k] + n[k] * r0), n, i / sides, 0, col)
      this.vertex([0, 1, 2].map((k) => b[k] + n[k] * r1), n, i / sides, len, col)
    }
    for (let i = 0; i < sides; i++) {
      const k = base + i * 2
      this.link(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
}
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export function normalOf(a, b, c) {
  const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])
  const l = Math.hypot(...n)
  return l > 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : null
}
// World-scale texture coordinates in metres, projected along the dominant direction.
function planar(n, ...pts) {
  if (Math.abs(n[1]) > 0.75) return pts.map((p) => [p[0], -p[2]])
  const l = Math.hypot(n[0], n[2]), tx = n[2] / l, tz = -n[0] / l
  return pts.map((p) => [p[0] * tx + p[2] * tz, p[1]])
}

export function triangulate(ring, holes = []) {
  const flat = [], starts = [], all = []
  for (const p of ring) { flat.push(p[0], p[1]); all.push(p) }
  for (const h of holes) {
    starts.push(flat.length / 2)
    for (const p of h) { flat.push(p[0], p[1]); all.push(p) }
  }
  const t = earcut(flat, starts.length ? starts : null), out = []
  for (let i = 0; i < t.length; i += 3) {
    let a = all[t[i]], b = all[t[i + 1]], c = all[t[i + 2]]
    const s = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(s) < 1e-5) continue
    if (s > 0) [b, c] = [c, b] // Counter-clockwise from above, so the face points up.
    out.push([a, b, c])
  }
  return out
}
export function area(ring) {
  let s = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  return s / 2
}
export const counterClockwise = (ring) => (area(ring) < 0 ? ring : ring.slice().reverse())
// The same test for large rings asked many times a frame: edges are filed by strips of 2 m, so only a few are looked at.
export function strips(ring) {
  const map = new Map()
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j], q = [a[0], a[1], b[0], b[1]]
    for (let k = Math.floor(Math.min(a[1], b[1]) / 2); k <= Math.floor(Math.max(a[1], b[1]) / 2); k++) { if (!map.has(k)) map.set(k, []); map.get(k).push(q) }
  }
  return (x, z) => {
    const list = map.get(Math.floor(z / 2)); if (!list) return false
    let c = false
    for (const e of list) if (e[1] > z !== e[3] > z && x < ((e[2] - e[0]) * (z - e[1])) / (e[3] - e[1]) + e[0]) c = !c
    return c
  }
}
export function inside(ring, x, z) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}
// Clip a convex polygon to lo <= f(p) <= hi.
export function clipBand(poly, f, lo, hi) {
  for (const [limit, sign] of [[lo, 1], [hi, -1]]) {
    const out = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length]
      const da = (f(a) - limit) * sign, db = (f(b) - limit) * sign
      if (da >= 0) out.push(a)
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db)
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    }
    poly = out
    if (poly.length < 3) return []
  }
  return poly
}
export function random(seed) {
  let s = (Number(seed) % 2147483647) | 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Meshes grouped by material and 64 m cell, so the renderer can cull what is off screen.
export class Collector {
  constructor(size = 64) { this.size = size; this.map = new Map(); this.at(0, 0) }
  at(x, z) { this.cell = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`; return this }
  get(material) {
    const key = material + "|" + this.cell
    let m = this.map.get(key)
    if (!m) this.map.set(key, (m = new Mesh()))
    return m
  }
  entries() { return [...this.map].map(([k, mesh]) => ({ material: k.split("|")[0], cell: k.split("|")[1], mesh })).filter((e) => e.mesh.links) }
}
