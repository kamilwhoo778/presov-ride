// Trees and shrubs. Every crown is filled with sprigs first; the wood is then grown to reach them, limb by limb,
// so each spray of leaves hangs on a twig, the twig on a branch and the branch on the trunk.
import { Mesh, random } from "./geometry.js"

const { cos, sin, hypot, max, min, sqrt, pow, PI, round } = Math
const BARK = [0.62, 0.52, 0.44]
// Cells of the foliage sheet.
const ROSETTE = 0, PETUNIA = 2, FIR = 3, LINDEN = 4, MAPLE = 5, YEW = 6, OVAL = 7
const unit = (v) => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// One sprig: stalk at p, growing along dir, folded along its middle and drooping at the tip.
function sprig(m, p, dir, size, slim, cell, col, out, r, droop = 0.18) {
  const v = unit(dir), a = r() * 6.283, side = unit(cross(v, unit([cos(a), 0.35, sin(a)]))), face = cross(side, v), fold = 0.16 + r() * 0.18
  const n = unit([out[0] + face[0] * 0.3, out[1] + face[1] * 0.3 + 0.12, out[2] + face[2] * 0.3])
  const P = (s, t) => [0, 1, 2].map((i) => p[i] + (side[i] * s * slim + v[i] * t - face[i] * (hypot(s, 0) * fold + t * t * droop * 0.5)) * size - (i === 1 ? t * t * droop * size : 0))
  const id = []
  for (const t of [0, 1]) for (const s of [-0.5, 0, 0.5]) id.push(m.vertex(P(s, t), n, cell + 0.5 + s * 0.985, 0.008 + t * 0.984, col))
  m.link(id[0], id[1], id[4], id[0], id[4], id[3], id[1], id[2], id[5], id[1], id[5], id[4])
}
// Limbs that divide until every group of sprigs has its twig.
function limb(wood, r, from, points, radius, sides, stop, thin) {
  const c = [0, 1, 2].map((i) => points.reduce((s, p) => s + p[i], 0) / points.length)
  if (points.length <= stop) { wood.bar(from, c, radius, thin, 3, BARK); return }
  const k = 0.42 + r() * 0.12, l = hypot(c[0] - from[0], c[1] - from[1], c[2] - from[2]), w = l * 0.09
  const at = [from[0] + (c[0] - from[0]) * k + (r() - 0.5) * w, from[1] + (c[1] - from[1]) * k + (r() - 0.2) * w, from[2] + (c[2] - from[2]) * k + (r() - 0.5) * w]
  // Split across the widest direction of the group.
  let seeds = [points[(r() * points.length) | 0], points[(r() * points.length) | 0]]
  if (points.length > stop * 9) seeds.push(points[(r() * points.length) | 0])
  let groups
  for (let step = 0; step < 4; step++) {
    groups = seeds.map(() => [])
    for (const p of points) { let b = 0, q = 1e9; seeds.forEach((s, i) => { const d = hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]); if (d < q) { q = d; b = i } }); groups[b].push(p) }
    seeds = groups.map((g, i) => (g.length ? [0, 1, 2].map((j) => g.reduce((s, p) => s + p[j], 0) / g.length) : seeds[i]))
  }
  groups = groups.filter((g) => g.length)
  const next = max(thin, radius * (groups.length > 1 ? 0.74 : 0.95))
  wood.bar(from, at, radius, next, sides, BARK)
  if (groups.length < 2) groups = [points.slice(0, points.length >> 1), points.slice(points.length >> 1)]
  for (const g of groups) limb(wood, r, at, g, max(thin, next * pow(g.length / points.length, 0.36)), max(3, sides - 1), stop, thin)
}
function trunk(wood, radius, height, top, lean = [0, 0], roots = 5) {
  const p = (t) => [lean[0] * t * t, height * t, lean[1] * t * t], N = 5
  for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; wood.bar(p(a), p(b), radius + (top - radius) * a, radius + (top - radius) * b, 11, BARK) }
  for (let i = 0; i < roots; i++) { const a = (i / roots) * 2 * PI + 0.4 + 0.3 * sin(i * 7); wood.bar([cos(a) * radius * 0.35, radius * 2.6, sin(a) * radius * 0.35], [cos(a) * radius * 2, -0.06, sin(a) * radius * 2], radius * 0.62, radius * 0.3, 6, BARK) }
  return p(1)
}
// Sprigs through a set of ellipsoids: densest near the surface, with the lumps and gaps of a real crown.
function crown(leaf, r, masses, o) {
  const tips = [], { count, size, tint, cell, slim = 1, q, up = 0.35, deep = 0.6, autumn = 0, clip = 0, droop } = o
  const total = masses.reduce((s, m) => s + m[3] * m[3], 0), z = size / sqrt(q)
  for (const [x, y, zz, a, b] of masses) {
    const n = max(6, round((count * q * a * a) / total))
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, g = i * 2.39996 + r() * 0.6, s = sqrt(1 - h * h), d = [cos(g) * s, h, sin(g) * s]
      const lump = 1 + (1 - clip) * 0.13 * (sin(d[0] * 5 + x * 3) + sin(d[1] * 6 + zz * 2) + sin(d[2] * 5.5 + y)), k = clip ? 0.93 + 0.07 * r() : deep + (1 - deep) * pow(r(), 0.45)
      const p = [x + d[0] * a * k * lump, y + d[1] * b * k * lump, zz + d[2] * a * k * lump]
      if (o.floor !== undefined && p[1] < o.floor) p[1] = o.floor + r() * 0.12
      // How deep the sprig sits in the whole crown: the inside is dark.
      let out = 0; for (const m of masses) out = max(out, 1 - hypot((p[0] - m[0]) / m[3], (p[1] - m[1]) / m[4], (p[2] - m[2]) / m[3]))
      const shade = (1 - min(0.68, out * 1.7)) * (0.74 + 0.26 * (h * 0.5 + 0.5)) * (0.84 + r() * 0.32), warm = r() < autumn ? [1.5, 1.05, 0.55] : [1 + (r() - 0.5) * 0.14, 1, 1 + (r() - 0.5) * 0.2]
      const dir = [d[0] + (r() - 0.5) * 0.9, d[1] * 0.6 + up + (r() - 0.5) * 0.6, d[2] + (r() - 0.5) * 0.9], l = z * (0.75 + r() * 0.5), v = unit(dir)
      const base = [p[0] - v[0] * l * 0.6, p[1] - v[1] * l * 0.6, p[2] - v[2] * l * 0.6]
      sprig(leaf, base, dir, l, slim, Array.isArray(cell) ? cell[i % cell.length] : cell, tint.map((t, j) => t * shade * warm[j]), d, r, droop)
      tips.push(base)
    }
  }
  return tips
}
// q: share of the sprigs that is drawn; fewer sprigs are drawn larger.
export function trees(q = 1) {
  const out = {}, stop = q > 0.6 ? 5 : q > 0.2 ? 7 : 12, far = q < 0.2
  { // Round-headed maple, cut every winter: a dense low ball on a straight stem, the tree of the promenade.
    const r = random(3), leaf = new Mesh(), wood = new Mesh(), top = trunk(wood, 0.095, 2.25, 0.075, [0.03, 0.02], 4)
    const tips = crown(leaf, r, [[0, 3.15, 0, 1.6, 1.05], [0.75, 3.0, 0.4, 0.95, 0.75], [-0.6, 3.05, -0.6, 1, 0.78], [-0.3, 3.1, 0.85, 0.85, 0.75]], { count: 1500, size: 0.42, tint: [0.62, 0.7, 0.42], cell: far ? [0, 1] : MAPLE, q, deep: 0.7, autumn: 0.04, floor: 2.28 })
    limb(wood, r, top, tips, 0.06, 6, stop, 0.006)
    out.globe = { leaf, wood }
  }
  { // Linden: tall street and park tree with several overlapping masses.
    const r = random(11), leaf = new Mesh(), wood = new Mesh(), top = trunk(wood, 0.22, 2.9, 0.17, [0.1, 0.05], 6)
    const tips = crown(leaf, r, [[0, 7.5, 0, 2.6, 2.3], [1.7, 6, 0.8, 1.9, 1.6], [-1.6, 5.8, 1, 1.9, 1.6], [0.2, 5.6, -1.8, 2, 1.6], [0.3, 9.6, 0.1, 1.55, 1.5], [1.2, 8.3, -1.1, 1.3, 1.2], [-1.2, 8.1, 0.9, 1.3, 1.2], [0.3, 4.6, 1.6, 1.4, 0.95]], { count: 3600, size: 0.62, tint: [0.68, 0.74, 0.44], cell: far ? [0, 1] : LINDEN, q, autumn: 0.03, up: 0.05, droop: 0.3 })
    limb(wood, r, top, tips, 0.16, 9, stop, 0.008)
    out.linden = { leaf, wood }
  }
  { // Slim upright hornbeam.
    const r = random(37), leaf = new Mesh(), wood = new Mesh(), top = trunk(wood, 0.16, 1.5, 0.13, [0.02, 0], 5)
    const tips = crown(leaf, r, Array.from({ length: 13 }, (_, k) => [0, 1.7 + k * 0.92, 0, 1.2 * pow(sin(((k + 1.4) / 15) * PI), 0.6), 0.95]), { count: 2600, size: 0.46, tint: [0.6, 0.68, 0.42], cell: far ? ROSETTE : OVAL, q, up: 0.8, deep: 0.55 })
    limb(wood, r, top, tips, 0.12, 7, stop, 0.007)
    out.column = { leaf, wood }
  }
  { // Clipped yew bush.
    const r = random(41), leaf = new Mesh(), wood = new Mesh()
    wood.lathe(0, 0, 0, [[1.45, 0], [1.6, 0.6], [1.3, 1.45], [0.6, 2.0], [0, 2.08]], 18, [0.11, 0.155, 0.075])
    crown(leaf, r, [[0, 0.9, 0, 1.78, 1.36]], { count: 3000, size: 0.3, tint: [0.62, 0.72, 0.46], cell: YEW, slim: 0.72, q, clip: 1, up: 0.15, floor: 0.04 })
    out.dome = { leaf, wood }
  }
  // Spruce and old yew: whorls of boughs that sag under their own weight, each with side sprays and hanging twigs.
  const conifer = (seed, H, wide, slope, rows, tint, core) => {
    const r = random(seed), leaf = new Mesh(), wood = new Mesh(), whorls = round(rows * max(0.62, sqrt(q))), z = min(1.7, 1 / sqrt(max(q, 0.3)))
    trunk(wood, 0.2, H * 0.96, 0.015, [0.05, 0], 5)
    for (let k = 0; k < whorls; k++) {
      const t = k / whorls, y = 0.55 + (H - 0.8) * t, R = wide * pow(1 - t, slope) + 0.16, n = max(4, round((4 + R * 2.6) * max(0.7, sqrt(q))))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + k * 1.3 + r() * 0.4, c = cos(a), s = sin(a), l = R * (0.8 + r() * 0.35), rise = t > 0.75 ? 0.5 : 0
        const at = (f) => [c * f, y + rise * f - f * f * 0.09 + pow(f / R, 3) * 0.22, s * f]
        if (q > 0.2) { wood.bar(at(0), at(l * 0.5), 0.02 + R * 0.008, 0.016, 4, BARK); wood.bar(at(l * 0.5), at(l * 0.95), 0.016, 0.005, 3, BARK) }
        for (let f = l * 0.98; f > 0.12; f -= 0.36 * z) {
          const edge = f / R, dark = (0.4 + 0.6 * edge) * (0.75 + r() * 0.4), young = edge > 0.85 ? 1.15 : 1, col = [tint[0] * dark * young, tint[1] * dark * young, tint[2] * dark], o = [c * 0.8, 0.55, s * 0.8], len = min(0.8, 0.34 + R * 0.24) * z
          for (const w of [-1, 1]) sprig(leaf, at(max(0, f - len * 0.45)), [c * 0.9 - s * w * 0.75, 0.02 + r() * 0.12, s * 0.9 + c * w * 0.75], len, 0.6, YEW, col, o, r, 0.25)
          sprig(leaf, at(f * 0.98), [c * 0.4 + (r() - 0.5) * 0.6, -0.9, s * 0.4 + (r() - 0.5) * 0.6], len * 0.85, 0.55, YEW, col.map((v) => v * 0.78), o, r, 0)
        }
      }
    }
    if (core) wood.lathe(0, 0, 0, [0, 0.2, 0.4, 0.6, 0.78].map((t) => [core * (0.78 - t) * 1.28 * wide, 0.5 + H * 0.94 * t]), 14, [0.1, 0.14, 0.065])
    return { leaf, wood }
  }
  out.spruce = conifer(23, 13, 2.9, 0.82, 44, [0.56, 0.72, 0.5], 0.34)
  { // Purple-leaved plum: low, broad, dark red.
    const r = random(91), leaf = new Mesh(), wood = new Mesh(), top = trunk(wood, 0.13, 1.75, 0.1, [0.06, 0.03], 5)
    const tips = crown(leaf, r, [[0, 3.7, 0, 1.7, 1.35], [1.1, 3.1, 0.5, 1.25, 1], [-1, 3.2, 0.6, 1.25, 1], [0.1, 3, -1.2, 1.3, 0.95], [0.2, 4.7, 0.1, 1.1, 0.9]], { count: 2600, size: 0.5, tint: [0.62, 0.22, 0.27], cell: far ? [0, 1] : LINDEN, q, deep: 0.6, floor: 1.9 })
    limb(wood, r, top, tips, 0.09, 7, stop, 0.007)
    out.plum = { leaf, wood }
  }
  { // Black pine: a bare leaning trunk, long boughs that carry flat cushions of dark needles, storey above storey with sky between.
    const r = random(83), leaf = new Mesh(), wood = new Mesh(), lean = [1.5, 0.5], H = 13, on = (y) => { const t = y / H; return [lean[0] * t * t, y, lean[1] * t * t] }
    trunk(wood, 0.27, H, 0.05, lean, 6)
    const boughs = Array.from({ length: 19 }, (_, k) => { const t = k / 18, y = 4.4 + t * 8.2; return { y, a: k * 2.39996 + r() * 0.5, l: (3.7 - 2.7 * pow(t, 1.35)) * (0.72 + r() * 0.42), rise: -0.1 + t * 0.55 } }), masses = []
    for (const b of boughs) {
      const o = on(b.y), P = (f, w = 0) => [o[0] + cos(b.a) * b.l * f - sin(b.a) * w, o[1] + b.rise * b.l * f + 0.12 * f * f * b.l, o[2] + sin(b.a) * b.l * f + cos(b.a) * w], g = 0.085 - 0.045 * (b.y / H)
      wood.bar(o, P(0.45), g, g * 0.75, 6, BARK); wood.bar(P(0.45), P(0.95), g * 0.75, 0.018, 5, BARK)
      const own = [[P(1), 0.95], [P(0.72, 0.62), 0.8], [P(0.66, -0.66), 0.78]]; if (b.l > 2.2) own.push([P(0.42, 0.2), 0.62])
      own.forEach(([p, w], i) => { const s = w * (0.75 + b.l * 0.13); masses.push([p[0], p[1] + 0.16, p[2], s, s * 0.5]); if (i) wood.bar(P(i === 3 ? 0.2 : 0.45), p, 0.028, 0.01, 4, BARK) })
    }
    masses.push([...on(H).map((v, i) => v + (i === 1 ? 0.1 : 0)), 0.85, 0.7])
    crown(leaf, r, masses, { count: 9000, size: 0.52, tint: [0.6, 0.64, 0.28], cell: q < 0.6 ? [0, 1] : [YEW, YEW, ROSETTE], slim: 1, q: max(q, 0.5), up: 0.55, deep: 0.25 })
    out.pine = { leaf, wood }
  }
  out.yew = conifer(31, 9, 3.7, 0.62, 30, [0.62, 0.76, 0.44], 0.62)
  { // Low spreading juniper: arching sprays from the middle, layer above layer.
    const r = random(53), leaf = new Mesh(), wood = new Mesh(), n = round(300 * q), z = 0.44 / sqrt(max(q, 0.2))
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, f = sqrt((i + 0.5) / n), R = f * 1.05, lift = 0.16 + (1 - f) * 0.5 + r() * 0.12, d = [cos(a), 0, sin(a)], shade = (0.55 + 0.45 * r()) * (0.8 + 0.3 * f), tip = r() < 0.3 ? 1.18 : 1
      const p = [d[0] * (R - 0.25), lift - 0.08, d[2] * (R - 0.25)]
      sprig(leaf, p, [d[0] + (r() - 0.5) * 0.8, 0.34 + (1 - f) * 0.7 + r() * 0.25, d[2] + (r() - 0.5) * 0.8], z * (0.75 + r() * 0.5), 0.62, YEW, [0.66 * shade * tip, 0.8 * shade * tip, 0.7 * shade], [d[0] * f * 0.8, 0.75, d[2] * f * 0.8], r, 0.35)
      if (q > 0.6 && i % 6 === 0) wood.bar([0, 0, 0], p, 0.012, 0.004, 3, BARK)
    }
    wood.lathe(0, 0, 0, [[0.9, 0.0], [0.72, 0.2], [0.35, 0.38], [0, 0.42]], 9, [0.05, 0.07, 0.035])
    out.juniper = { leaf, wood }
  }
  { // One length of clipped privet hedge.
    const r = random(61), leaf = new Mesh(), wood = new Mesh(), n = round(420 * q), z = 0.21 / sqrt(max(q, 0.12))
    wood.box(-0.26, 0, -0.42, 0.26, 0.86, 0.42, [0.05, 0.07, 0.03])
    for (let i = 0; i < n; i++) {
      const f = r(), u = r(), o = f < 0.36 ? [0, 1, 0] : f < 0.68 ? [-1, 0, 0] : [1, 0, 0], p = o[1] ? [(r() - 0.5) * 0.6, 0.86, (u - 0.5) * 0.88] : [o[0] * 0.26, 0.04 + r() * 0.84, (u - 0.5) * 0.88], s = (o[1] ? 1 : 0.55 + p[1] * 0.45) * (0.7 + r() * 0.4)
      sprig(leaf, p, [o[0] * 0.7 + (r() - 0.5) * 0.7, 0.75, (r() - 0.5) * 0.9], z * (0.7 + r() * 0.6), 1, OVAL, [0.6 * s, 0.74 * s, 0.44 * s], [o[0], o[1] + 0.25, 0], r)
    }
    out.hedge = { leaf, wood }
  }
  { // Tower of petunias in its tub.
    const r = random(71), leaf = new Mesh(), stone = new Mesh(), n = round(420 * max(q, 0.25)), z = 0.26 / sqrt(max(q, 0.25))
    stone.lathe(0, 0, 0, [[0.34, 0], [0.36, 0.05], [0.42, 0.42], [0.47, 0.44], [0.47, 0.5], [0.42, 0.5], [0.4, 0.46], [0, 0.46]], 28, [0.33, 0.3, 0.27])
    for (let i = 0; i < n; i++) {
      const t = i / n, y = 0.42 + t * 1.38, R = 0.5 * pow(1 - t, 0.55) + 0.04, a = i * 2.39996, green = r() < 0.34, s = 0.75 + r() * 0.35, d = [cos(a) * 0.9, 0.42, sin(a) * 0.9]
      sprig(leaf, [cos(a) * R * 0.86, y - 0.06, sin(a) * R * 0.86], [d[0], 0.25 + (r() - 0.5) * 0.7, d[2]], z * (0.8 + r() * 0.5), 1, green ? OVAL : PETUNIA, green ? [0.6 * s, 0.75 * s, 0.4 * s] : [s, (0.16 + r() * 0.25) * s, (0.5 + r() * 0.2) * s], d, r, 0.3)
    }
    out.flowers = { leaf, stone }
  }
  return out
}
