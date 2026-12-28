// Street furniture, trees, wires, markings and monuments. Pure geometry: returns meshes and instance lists.
import { Mesh, random } from "./geometry.js"
import { onBank, inPark, raised, point, level, STEPS, FENCE, LENGTH, FLAT, BANK, BASIN } from "./terrain.js"
import { fenceBay, figures } from "./park.js"

const GREEN = [0.05, 0.13, 0.1], IRON = [0.07, 0.07, 0.08], STONE = [0.72, 0.66, 0.55]

// ---- Trees: crossed twig cards whose normals point away from the crown, so the crown is lit as one soft volume.
function card(m, p, size, n, cell, col, r, up, slim = 1) {
  const a = r() * 6.283, tilt = (r() - 0.5) * 1.1
  let u = [Math.cos(a), tilt * 0.4, Math.sin(a)], v = [-Math.sin(a) * tilt, 1, Math.cos(a) * tilt]
  if (up) { const l = Math.hypot(up[0], up[1], up[2]); v = up.map((x) => x / l); u = [-Math.sin(a), 0, Math.cos(a)] }
  const P = (s, t) => [p[0] + (u[0] * s * slim + v[0] * t) * size, p[1] + (u[1] * s * slim + v[1] * t) * size, p[2] + (u[2] * s * slim + v[2] * t) * size]
  const i = m.vertex(P(-0.5, -0.5), n, cell + 0.01, 0.01, col)
  m.vertex(P(0.5, -0.5), n, cell + 0.99, 0.01, col); m.vertex(P(0.5, 0.5), n, cell + 0.99, 0.99, col); m.vertex(P(-0.5, 0.5), n, cell + 0.01, 0.99, col)
  m.index.push(i, i + 1, i + 2, i, i + 2, i + 3)
}
function crown(m, r, c, rad, count, size, tint, cell = -1, slim = 1) {
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + r() * 0.5, s = Math.sqrt(1 - y * y), k = 0.62 + 0.38 * Math.sqrt(r())
    const d = [Math.cos(a) * s, y, Math.sin(a) * s], p = d.map((v, j) => c[j] + v * rad[j] * k)
    const shade = (0.42 + 0.58 * ((k - 0.62) / 0.38)) * (0.72 + 0.28 * (y * 0.5 + 0.5)) * (0.86 + r() * 0.28)
    const n = [d[0], d[1] * 0.9 + 0.25, d[2]], l = Math.hypot(...n)
    card(m, p, size * (0.8 + r() * 0.5), n.map((v) => v / l), cell < 0 ? i % 2 : cell, tint.map((v) => v * shade), r, slim < 1 ? [d[0] + (r() - 0.5) * 0.9, 0.35 + d[1] * 0.6 + (r() - 0.5) * 0.7, d[2] + (r() - 0.5) * 0.9] : undefined, slim)
  }
}
export function trees() {
  const bark = [0.62, 0.52, 0.44], out = {}
  { // Globe maple: small round head on a straight stem, the tree of the promenade.
    const r = random(3), leaf = new Mesh(), wood = new Mesh()
    wood.bar([0, -0.1, 0], [0.02, 2.3, 0], 0.1, 0.075, 8, bark)
    for (let i = 0; i < 6; i++) { const a = i * 1.05; wood.bar([0.02, 2.2, 0], [Math.cos(a) * 0.85, 3.0 + r() * 0.5, Math.sin(a) * 0.85], 0.045, 0.015, 5, bark) }
    crown(leaf, r, [0, 3.15, 0], [1.55, 1.15, 1.55], 190, 0.85, [0.72, 0.8, 0.5])
    out.globe = { leaf, wood }
  }
  { // Linden: tall street and park tree with several overlapping masses.
    const r = random(11), leaf = new Mesh(), wood = new Mesh()
    wood.bar([0, -0.2, 0], [0.1, 3.4, 0.05], 0.24, 0.17, 10, bark)
    for (const [x, y, z, a, n] of [[0, 7.6, 0, 2.7, 210], [1.7, 6, 0.8, 2.0, 120], [-1.6, 5.9, 1, 2.0, 120], [0.2, 5.7, -1.8, 2.1, 120], [0.3, 9.6, 0.1, 1.7, 90]]) {
      wood.bar([0.1, 3.2, 0.05], [x * 0.8, y - 0.4, z * 0.8], 0.13, 0.03, 6, bark)
      crown(leaf, r, [x, y, z], [a, a * 0.85, a], n, 1.45, [0.8, 0.84, 0.5])
    }
    out.linden = { leaf, wood }
  }
  { // Old yew: broad dark cone. Column: slim fastigiate tree. Dome: clipped bush.
    const r = random(31), inner = [0.1, 0.15, 0.07]
    const make = (name, blobs, cell, size, tint, core, trunk, slim = 1) => {
      const leaf = new Mesh(), wood = new Mesh()
      if (trunk) wood.bar([0, -0.2, 0], [0, trunk[1], 0], trunk[0], trunk[0] * 0.5, 9, bark)
      if (core) wood.lathe(0, 0, 0, core, 12, inner)
      for (const [x, y, z, a, b, n] of blobs) {
        if (slim < 1) crown(leaf, r, [x * 0.86, y - 0.1, z * 0.86], [a * 0.8, b * 0.85, a * 0.8], Math.round(n * 0.55), size * 1.25, tint.map((v) => v * 0.5), cell)
        crown(leaf, r, [x, y, z], [a, b, a], n, size, tint, cell, slim)
      }
      out[name] = { leaf, wood }
    }
    const yew = []; for (let k = 0; k < 11; k++) { const t = k / 11, R = 4.6 * Math.pow(1 - t, 0.75), n = k ? Math.max(1, Math.round(6 * (1 - t))) : 6; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + k * 0.7; yew.push([Math.cos(a) * R * 0.62, 1.1 + t * 7.4, Math.sin(a) * R * 0.62, 0.9 + R * 0.42, 1.0, 84]) } }
    make("yew", yew, 3, 0.85, [0.6, 0.74, 0.46], [[1.5, 1.2], [1.4, 2.5], [0.8, 5], [0.1, 7]], [0.35, 2], 0.6)
    make("column", Array.from({ length: 13 }, (_, k) => [0, 1.6 + k * 0.92, 0, 1.25 * Math.pow(Math.sin(((k + 1.4) / 15) * Math.PI), 0.6), 0.95, 60]), 0, 0.72, [0.66, 0.74, 0.42], [[0.5, 1], [0.75, 5], [0.4, 11], [0, 12.8]], [0.16, 3])
    make("dome", [[0, 1.05, 0, 1.75, 1.25, 900], [0, 0.55, 0, 1.8, 0.6, 320]], 3, 0.46, [0.72, 0.9, 0.52], [[1.2, 0], [1.3, 0.7], [1.0, 1.4], [0.4, 1.8], [0, 1.85]], null, 0.75)
  }
  { // Spruce: whorls of drooping boughs.
    const r = random(23), leaf = new Mesh(), wood = new Mesh(), H = 13
    wood.bar([0, -0.2, 0], [0, H * 0.95, 0], 0.2, 0.02, 8, bark)
    for (let k = 0; k < 34; k++) {
      const t = k / 34, y = 0.7 + (H - 0.9) * t, R = 2.9 * Math.pow(1 - t, 0.8) + 0.2, n = Math.max(4, Math.round(4 + R * 3.6))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + k * 1.3 + r() * 0.4, c = Math.cos(a), s = Math.sin(a), q = R * (0.8 + r() * 0.35)
        for (let f = q; f > 0.15; f -= 0.62) {
          const edge = f / R, dark = (0.45 + 0.55 * edge) * (0.75 + r() * 0.35), l = 1.0 + r() * 0.35
          const at = [c * f, y - f * 0.3 + Math.max(0, edge - 0.7) * 0.4, s * f], z = Math.min(l, 0.5 + R * 0.6), n = [c * 0.8, 0.6, s * 0.8], tint = [0.62 * dark, 0.86 * dark, 0.86 * dark]
          card(leaf, at, z * 1.2, n, 3, tint, r, [c + (r() - 0.5) * 0.7, -0.15 + r() * 0.3, s + (r() - 0.5) * 0.7], 0.55)
          // Hanging twigs, facing outwards, close the gaps between the whorls.
          card(leaf, [at[0], at[1] - 0.22, at[2]], z * 0.95, n, 3, tint.map((v) => v * 0.85), () => a / 6.283 + 0.02 * r(), [c * 0.55 + (r() - 0.5) * 0.5, -0.85, s * 0.55 + (r() - 0.5) * 0.5], 0.7)
        }
      }
    }
    out.spruce = { leaf, wood }
  }
  { // Low juniper and flowers.
    const r = random(31), leaf = new Mesh()
    for (let i = 0; i < 80; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 1.1, d = [Math.cos(a) * q, 0.12 + (1.25 - q) * 0.42, Math.sin(a) * q]; card(leaf, d, 0.5, [d[0] * 0.5, 0.85, d[2] * 0.5], 3, [0.5, 0.62, 0.46].map((v) => v * (0.7 + r() * 0.3)), r, [Math.cos(a), 0.35, Math.sin(a)]) }
    out.juniper = { leaf }
    const cone = new Mesh(), pot = new Mesh()
    pot.lathe(0, 0, 0, [[0.34, 0], [0.42, 0.42], [0.46, 0.44], [0.46, 0.5], [0, 0.5]], 14, [0.33, 0.3, 0.27])
    for (let i = 0; i < 130; i++) { const t = i / 130, y = 0.45 + t * 1.35, R = 0.52 * Math.pow(1 - t, 0.55) + 0.06, a = i * 2.4, pink = r() < 0.16 ? [0.3, 0.55, 0.25] : [1, 0.16 + r() * 0.25, 0.5 + r() * 0.2]; card(cone, [Math.cos(a) * R, y, Math.sin(a) * R], 0.4, [Math.cos(a) * 0.9, 0.42, Math.sin(a) * 0.9], pink[0] < 0.5 ? i % 2 : 2, pink, r) }
    out.flowers = { leaf: cone, stone: pot }
  }
  return out
}

// ---- Furniture
export function furniture() {
  // Slatted bench on cast-iron sides, and the same without a back.
  const bench = { wood: new Mesh(), metal: new Mesh() }, stool = { wood: new Mesh(), metal: new Mesh() }, slat = [0.4, 0.21, 0.11]
  const seat = [[-0.2, 0.425], [-0.115, 0.432], [-0.03, 0.44], [0.055, 0.448], [0.14, 0.455], [0.22, 0.45]], back = [[-0.262, 0.56], [-0.29, 0.67], [-0.32, 0.78], [-0.352, 0.89]]
  for (const [i, [z, y]] of seat.entries()) for (const b of [bench, stool]) b.wood.slat([-0.92, y, z], [0.92, y, z], [0, 0.034 + (i === 5 ? 0.004 : 0), 0], [0, 0, 0.068], slat.map((v) => v * (0.92 + 0.05 * ((i * 7) % 4))))
  for (const [i, [z, y]] of back.entries()) bench.wood.slat([-0.92, y, z], [0.92, y, z], [0, 0.088, -0.026], [0, 0.007, 0.028], slat.map((v) => v * (0.94 + 0.05 * ((i * 5) % 3))))
  const run = (m, x, pts, r) => { for (let i = 0; i < pts.length - 1; i++) m.bar([x, pts[i][1], pts[i][0]], [x, pts[i + 1][1], pts[i + 1][0]], r, r, 8, IRON) }
  for (const x of [-0.74, 0.74]) {
    for (const b of [bench, stool]) {
      run(b.metal, x, [[-0.3, 0.02], [-0.23, 0.06], [-0.185, 0.2], [-0.2, 0.33], [-0.23, 0.4], [-0.05, 0.415], [0.12, 0.43], [0.23, 0.42], [0.2, 0.3], [0.2, 0.17], [0.25, 0.05], [0.31, 0.02]], 0.019)
      run(b.metal, x, [[-0.185, 0.2], [-0.06, 0.27], [0.08, 0.27], [0.2, 0.2]], 0.012)
    }
    run(bench.metal, x, [[-0.23, 0.4], [-0.275, 0.55], [-0.335, 0.74], [-0.385, 0.94], [-0.41, 0.99]], 0.018)
    run(bench.metal, x, [[-0.3, 0.63], [-0.12, 0.655], [0.06, 0.65], [0.17, 0.615], [0.2, 0.55], [0.17, 0.48], [0.19, 0.42]], 0.016)
  }
  const lamp = { metal: new Mesh(), lamp: new Mesh() }, L = lamp.metal
  L.lathe(0, 0, 0, [[0.24, 0], [0.24, 0.1], [0.17, 0.16], [0.17, 0.75], [0.2, 0.8], [0.12, 0.95], [0.1, 1.1], [0.09, 3.2], [0.12, 3.25], [0.075, 3.35], [0.06, 6.3], [0.1, 6.36], [0.03, 6.5], [0.05, 6.62], [0, 6.75]], 12, GREEN)
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI; pts.push([s * (0.36 - 0.36 * Math.cos(t)), 6.05 + 0.42 * Math.sin(t), 0]) }
    for (let i = 0; i < 8; i++) L.bar(pts[i], pts[i + 1], 0.028, 0.028, 6, GREEN)
    L.bar([0, 5.7, 0], [s * 0.4, 6.05, 0], 0.015, 0.015, 5, GREEN)
    L.lathe(s * 0.72, 5.68, 0, [[0.27, 0], [0.24, 0.1], [0.1, 0.24], [0.05, 0.38]], 14, GREEN)
    lamp.lamp.lathe(s * 0.72, 5.5, 0, [[0, 0], [0.12, 0.04], [0.19, 0.18]], 12, [1, 0.96, 0.88])
  }
  const globe = { metal: new Mesh(), lamp: new Mesh() }
  globe.metal.lathe(0, 0, 0, [[0.11, 0], [0.11, 0.25], [0.05, 0.3], [0.045, 2.6], [0.1, 2.65]], 10, IRON)
  globe.lamp.lathe(0, 2.65, 0, [[0.08, 0], [0.16, 0.05], [0.22, 0.13], [0.24, 0.23], [0.22, 0.33], [0.15, 0.42], [0, 0.47]], 20, [1, 0.99, 0.95])
  const fence = { metal: new Mesh() }; fenceBay(fence.metal)
  const bin = { metal: new Mesh() }; bin.metal.lathe(0, 0, 0, [[0.19, 0.12], [0.21, 0.8], [0.23, 0.82], [0.17, 0.84], [0.15, 0.6], [0, 0.6]], 14, GREEN); bin.metal.lathe(0, 0, 0, [[0.05, 0], [0.05, 0.14]], 6, IRON)
  const bollard = { metal: new Mesh() }; bollard.metal.lathe(0, 0, 0, [[0.09, 0], [0.07, 0.1], [0.06, 0.75], [0.08, 0.78], [0.05, 0.88], [0, 0.92]], 10, IRON)
  const cafe = { metal: new Mesh(), wood: new Mesh(), cloth: new Mesh() }
  cafe.wood.lathe(0, 0.72, 0, [[0.38, 0], [0.38, 0.03], [0, 0.03]], 18, [0.5, 0.32, 0.2])
  cafe.metal.lathe(0, 0, 0, [[0.24, 0], [0.24, 0.03], [0.03, 0.06], [0.03, 2.35]], 10, IRON)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283, P = (t, R, y) => [Math.cos(t) * R, y, -Math.sin(t) * R]; const c = [0.86, 0.8, 0.68]; cafe.cloth.tri(P(a, 1.55, 2.12), P(b, 1.55, 2.12), [0, 2.62, 0], [Math.cos((a + b) / 2) * 0.3, 0.95, -Math.sin((a + b) / 2) * 0.3], [[0, 0], [1, 0], [0.5, 1]], c); cafe.cloth.tri(P(b, 1.55, 2.12), P(a, 1.55, 2.12), [0, 2.62, 0], [0, -1, 0], [[0, 0], [1, 0], [0.5, 1]], c.map((v) => v * 0.7)); cafe.cloth.quad(P(a, 1.55, 1.93), P(b, 1.55, 1.93), P(b, 1.55, 2.12), P(a, 1.55, 2.12), c) }
  for (const a of [0.4, 2.5, 4.6]) {
    const c = Math.cos(a), s = Math.sin(a), T = (x, y, z) => [c * (0.78 + x) - s * z, y, s * (0.78 + x) + c * z]
    for (const [x, z] of [[-0.19, -0.19], [-0.19, 0.19]]) cafe.metal.bar(T(x, 0, z), T(x, 0.45, z), 0.012, 0.012, 5, IRON)
    for (const z of [-0.19, 0.19]) cafe.metal.bar(T(0.19, 0, z), T(0.25, 0.88, z), 0.012, 0.012, 5, IRON)
    cafe.wood.quad(T(-0.21, 0.46, 0.21), T(0.21, 0.46, 0.21), T(0.21, 0.46, -0.21), T(-0.21, 0.46, -0.21), slat)
    for (const y of [0.62, 0.74]) { cafe.wood.quad(T(0.21, y, -0.2), T(0.21, y, 0.2), T(0.22, y + 0.08, 0.2), T(0.22, y + 0.08, -0.2), slat); cafe.wood.quad(T(0.225, y, 0.2), T(0.225, y, -0.2), T(0.235, y + 0.08, -0.2), T(0.235, y + 0.08, 0.2), slat) }
  }
  return { bench, stool, lamp, globe, bin, fence, bollard, cafe }
}

// ---- Placement
export function matrix(x, y, z, yaw = 0, s = 1, sy = s) { const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s; return [c, 0, -n, 0, 0, sy, 0, 0, n, 0, c, 0, x, y, z, 1] }
export function along(line, step, f, start = step / 2) {
  let next = start, at = 0
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz)
    while (next <= at + l) { const t = (next - at) / l; f(a[0] + dx * t, a[1] + dz * t, dx / l, dz / l); next += step }
    at += l
  }
}
const near = (p, list, d) => list.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < d)

const ROUND = [[96, 87], [100, 95], [102.6, 106], [105, 113], [108, 121.5], [110.5, 126], [114, 133], [117, 140], [121, 147], [122, 155], [125.7, 163], [72.5, 33.6], [76.6, 39.4], [78.3, 51], [58.7, 2.4], [55.8, -3.4], [52.3, -13.2], [49.7, -20.7], [46.5, -29.4], [43.4, -37.5], [40.7, -49.6], [37.9, -57.7], [42, 126], [50, 140], [54, 146], [88, 190], [92, 197],
  [-19, -217.6], [-7.7, -184.6], [-5.2, -177], [-2, -167], [0.9, -159], [4.6, -149.5], [5.3, -141.7], [8.7, -133.8], [11.9, -125], [14.4, -117.6], [20.5, -102.5], [23, -96], [26.6, -87.7], [30.3, -80.4], [32.7, -74], [-25.6, -70.6], [-24.9, -62],
  [151.7, 217], [160.3, 234], [165.2, 249], [171.3, 255], [174.2, 263.8], [180.4, 274.8], [182.3, 278.5], [214.2, 339.7], [219, 347], [222.7, 358], [226.4, 365.4], [233.8, 374], [242.3, 387.5], [246, 396], [251, 403], [159, 276], [164, 282], [230.8, 400.4], [235, 407], [246, 429]]
export function place(city, world) {
  const items = {}, add = (kind, x, z, yaw = 0, s = 1, radius = 0, sy = s) => { (items[kind] ||= []).push(...matrix(x, raised(x, z), z, yaw, s, sy)); if (radius) world.addCircle(x, z, radius) }
  const clear = (x, z, r) => world.height(x, z) >= 0 && !onBank(x, z) && world.free(x, z, r), r = random(77), taken = []
  const put = (kind, x, z, yaw, s, radius, need = 0.6, gap = 1.5) => { if (!clear(x, z, need) || near([x, z], taken, gap)) return false; taken.push([x, z]); add(kind, x, z, yaw, s, radius); return true }
  // The fountain park: every tree and clipped bush seen on the aerial photograph.
  for (const [kind, x, z, s, sy, radius] of [["yew", 70.4, 105, 1.08, 1.05, 0.7], ["column", 42.3, 93.6, 1, 1, 0.5], ["linden", 67.6, 79.6, 0.85, 0.9, 0.3], ["dome", 54.4, 91.0, 0.95, 1.15, 1.7], ["dome", 59.2, 87.4, 0.9, 1.05, 1.6], ["dome", 45.4, 99.8, 0.65, 0.6, 1.1], ["yew", 74.6, 135.3, 0.62, 0.72, 0.5], ["dome", 88, 135.2, 1.25, 1.3, 2.2], ["dome", 81.4, 142.2, 1.3, 1.45, 2.3], ["linden", 91.4, 143.2, 0.8, 0.72, 0.3], ["linden", 84.6, 147.4, 0.62, 0.55, 0.3], ["spruce", 60.7, 106.4, 0.24, 0.24, 0.3], ["spruce", 80.9, 101.6, 0.2, 0.22, 0.3], ["dome", 80.6, 123.4, 0.42, 0.5, 0.7], ["dome", 69, 126.6, 0.4, 0.42, 0.7], ["dome", 85.4, 128.3, 0.45, 0.5, 0.8]]) { taken.push([x, z]); add(kind, x, z, r() * 6, s, radius, sy) }
  // Low shrubs between the fence and the outer paths.
  for (const [a, b, o] of [[[42.6, 102.4], [73.8, 148.4], 0], [[77, 90.5], [100.6, 146], 0]]) along([a, b], 1.7, (x, z) => { const q = Math.sin(x * 0.9 + z * 0.4) + Math.sin(z * 0.31); if (q > -0.25) add("juniper", x + (r() - 0.5) * 0.7, z + (r() - 0.5) * 0.7, r() * 6, 0.75 + r() * 0.35, 0, 0.75 + r() * 0.45) })
  for (const line of FENCE) along(line, 1.9, (x, z, dx, dz) => { add("fence", x, z, Math.atan2(-dz, dx)); for (const k of [-0.7, -0.35, 0, 0.35, 0.7]) world.addCircle(x + dx * k, z + dz * k, 0.17) })
  // Juniper on the bank below the raised houses.
  for (let s = 1; s < LENGTH; s += 0.95) if (level(s) > 0.25) for (const d of [FLAT + 0.75, FLAT + 1.75, BANK - 0.55]) if (!STEPS.some((q) => Math.abs(s - q.s) < q.w + 0.9)) { const [x, z] = point(s + (r() - 0.5) * 0.4, d); if (r() > 0.1) add("juniper", x, z, r() * 6, 0.85 + r() * 0.35, 0, 0.62 + r() * 0.3) }
  for (const q of STEPS) for (const o of [-1, 1]) for (const d of [FLAT, FLAT + 1.6, BANK]) { const [x, z] = point(q.s + o * q.w, d); world.addCircle(x, z, 0.2) }
  // Surveyed trees: conifers where the map says needle-leaved, small round maples along the western pavement, lindens elsewhere.
  for (const [x, z, needle] of city.trees) {
    if (inPark(x, z) || onBank(x, z)) continue
    const s = 0.88 + r() * 0.28
    taken.push([x, z])
    if (needle) add("spruce", x, z, r() * 6, x < 60 && x > 50 && z < 60 ? 1.12 : 0.5 + r() * 0.35, 0.3)
    else if (x < -8 || z < -80 || (x < 60 && z > 60)) add("globe", x, z, r() * 6, s * 1.05, 0.16)
    else add("linden", x, z, r() * 6, s * 0.78, 0.25)
  }
  // Main carriageway: twin lanterns on both kerbs with the trolleybus wires hung between them.
  const wires = new Mesh(), main = city.roads.filter((q) => q.wire && q.p.some((p) => Math.abs(p[0]) < 240 && p[1] > -300 && p[1] < 420)), dark = [0.03, 0.03, 0.035], poles = []
  for (const q of main) {
    for (const o of [-2.05, -1.45, 1.45, 2.05]) for (let i = 0; i < q.p.length - 1; i++) {
      const [a, b] = [q.p[i], q.p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * o, nz = ((b[0] - a[0]) / l) * o
      wires.bar([a[0] + nx, 5.75, a[1] + nz], [b[0] + nx, 5.75, b[1] + nz], 0.009, 0.009, 3, dark)
    }
    along(q.p, 29, (x, z, dx, dz) => {
      const ends = []
      for (const s of [-1, 1]) for (const off of [0.75, 1.5, 2.4]) {
        const px = x - dz * s * (q.w / 2 + off), pz = z + dx * s * (q.w / 2 + off)
        if (near([px, pz], city.crossings, 3.2) || !put("lamp", px, pz, Math.atan2(-dx, -dz) + Math.PI / 2, 1, 0.2, 0.3, 1.2)) continue
        poles.push([px, pz]); ends.push([px, pz]); break
      }
      if (ends.length === 2) {
        const [a, b] = ends, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        wires.bar([a[0], 6.05, a[1]], [mid[0], 5.82, mid[1]], 0.006, 0.006, 3, dark); wires.bar([mid[0], 5.82, mid[1]], [b[0], 6.05, b[1]], 0.006, 0.006, 3, dark)
      }
    })
  }
  // Promenade lanterns and round trees, positions read off the aerial photograph.
  for (const [x, z] of [[41.3, 111], [65.6, 147], [89.3, 178], [87, 69.5], [67, 18.6], [124.8, 211], [130.9, 236.8], [192, 289.5], [-13, 62], [-24, 10], [-27, -30], [-27.5, -75], [-27, -125], [-27.5, -165]]) put("lamp", x, z, x > 0 ? 0.55 : 0.1, 1, 0.2, 0.3, 1)
  for (const [x, z] of ROUND) put("globe", x, z, r() * 6, 0.92 + r() * 0.3, 0.16, 0.25, 2.2)
  const walk = city.axis.filter((l) => l.length > 9)
  for (const l of walk) along(l, 24, (x, z, dx, dz) => { for (const o of [5.2, -5.2]) if (put("globe-lamp", x - dz * o, z + dx * o, 0, 1, 0.12, 0.8, 3)) break })
  for (const [x, z, yaw, bare] of city.benches) if (world.height(x, z) >= 0 && !onBank(x, z) && !world.contact(x, z, 0.35)) { add(bare ? "stool" : "bench", x, z, yaw); for (const k of [-0.6, 0, 0.6]) world.addCircle(x + Math.cos(yaw) * k, z - Math.sin(yaw) * k, 0.28); taken.push([x, z]) }
  for (const [x, z] of city.bins) add("bin", x, z, 0, 1, 0.22)
  for (const [x, z] of city.bollards) add("bollard", x, z, 0, 1, 0.1)
  // Flower towers around the church and the town hall.
  for (const [x, z] of [[25.1, 53.9], [38.1, 55.9], [51.6, 59.1], [28.3, 71.4], [32.4, 85.1], [30.5, 118], [22.5, 124.5], [93.2, 158], [101.6, 166]]) put("flowers", x, z, r() * 6, 1.05, 0.5, 0.6, 1.4)
  // Juniper along the lawns' edges.
  for (const g of city.ground.grass) {
    const c = g.r[0]
    if (c[0] < -60 || c[0] > 140 || c[1] < -220 || c[1] > 230) continue
    let len = 0; for (let i = 0; i < g.r.length; i++) { const a = g.r[i], b = g.r[(i + 1) % g.r.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]) }
    if (len < 45) continue
    along([...g.r, g.r[0]], 1.25, (x, z, dx, dz) => { const px = x + dz * 1.1, pz = z - dx * 1.1; if ((Math.sin(x * 0.11 + z * 0.17) > 0.1 || (x > 38 && z > 88 && x < 0.62 * z - 2)) && !inPark(px, pz) && clear(px, pz, 0.3) && !near([px, pz], taken, 0.9)) add("juniper", px, pz, r() * 6, 0.75 + r() * 0.35, 0, 0.6 + r() * 0.3) })
  }
  // The big terrace beside the park.
  for (let k = 0; k < 5; k++) for (const o of [0, 3]) put("cafe", 56.5 + k * 2.1 - o * 0.83, 129.5 + k * 3.1 + o * 0.55, r() * 6, 1, 1, 0.4, 2.4)
  // Pavement cafés in front of real cafés and restaurants.
  let cafes = 0
  for (const b of city.buildings) {
    const shop = b.shops?.find((s) => /cafe|restaurant|ice_cream|pub|bar/.test(s[1]))
    if (!shop || cafes > 13 || b.r[0][1] > 300) continue
    b.f.forEach((k, i) => {
      const a = b.r[i], c = b.r[(i + 1) % b.r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1])
      if (k !== 2 || l < 7) return
      const nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l; let n = 0
      for (let u = 2; u < l - 1.6 && n < 3; u += 3.5) if (put("cafe", a[0] + ((c[0] - a[0]) * u) / l + nx * 4.1, a[1] + ((c[1] - a[1]) * u) / l + nz * 4.1, r() * 6, 1, 1.0, 1.3, 2.6)) n++
      if (n) cafes++
    })
  }
  return { items, wires, taken, poles }
}

// ---- Things drawn once
export function markings(city) {
  const m = new Mesh(), white = [0.78, 0.77, 0.72], y = -0.108, r = random(9)
  const bar = (x, z, dx, dz, l, w) => { const nx = -dz * w / 2, nz = dx * w / 2, a = [x - dx * l / 2, z - dz * l / 2], b = [x + dx * l / 2, z + dz * l / 2]; m.quad([a[0] + nx, y, a[1] + nz], [b[0] + nx, y, b[1] + nz], [b[0] - nx, y, b[1] - nz], [a[0] - nx, y, a[1] - nz], white.map((v) => v * (0.82 + r() * 0.18)), null, [0, 1, 0]) }
  for (const [x, z, a, w] of city.crossings) { const dx = Math.cos(a), dz = Math.sin(a); for (let o = -w / 2 + 0.5; o < w / 2 - 0.2; o += 1) bar(x - dz * o, z + dx * o, dx, dz, 3, 0.5) }
  for (const q of city.roads) if (q.lanes >= 2) along(q.p, 6, (x, z, dx, dz) => { if (!near([x, z], city.crossings, 4)) bar(x, z, dx, dz, 3, 0.12) })
  return m
}
export function fallen(list, r = random(5)) {
  const m = new Mesh()
  for (const [x, z, spread, n] of list) for (let i = 0; i < n; i++) {
    const a = r() * 6.283, q = spread * Math.sqrt(r()) * (r() < 0.2 ? 2 : 1), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, t = r() * 6.283, s = 0.035 + r() * 0.03, c = Math.cos(t) * s, d = Math.sin(t) * s
    const col = [[0.72, 0.42, 0.1], [0.6, 0.22, 0.07], [0.75, 0.6, 0.16], [0.36, 0.2, 0.09]][Math.floor(r() * 4)], h = 0.012 + r() * 0.02
    m.quad([px - c, h, pz - d], [px + d * 0.7, 0.012, pz - c * 0.7], [px + c, h, pz + d], [px - d * 0.7, 0.012, pz + c * 0.7], col, null, [0, 1, 0])
  }
  return m
}

// A robed standing figure for the stone and bronze monuments. Around 1 unit tall.
function figure(m, x, y, z, h, yaw, col, o = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b, d) => [x + (a * c + d * s) * h, y + b * h, z + (-a * s + d * c) * h], sides = 22
  const ring = [[0.17, 0], [0.165, 0.1], [0.145, 0.3], [0.13, 0.45], [0.11, 0.55], [0.13, 0.66], [0.15, 0.76], [0.13, 0.82], [0.05, 0.85], [0.045, 0.87]]
  const at = (j, i) => { const [r, b] = ring[j], a = (i / sides) * 6.2832, fold = b < 0.55 ? 1 + 0.1 * Math.sin(a * 7 + b * 5) + 0.05 * Math.sin(a * 3) : 1; return P(Math.cos(a) * r * fold * (b > 0.6 ? 1.15 : 1), b, Math.sin(a) * r * fold * (b > 0.6 ? 0.68 : 0.85)) }
  for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < sides; i++) m.quad(at(j, i + 1), at(j, i), at(j + 1, i), at(j + 1, i + 1), col)
  const head = P(0, 0.925, 0.012); m.lathe(head[0], head[1] - 0.075 * h, head[2], [[0, 0], [0.04 * h, 0.015 * h], [0.056 * h, 0.06 * h], [0.055 * h, 0.095 * h], [0.035 * h, 0.135 * h], [0, 0.15 * h]], 14, col)
  const arm = (e, w) => { const sh = P(Math.sign(e[0]) * 0.145, 0.775, 0); m.bar(sh, P(...e), 0.045 * h, 0.036 * h, 9, col); m.bar(P(...e), P(...w), 0.036 * h, 0.026 * h, 9, col); const q = P(...w); m.lathe(q[0], q[1] - 0.03 * h, q[2], [[0, 0], [0.03 * h, 0.02 * h], [0.025 * h, 0.05 * h], [0, 0.065 * h]], 8, col) }
  arm(...(o.right || [[0.2, 0.6, 0.03], [0.1, 0.52, 0.14]])); arm(...(o.left || [[-0.2, 0.6, 0.03], [-0.09, 0.56, 0.14]]))
  if (o.beard) { const q = P(0, 0.8, 0.055); m.lathe(q[0], q[1], q[2], [[0, 0], [0.035 * h, 0.05 * h], [0.045 * h, 0.09 * h]], 10, col) }
  if (o.crown) { const q = P(0, 0.985, 0.01); m.lathe(q[0], q[1], q[2], [[0.05 * h, 0], [0.062 * h, 0.045 * h], [0.05 * h, 0.05 * h], [0.045 * h, 0.01 * h]], 10, col); for (let i = 0; i < 6; i++) { const a = i * 1.047; m.bar([q[0] + Math.cos(a) * 0.056 * h, q[1] + 0.03 * h, q[2] + Math.sin(a) * 0.056 * h], [q[0] + Math.cos(a) * 0.068 * h, q[1] + 0.085 * h, q[2] + Math.sin(a) * 0.068 * h], 0.012 * h, 0.002 * h, 5, col) } }
  return P
}
function plinth(m, x, z, w, h, col) { const b = (a, y0, y1) => m.box(x - a, y0, z - a, x + a, y1, z + a, col); b(w * 0.75, 0, h * 0.12); b(w * 0.62, h * 0.12, h * 0.2); b(w * 0.5, h * 0.2, h * 0.88); b(w * 0.58, h * 0.88, h * 0.94); b(w * 0.64, h * 0.94, h) }

export function monuments(out, world, bust) {
  const st = out.get("stone"), br = out.get("bronze")
  // Marian column.
  const [mx, mz] = [-14.53, -122.95], grey = [0.66, 0.62, 0.55]
  for (const [a, y0, y1] of [[2.6, 0, 0.2], [2.2, 0.2, 0.4], [1.8, 0.4, 0.6]]) st.box(mx - a, y0, mz - a, mx + a, y1, mz + a, grey)
  for (const [a, y0, y1] of [[1.05, 0.6, 1], [0.9, 1, 2.6], [1.1, 2.6, 2.85]]) st.box(mx - a, y0, mz - a, mx + a, y1, mz + a, grey)
  st.lathe(mx, 2.85, mz, [[0.5, 0], [0.5, 0.15], [0.36, 0.3], [0.33, 3.8], [0.4, 3.9], [0.6, 4.4], [0.62, 4.55], [0, 4.55]], 18, grey)
  figure(st, mx, 7.4, mz, 2, -0.6, grey, { right: [[0.2, 0.62, 0.05], [0.04, 0.7, 0.13]], left: [[-0.2, 0.62, 0.05], [-0.04, 0.7, 0.13]] })
  for (const [a, b] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]]) { plinth(st, mx + a, mz + b, 0.7, 1.7, grey); figure(st, mx + a, 1.7, mz + b, 1.6, Math.atan2(a, b), grey) }
  world.addCircle(mx, mz, 2.9)
  // Obelisk on the lower lawn.
  const [ox, oz] = [97, 163], red = [0.55, 0.5, 0.45]
  for (let k = 0; k < 3; k++) st.lathe(ox, k * 0.16, oz, [[4.6 - k * 0.7, 0], [4.6 - k * 0.7, 0.16], [0, 0.16]], 8, [0.74, 0.7, 0.64], 0.39)
  for (const [a, y0, y1] of [[1.8, 0.48, 0.66], [1.05, 0.66, 2.2], [1.2, 2.2, 2.4]]) st.box(ox - a, y0, oz - a, ox + a, y1, oz + a, red)
  st.lathe(ox, 2.4, oz, [[1.05, 0], [0.62, 7.6], [0, 8.6]], 4, red, Math.PI / 4); world.addCircle(ox, oz, 4.5)
  // Single statues and busts.
  const dark = [0.27, 0.22, 0.17]
  plinth(st, -3.5, 8.97, 1.1, 1.1, grey); const J = figure(br, -3.5, 1.1, 8.97, 2.5, -1.2, dark, { right: [[0.22, 0.68, 0.05], [0.24, 0.86, 0.14]] }); br.bar(J(-0.17, 0, 0.14), J(-0.17, 1.02, 0.14), 0.025, 0.02, 8, dark); world.addCircle(-3.5, 8.97, 0.9)
  plinth(st, -21.26, -173.96, 1.1, 1.2, grey); figure(st, -21.26, 1.2, -173.96, 2.1, 0, grey, { right: [[0.24, 0.66, 0.04], [0.34, 0.6, 0.16]], left: [[-0.24, 0.66, 0.04], [-0.34, 0.6, 0.16]] }); world.addCircle(-21.26, -173.96, 0.9)
  // Busts on marble pedestals: Masaryk faces the cathedral side, two more on the lawns.
  for (const [x, z, yaw] of [[63.4, 101.2, 0.5], [79.59, 131.73, -0.35], [81.46, 52.03, -2]]) {
    const m = out.at(x, z).get("plaster"), white = [0.9, 0.89, 0.86]
    for (const [a, y0, y1] of [[0.55, 0, 0.14], [0.36, 0.14, 0.24], [0.3, 0.24, 1.72], [0.35, 1.72, 1.8]]) m.box(x - a, y0, z - a, x + a, y1, z + a, white)
    if (bust) figures(out.get("sculpt"), bust, x, 1.8, z, yaw, [0.36, 0.33, 0.27])
    world.addCircle(x, z, 0.6)
  }
}

// ---- Signs: one canvas for all shop names on the street.
export function signAtlas(brands = {}) {
  const c = document.createElement("canvas"), W = (c.width = 3072), H = (c.height = 3072), g = c.getContext("2d"), cols = 8, w = W / cols, h = Math.floor(w / 6), rows = Math.floor(H / h), map = new Map()
  g.fillStyle = "#ddd"; g.fillRect(0, 0, W, H)
  const styles = [["#26231f", "#f1e7cf", "600", "Georgia,serif"], ["#f3efe5", "#29363f", "700", "Helvetica,Arial,sans-serif"], ["#1f3b32", "#efe2b8", "600", "Georgia,serif"], ["#5e1f1d", "#f7ead6", "700", "Helvetica,Arial,sans-serif"], ["#e9dfca", "#6a2a1e", "italic 600", "Georgia,serif"], ["#2b4257", "#f4f1ea", "600", "Helvetica,Arial,sans-serif"], ["#3a2c22", "#e8c98c", "600", "Georgia,serif"]]
  const sign = (name, kind) => {
    const key = name.slice(0, 34)
    if (!map.has(key)) {
      const i = map.size % (cols * rows), x = (i % cols) * w, y = Math.floor(i / cols) * h
      let s = 0; for (const ch of key) s = (s * 31 + ch.charCodeAt(0)) >>> 0
      let [bg, fg, weight, font] = /pharmacy/.test(kind) ? ["#f4f6f2", "#1b7a45", "700", "Helvetica,Arial,sans-serif"] : styles[s % styles.length]
      const own = brands[name]
      if (own) {
        // The company's own colour: as the board, or as the lettering on a pale one.
        const [R, G, B] = [1, 3, 5].map((k) => parseInt(own.slice(k, k + 2), 16)), lum = (R * 0.3 + G * 0.59 + B * 0.11) / 255
        if (lum > 0.6) { bg = own; fg = "#1c1b1a" } else if (s % 2 && lum > 0.12) { bg = "#f5f3ee"; fg = own } else { bg = own; fg = "#fbfaf6" }
        weight = "700"; font = s % 5 ? "Helvetica,Arial,sans-serif" : font
      }
      g.fillStyle = bg; g.fillRect(x, y, w, h); g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 2; g.strokeRect(x + 6, y + 6, w - 12, h - 12); g.globalAlpha = 1
      let size = 38; const text = key.split(" - ")[0]
      do { g.font = `${weight} ${size}px ${font}`; size -= 2 } while (g.measureText(text).width > w - 34 && size > 12)
      g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, x + w / 2, y + h / 2 + 2)
      map.set(key, i)
    }
    const i = map.get(key), x0 = (i % cols) / cols, x1 = x0 + 1 / cols, y1 = 1 - (Math.floor(i / cols) * h) / H, y0 = y1 - h / H
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  }
  return { sign, canvas: c }
}
