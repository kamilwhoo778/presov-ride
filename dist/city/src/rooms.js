// Buildings one can walk into. A room says where people may stand on each of its floors; the walls follow from that:
// wherever floor meets something solid there is an edge nobody can cross.
import { inside, Mesh } from "./geometry.js"

export const within = (rings = [], x, z) => rings.some((r) => inside(r, x, z))
export class Room {
  // floors: [{ y, plus: [rings], minus: [furniture, holes], walls: [pillars], posts: [[x, z, r]], ceiling }], ramps: [{ a, b, w, y0, y1, from, to, drive }] where a and b
  // are the middle of the lower and the upper end; the floor changes halfway. shell: outline of the house.
  constructor({ id, shell, floors, ramps = [], echo = 0.5 }) {
    Object.assign(this, { id, shell, floors, ramps, echo })
    const all = floors.flatMap((f) => f.plus).flat(), xs = all.map((p) => p[0]), zs = all.map((p) => p[1])
    this.box = [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1]
    for (const r of ramps) { r.l = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]); r.ux = (r.b[0] - r.a[0]) / r.l; r.uz = (r.b[1] - r.a[1]) / r.l; r.flat ??= 0 }
  }
  near(x, z, d = 0) { const b = this.box; return x > b[0] - d && x < b[2] + d && z > b[1] - d && z < b[3] + d }
  ramp(x, z, level) {
    for (const r of this.ramps) {
      if (r.from !== level && r.to !== level) continue
      const dx = x - r.a[0], dz = z - r.a[1], s = dx * r.ux + dz * r.uz, o = dx * -r.uz + dz * r.ux
      if (s >= 0 && s <= r.l && Math.abs(o) <= r.w / 2) return { r, s, o }
    }
    return null
  }
  has(x, z, level) {
    const f = this.floors[level]; if (!f || !this.near(x, z)) return false
    return !!this.ramp(x, z, level) || (within(f.plus, x, z) && !within(f.minus || [], x, z) && !within(f.walls || [], x, z))
  }
  // Room for the camera: it sees over furniture and across openings in the floor, but not through walls and pillars.
  view(x, z, level) { const f = this.floors[level]; return !!f && this.near(x, z) && (within(f.plus, x, z) && !within(f.walls || [], x, z) || !!this.ramp(x, z, level)) }
  height(x, z, level) {
    const q = this.ramp(x, z, level); if (!q) return this.floors[level].y
    const { r, s } = q, t = Math.max(0, Math.min(1, (s - r.flat) / (r.l - 2 * r.flat)))
    return r.y0 + (r.y1 - r.y0) * t
  }
  // Pieces of the given outlines along which walkable floor ends.
  edges(level) {
    const f = this.floors[level], rings = [...f.plus, ...(f.minus || []), ...(f.walls || [])], list = [], lines = []
    for (const r of rings) r.forEach((p, i) => lines.push([p, r[(i + 1) % r.length]]))
    if (level === 0) this.shell.forEach((p, i) => { const q = this.shell[(i + 1) % this.shell.length]; lines.push([p, q]) })
    for (const r of this.ramps) if (r.from === level || r.to === level) {
      const c = [[0, -1], [r.l, -1], [r.l, 1], [0, 1]].map(([s, o]) => [r.a[0] + r.ux * s - r.uz * o * r.w / 2, r.a[1] + r.uz * s + r.ux * o * r.w / 2])
      if (r.from !== r.to) { list.push([c[0], c[1]], [c[3], c[2]], level === r.from ? [c[1], c[2]] : [c[0], c[3]]) } else c.forEach((p, i) => lines.push([p, c[(i + 1) % 4]]))
    }
    const solid = (x, z) => !this.has(x, z, level) && (level > 0 || inside(this.shell, x, z)), free = (x, z) => !solid(x, z)
    for (const [a, b] of lines) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue
      const n = Math.max(1, Math.ceil(l / 0.12)), nx = (-(b[1] - a[1]) / l) * 0.02, nz = ((b[0] - a[0]) / l) * 0.02, at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      let start = -1
      for (let i = 0; i <= n; i++) {
        let on = false
        if (i < n) { const [x, z] = at((i + 0.5) / n); on = free(x + nx, z + nz) !== free(x - nx, z - nz) }
        if (on && start < 0) start = i
        if (!on && start >= 0) { list.push([at(start / n), at(i / n)]); start = -1 }
      }
    }
    return list
  }
}
// A mesh whose colours carry the light of the room: every corner is lit once, when the room is built.
export const GAIN = 3
export class LitMesh extends Mesh {
  constructor(light, step = 1.4) { super(); this.light = light; this.step = step }
  vertex(p, n, u, v, c) {
    const e = this.light(p, n)
    return super.vertex(p, n, u, v, [0, 1, 2].map((k) => Math.min(1, (Math.pow(Math.max(0, c[k]), 2.2) * e[k]) / GAIN) ** 0.4545))
  }
  // Large faces are divided so that light and shade have something to run over.
  quad(a, b, c, d, col, uvs, n) {
    const len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), i = Math.min(24, Math.ceil(Math.max(len(a, b), len(d, c)) / this.step)), j = Math.min(24, Math.ceil(Math.max(len(a, d), len(b, c)) / this.step))
    if (i * j <= 1) return super.quad(a, b, c, d, col, uvs, n)
    const mixed = (P, s, t) => P[0].map((_, k) => (P[0][k] * (1 - s) + P[1][k] * s) * (1 - t) + (P[3][k] * (1 - s) + P[2][k] * s) * t), P = [a, b, c, d]
    for (let x = 0; x < i; x++) for (let y = 0; y < j; y++) {
      const q = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([s, t]) => [s / i, t / j])
      super.quad(...q.map(([s, t]) => mixed(P, s, t)), col, uvs && q.map(([s, t]) => mixed(uvs, s, t)), n)
    }
  }
}
export class LitCollector {
  constructor(light, step) { this.light = light; this.step = step; this.map = new Map(); this.cell = "0" }
  at(x, z, size = 24) { this.cell = `${Math.floor(x / size)},${Math.floor(z / size)}`; return this }
  // glow: true for things that shine themselves and take no light.
  get(material) {
    const key = material + "|" + this.cell
    if (!this.map.has(key)) this.map.set(key, new LitMesh(/^glow|^r-glass|^r-sign/.test(material) ? () => [GAIN, GAIN, GAIN] : this.light, this.step))
    return this.map.get(key)
  }
  entries() { return [...this.map].map(([k, mesh]) => ({ material: k.split("|")[0], cell: k.split("|")[1], mesh })).filter((e) => e.mesh.links) }
}
// Light from lamps and bright openings. lamps: { p, e: [r, g, b], n: direction it shines in, r: size }.
export function lighting({ lamps, base, shade = () => 1 }) {
  return (p, n) => {
    const e = base(p, n)
    for (const l of lamps) {
      const x = l.p[0] - p[0], y = l.p[1] - p[1], z = l.p[2] - p[2], d2 = x * x + y * y + z * z; if (d2 > (l.far || 900)) continue
      const d = Math.sqrt(d2) || 1, cos = (x * n[0] + y * n[1] + z * n[2]) / d * 0.82 + 0.18; if (cos <= 0) continue
      const out = l.n ? Math.max(0, -(x * l.n[0] + y * l.n[1] + z * l.n[2]) / d) * 0.85 + 0.15 : 1, k = (cos * out) / (d2 + (l.r || 0.6))
      e[0] += l.e[0] * k; e[1] += l.e[1] * k; e[2] += l.e[2] * k
    }
    const s = shade(p, n); return [e[0] * s, e[1] * s, e[2] * s]
  }
}
