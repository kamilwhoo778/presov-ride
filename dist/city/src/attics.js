// Parapets and gables of the houses in Hlavná, each drawn after a photograph of that house.
// Every function gets the wall plane, the width of the front and the height of its eaves.
import { Frame, outline, pierced, shade, mix } from "./facade.js"
import { scratched } from "./bays.js"

const SOOT = [0.2, 0.19, 0.18], STONE = [0.6, 0.57, 0.52]
const oval = (c, v, a, b, n = 18) => Array.from({ length: n }, (_, i) => [c + Math.cos((i / n) * 6.2832) * a, v + Math.sin((i / n) * 6.2832) * b])
const mirrored = (half) => [...half, ...half.filter(([u]) => u < 0.5).reverse().map(([u, v]) => [1 - u, v])]

// A wall with a free top line (points from left to right), its back, its ends and a moulding along the top.
function profile(f, m, line, y, wall, trim, { d = 0.03, back = -0.35, lip = 0.14, jut = 0.13 } = {}) {
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]]
    if (b[0] - a[0] > 1e-3) {
      m.quad(f.p(a[0], y, d), f.p(b[0], y, d), f.p(...b, d), f.p(...a, d), wall, [[a[0], y], [b[0], y], b, a], [f.n[0], 0, f.n[1]])
      m.quad(f.p(b[0], y, back), f.p(a[0], y, back), f.p(...a, back), f.p(...b, back), wall)
    }
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = ((b[1] - a[1]) / l) * lip, ny = (-(b[0] - a[0]) / l) * lip
    m.quad(f.p(a[0] + nx, a[1] + ny, d + jut), f.p(b[0] + nx, b[1] + ny, d + jut), f.p(...b, d + jut), f.p(...a, d + jut), trim)
    m.quad(f.p(...a, d + jut), f.p(...b, d + jut), f.p(...b, back), f.p(...a, back), trim)
    m.quad(f.p(a[0] + nx, a[1] + ny, d), f.p(b[0] + nx, b[1] + ny, d), f.p(b[0] + nx, b[1] + ny, d + jut), f.p(a[0] + nx, a[1] + ny, d + jut), shade(trim, 0.8))
  }
  const [a, b] = [line[0], line[line.length - 1]]
  m.quad(f.p(a[0], y, back), f.p(a[0], y, d), f.p(...a, d), f.p(...a, back), wall)
  m.quad(f.p(b[0], y, d), f.p(b[0], y, back), f.p(...b, back), f.p(...b, d), wall)
}
// A free-standing wall with openings that show the sky. holes: [centre, bottom, width, height, arch]
function open(f, m, w, v0, v1, holes, wall, d = 0.03, t = 0.38) {
  const h = holes.slice().sort((a, b) => a[0] - b[0]), cut = [0, ...h.slice(1).map((o, i) => (o[0] + h[i][0]) / 2), w], g = new Frame([f.p(w, 0, d - t)[0], f.p(w, 0, d - t)[2]], [f.p(0, 0, d - t)[0], f.p(0, 0, d - t)[2]])
  h.forEach(([c, v, a, b, arch], i) => {
    const o = { u0: c - a / 2, u1: c + a / 2, v0: v, v1: v + b, arch }
    pierced(f, m, cut[i], cut[i + 1], v0, v1, o, t, wall, shade(wall, 0.85), d)
    pierced(g, m, w - cut[i + 1], w - cut[i], v0, v1, { ...o, u0: w - o.u1, u1: w - o.u0 }, 0, wall)
  })
  for (const u of [0, w]) m.quad(f.p(u, v0, u ? d : d - t), f.p(u, v0, u ? d - t : d), f.p(u, v1, u ? d - t : d), f.p(u, v1, u ? d : d - t), wall)
}
const ring = (f, m, c, v, a, b, q, d0, d1, col) => { // a raised oval frame
  const o = oval(c, v, a, b, 20), i = oval(c, v, a - q, b - q, 20)
  for (let k = 0; k < 20; k++) {
    const n = (k + 1) % 20
    m.quad(f.p(...i[k], d1), f.p(...o[k], d1), f.p(...o[n], d1), f.p(...i[n], d1), col)
    m.quad(f.p(...o[k], d1), f.p(...o[k], d0), f.p(...o[n], d0), f.p(...o[n], d1), shade(col, 0.9))
    m.quad(f.p(...i[k], d0), f.p(...i[k], d1), f.p(...i[n], d1), f.p(...i[n], d0), shade(col, 0.75))
  }
}
const shell = (f, m, c, v, r, d, col) => { for (let k = 0; k < 9; k++) { const a = (k + 0.5) * 0.349, s = 0.165; f.prism(m, [[c, v], [c + Math.cos(a - s) * r, v + Math.sin(a - s) * r], [c + Math.cos(a + s) * r, v + Math.sin(a + s) * r]], d, d + 0.05 + (k % 2) * 0.04, k % 2 ? col : shade(col, 0.84)) } }
const turned = (f, m, u, y, d, k, line, col, n = 12) => { const p = f.p(u, 0, d); m.lathe(p[0], y, p[2], line.map(([r, h]) => [r * k, h * k]), n, col) }
const URN = [[0.2, 0], [0.2, 0.1], [0.09, 0.16], [0.1, 0.24], [0.27, 0.44], [0.29, 0.6], [0.15, 0.72], [0.2, 0.78], [0.08, 0.86], [0.1, 0.98], [0, 1.08]]
const bracket = (f, m, c, w, v0, v1, d, col) => { // scroll bracket under a ledge
  const p = [[0, v0], [d * 0.35, v0 + 0.06], [d * 0.5, v0 + (v1 - v0) * 0.45], [d, v1 - 0.16], [d, v1]]
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b] = [p[i], p[i + 1]]
    m.quad(f.p(c - w / 2, a[1], a[0]), f.p(c + w / 2, a[1], a[0]), f.p(c + w / 2, b[1], b[0]), f.p(c - w / 2, b[1], b[0]), col)
    m.quad(f.p(c - w / 2, a[1], 0), f.p(c - w / 2, a[1], a[0]), f.p(c - w / 2, b[1], b[0]), f.p(c - w / 2, b[1], 0), shade(col, 0.88))
    m.quad(f.p(c + w / 2, a[1], a[0]), f.p(c + w / 2, a[1], 0), f.p(c + w / 2, b[1], 0), f.p(c + w / 2, b[1], b[0]), shade(col, 0.88))
  }
}
// Arches from bracket to bracket under a ledge that stands out by d.
function corbels(f, m, w, n, v0, v1, d, col, dark) {
  const q = w / n
  for (let i = 0; i <= n; i++) bracket(f, m, Math.min(w - 0.12, Math.max(0.12, i * q)), 0.22, v0, v1, d, dark)
  for (let i = 0; i < n; i++) {
    const top = outline(i * q + 0.11, (i + 1) * q - 0.11, v1 + 0.2, 0.6)
    for (let k = 0; k < top.length - 1; k++) {
      const [a, b] = [top[k], top[k + 1]]
      m.quad(f.p(...a, d), f.p(...b, d), f.p(b[0], v1 + 0.34, d), f.p(a[0], v1 + 0.34, d), col); m.quad(f.p(...a, 0), f.p(...b, 0), f.p(...b, d), f.p(...a, d), shade(col, 0.7))
    }
    for (const u of [i * q, (i + 1) * q - 0.11]) f.rect(m, u, u + 0.11, v1, v1 + 0.34, d, col)
  }
}

// 86 and 88, the Rákóczi palace: a blind arcade of narrow niches over corbels, figures of stone scrolls on the top.
function palace(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), grey = mix(wall, STONE, 0.55), pale = mix(wall, STONE, 0.2), red = w > 12 ? [0.67, 0.45, 0.4] : grey, D = 0.34, n = Math.round(w / 1.42), q = w / n
  if (w > 12) for (const [v, e] of [[-0.42, 0.1], [-0.12, 0.2], [0.12, 0.3]]) { f.block(m, 0, w, H + v, H + v + 0.14, 0, e, red); f.block(m, 0, w, H + v + 0.14, H + v + 0.2, 0, e - 0.04, pale) }
  else corbels(f, m, w, Math.round(w / 1.15), H - 0.75, H, D, pale, shade(STONE, 0.72))
  const y = H + 0.34, h = 1.95, k = Math.round(w / 0.47), s = w / k
  f.block(m, 0, w, y, y + 0.14, -0.3, D + 0.1, pale); f.rect(m, 0, w, y + 0.14, y + h, D - 0.12, shade(grey, 0.78))
  for (let i = 0; i <= k; i++) {
    const u = Math.min(w - 0.08, Math.max(0.08, i * s))
    f.block(m, u - 0.08, u + 0.08, y + 0.14, y + h - 0.35, D - 0.12, D, pale); f.block(m, u - 0.1, u + 0.1, y + 0.95, y + 1.03, D, D + 0.05, pale)
    if (i === k) break
    const top = outline(i * s + 0.08, (i + 1) * s - 0.08, y + h - 0.17, 1)
    for (let j = 0; j < top.length - 1; j++) { const [a, b] = [top[j], top[j + 1]]; m.quad(f.p(...a, D), f.p(...b, D), f.p(b[0], y + h, D), f.p(a[0], y + h, D), pale); m.quad(f.p(...a, D - 0.12), f.p(...b, D - 0.12), f.p(...b, D), f.p(...a, D), shade(pale, 0.7)) }
    for (const p of [i * s, (i + 1) * s - 0.08]) f.rect(m, p, p + 0.08, y + h - 0.35, y + h, D, pale)
    const c = (i + 0.5) * s; f.prism(m, oval(c, y + 1.32, 0.07, 0.17, 8), D - 0.12, D - 0.07, pale); f.prism(m, [[c - 0.05, y + 0.3], [c + 0.05, y + 0.3], [c + 0.09, y + 0.75], [c - 0.09, y + 0.75]], D - 0.12, D - 0.08, pale)
  }
  m.quad(f.p(w, H, -0.3), f.p(0, H, -0.3), f.p(0, y + h, -0.3), f.p(w, y + h, -0.3), pale)
  for (const u of [0, w]) m.quad(f.p(u, H, u ? D : -0.3), f.p(u, H, u ? -0.3 : D), f.p(u, y + h, u ? -0.3 : D), f.p(u, y + h, u ? D : -0.3), pale)
  f.block(m, 0, w, y + h, y + h + 0.13, -0.36, D + 0.14, w > 12 ? red : pale)
  const Y = y + h + 0.13, dark = shade(STONE, 0.7)
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * q, half = [[0.52, 0], [0.5, 0.2], [0.34, 0.3], [0.2, 0.5], [0.17, 0.66], [0.33, 0.78], [0.36, 0.95], [0.24, 1.05], [0.13, 1.08], [0.21, 1.2], [0.19, 1.36], [0, 1.45]]
    for (let j = 0; j < half.length - 1; j++) { // the outline is not convex: slices, front and back, and the edge
      const [[a, v], [b, z]] = [half[j], half[j + 1]], F = D - 0.08, B = -0.14
      m.quad(f.p(c - a, Y + v, F), f.p(c + a, Y + v, F), f.p(c + b, Y + z, F), f.p(c - b, Y + z, F), dark); m.quad(f.p(c + a, Y + v, B), f.p(c - a, Y + v, B), f.p(c - b, Y + z, B), f.p(c + b, Y + z, B), dark)
      m.quad(f.p(c + a, Y + v, F), f.p(c + a, Y + v, B), f.p(c + b, Y + z, B), f.p(c + b, Y + z, F), dark); m.quad(f.p(c - a, Y + v, B), f.p(c - a, Y + v, F), f.p(c - b, Y + z, F), f.p(c - b, Y + z, B), dark)
    }
    f.prism(m, oval(c, Y + 0.88, 0.17, 0.12, 10), D - 0.08, D, pale)
  }
}
// 65: a white strip with peepholes, a ledge on corbels and a black and white sgraffito panel under a straight top.
function sgraffito(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), black = [0.27, 0.27, 0.26], pale = [0.78, 0.76, 0.7], L = 0.1 * w, D = 0.42, P = H + 1.35, T = P + 2.15
  f.rect(m, 0, w, H, H + 0.95, 0.03, wall); corbels(f, m, w, 9, H + 0.3, H + 0.72, D, wall, pale)
  for (const u of [0.36, 0.78]) { f.block(m, u * w - 0.26, u * w + 0.26, H + 0.24, H + 0.72, 0.03, 0.07, pale); f.rect(m, u * w - 0.18, u * w + 0.18, H + 0.31, H + 0.65, 0.075, SOOT) }
  f.block(m, 0, w, H + 1.06, H + 1.2, -0.3, D + 0.16, trim); f.block(m, 0, w, H + 1.2, P, -0.3, D + 0.04, wall)
  const d = 0.2; f.rect(m, 0, L, P, T, d + 0.04, wall); f.rect(m, L, w, P, T, d, black)
  const n = 7, q = (w - L) / n
  for (let i = 0; i < n; i++) {
    const a = L + i * q, c = a + q / 2
    if (i) f.rect(m, a - 0.03, a + 0.03, P, T, d + 0.004, pale)
    for (const [v, h] of [[P + 0.06, 0.98], [P + 1.1, 0.98]]) {
      if (v < P + 0.5 && (i === 2 || i === 5)) { f.block(m, c - 0.3, c + 0.3, v + 0.02, v + 0.56, d, d + 0.05, pale); f.rect(m, c - 0.2, c + 0.2, v + 0.1, v + 0.48, d + 0.055, SOOT); continue }
      const top = outline(a + 0.1, a + q - 0.1, v + h, 1), z = d + 0.004
      for (let k = 0; k < top.length - 1; k++) { const [p, r] = [top[k], top[k + 1]]; m.quad(f.p(p[0], p[1] - 0.06, z), f.p(r[0], r[1] - 0.06, z), f.p(...r, z), f.p(...p, z), pale) }
      f.rect(m, c - 0.025, c + 0.025, v, v + h * 0.62, z, pale); f.fan(m, oval(c, v + h * 0.72, 0.09, 0.13, 10), z, pale)
      for (const s of [-1, 1]) for (const [y, r] of [[0.16, 0.3], [0.38, 0.26], [0.58, 0.2]]) f.fan(m, s > 0 ? [[c, v + y * h], [c + r, v + y * h + 0.07], [c + r * 0.8, v + y * h + 0.2], [c + r * 0.3, v + y * h + 0.13]] : [[c, v + y * h], [c - r * 0.3, v + y * h + 0.13], [c - r * 0.8, v + y * h + 0.2], [c - r, v + y * h + 0.07]], z, pale)
    }
    f.rect(m, a, a + q, P + 1.03, P + 1.07, d + 0.004, pale)
  }
  m.quad(f.p(w, H, -0.3), f.p(0, H, -0.3), f.p(0, T, -0.3), f.p(w, T, -0.3), wall)
  for (const u of [0, w]) m.quad(f.p(u, H, u ? d : -0.3), f.p(u, H, u ? -0.3 : d), f.p(u, T, u ? -0.3 : d), f.p(u, T, u ? d : -0.3), wall)
  f.block(m, 0, w, T, T + 0.16, -0.4, d + 0.12, [0.44, 0.42, 0.4])
}
// 82: a bare Renaissance parapet with shells, medallions and openings to the sky, scrolled along the top.
function shells(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), grey = mix(wall, STONE, 0.55), bare = mix(wall, STONE, 0.35)
  for (let i = 0, u = 0; u < w; i++) { const e = Math.min(w, u + 0.5 + ((i * 37) % 11) * 0.06); f.rect(m, u, e, H - 0.75 - ((i * 53) % 13) * 0.05, H + 0.02, 0.006, shade(grey, 0.88 + ((i * 29) % 7) * 0.02)); u = e } // the render has come off under the ledge
  f.block(m, 0, w, H, H + 0.13, -0.35, 0.22, grey)
  open(f, m, w, H + 0.13, H + 1.62, [[0.45 * w, H + 0.42, 0.6, 0.92, 0.9]], bare)
  f.block(m, 0, w, H + 1.62, H + 1.72, -0.35, 0.12, grey)
  for (const c of [0.28, 0.62]) for (const [x, y, r] of [[-0.2, 0, 0.2], [0.2, 0, 0.2], [0, 0.17, 0.17], [0, -0.17, 0.17]]) ring(f, m, c * w + x, H + 2.4 + y, r + 0.07, r + 0.07, 0.08, 0.03, 0.08, grey)
  open(f, m, w, H + 1.72, H + 3.05, [[0.28 * w, H + 2.13, 0.62, 0.55, 1], [0.62 * w, H + 2.13, 0.62, 0.55, 1]], bare)
  for (const [u, v] of [[0.17, 0.75], [0.76, 0.75]]) { f.prism(m, oval(u * w, H + v, 0.19, 0.19), 0.03, 0.07, grey); f.fan(m, oval(u * w, H + v, 0.12, 0.12), 0.075, SOOT); shell(f, m, u * w, H + v + 0.28, 0.5, 0.03, bare) }
  for (const u of [0.09, 0.45, 0.82]) { ring(f, m, u * w, H + 2.4, 0.42, 0.4, 0.09, 0.03, 0.1, grey); f.prism(m, oval(u * w, H + 2.4, 0.14, 0.14, 10), 0.03, 0.12, bare) }
  f.fan(m, oval(0.82 * w, H + 2.4, 0.08, 0.08, 8), 0.125, SOOT)
  for (const [a, b] of [[0, 0.32], [w - 0.32, w]]) f.block(m, a, b, H + 0.13, H + 3.05, 0.03, 0.1, bare)
  f.block(m, 0, w, H + 3.05, H + 3.17, -0.35, 0.2, grey)
  profile(f, m, [[0, 0.62], [0.03, 0.72], [0.07, 0.66], [0.12, 0.44], [0.2, 0.4], [0.27, 0.46], [0.33, 0.62], [0.41, 0.66], [0.47, 0.5], [0.56, 0.44], [0.64, 0.5], [0.7, 0.68], [0.78, 0.72], [0.82, 0.86], [0.88, 1.02], [1, 1.06]].map(([u, v]) => [u * w, H + 3.17 + v]), H + 3.17, bare, grey, { lip: 0.1, jut: 0.1 })
}
// 84: two rows of small columns in stone lace, a plain wall above with a slot, dark scales at the ends.
function arcade(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), grey = shade(STONE, 0.92), dark = [0.3, 0.29, 0.27], plain = mix(wall, STONE, 0.45), d = 0.03
  f.block(m, 0, w, H, H + 0.14, -0.35, 0.28, grey)
  open(f, m, w, H + 0.14, H + 1.95, [[0.47 * w, H + 0.3, 0.72, 1.05, 0.5]], dark, d)
  const n = Math.round(w / 0.42), q = w / n
  for (const [v, h] of [[H + 0.14, 0.95], [H + 1.09, 0.86]]) {
    for (let i = 0; i <= n; i++) {
      const u = Math.min(w - 0.06, Math.max(0.06, i * q)), gap = Math.abs(u - 0.47 * w) < 0.44
      if (gap && v < H + 1) continue
      f.block(m, u - 0.05, u + 0.05, v, v + h - 0.3, d, d + 0.12, grey); f.block(m, u - 0.075, u + 0.075, v + h - 0.36, v + h - 0.29, d, d + 0.15, grey)
      if (i === n || (v < H + 1 && Math.abs(u + q / 2 - 0.47 * w) < 0.5)) continue
      const top = outline(u + 0.05, u + q - 0.05, v + h - 0.1, 1)
      for (let k = 0; k < top.length - 1; k++) { const [a, b] = [top[k], top[k + 1]]; m.quad(f.p(...a, d + 0.12), f.p(...b, d + 0.12), f.p(b[0], v + h, d + 0.12), f.p(a[0], v + h, d + 0.12), grey) }
      f.prism(m, oval(u + q / 2, v + 0.32, 0.075, 0.2, 8), d, d + 0.05, grey)
    }
    f.block(m, 0, w, v + h - 0.05, v + h + 0.04, d, d + 0.17, grey)
  }
  f.block(m, 0, w, H + 1.95, H + 2.09, -0.35, 0.26, grey)
  f.rect(m, 0, w, H + 2.09, H + 3.4, d, plain); f.fan(m, oval(0.54 * w, H + 3.05, 0.5, 0.11), d + 0.004, SOOT)
  for (const [a, b] of [[0, 0.09 * w], [0.91 * w, w]]) for (let v = H + 2.09, k = 0; v < H + 3.35; v += 0.18, k++) for (let u = a + (k % 2) * 0.09; u < b - 0.1; u += 0.18) f.prism(m, [[u, v + 0.17], [u + 0.03, v + 0.04], [u + 0.09, v], [u + 0.15, v + 0.04], [u + 0.18, v + 0.17]], d, d + 0.03, k % 2 ? dark : grey)
  m.quad(f.p(w, H + 2.09, -0.35), f.p(0, H + 2.09, -0.35), f.p(0, H + 3.4, -0.35), f.p(w, H + 3.4, -0.35), plain)
  for (const u of [0, w]) m.quad(f.p(u, H + 2.09, u ? d : -0.35), f.p(u, H + 2.09, u ? -0.35 : d), f.p(u, H + 3.4, u ? -0.35 : d), f.p(u, H + 3.4, u ? d : -0.35), plain)
  f.block(m, 0, w, H + 3.4, H + 3.5, -0.42, 0.12, grey)
}
// 72: two ends swung up high with oval windows, a triangular pediment with a bust between them.
// 90: the same shape on a storey of four ovals and small niches.
function horned(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), tall = w < 16.4, y = tall ? H + 2.05 : H, at = (l) => l.map(([u, v]) => [u * w, y + v]), P = tall ? 1.95 : 2.35, e = tall ? 0.19 : 0.25
  if (tall) {
    f.rect(m, 0, w, H, y, 0.03, wall); m.quad(f.p(w, H, -0.35), f.p(0, H, -0.35), f.p(0, y, -0.35), f.p(w, y, -0.35), wall)
    for (const u of [0, w]) m.quad(f.p(u, H, u ? 0.03 : -0.35), f.p(u, H, u ? -0.35 : 0.03), f.p(u, y, u ? -0.35 : 0.03), f.p(u, y, u ? 0.03 : -0.35), wall)
    f.block(m, 0, w, H + 0.42, H + 0.54, 0.03, 0.2, trim); f.block(m, 0, w, y - 0.1, y + 0.05, -0.35, 0.24, trim)
    for (const u of [0.13, 0.41, 0.62, 0.88]) { ring(f, m, u * w, H + 1.28, 0.52, 0.4, 0.1, 0.03, 0.1, trim); f.fan(m, oval(u * w, H + 1.28, 0.42, 0.3), 0.035, SOOT) }
    for (const u of [0.27, 0.76]) f.fan(m, [[u * w - 0.2, H + 0.72], [u * w + 0.2, H + 0.72], ...outline(u * w - 0.2, u * w + 0.2, H + 1.5, 1).reverse()], 0.034, shade(wall, 0.62))
    f.prism(m, oval(0.515 * w, H + 1.25, 0.34, 0.42), 0.03, 0.1, trim); f.prism(m, oval(0.515 * w, H + 1.25, 0.2, 0.27), 0.1, 0.14, shade(trim, 0.92))
  }
  profile(f, m, at(mirrored(tall ? [[0, 3.05], [0.02, 3.0], [0.08, 2.35], [0.15, 1.6], [0.22, 1.05], [0.3, 0.72], [0.37, 0.62], [0.5, 0.62]] : [[0, 4.5], [0.075, 4.5], [0.08, 4.25], [0.12, 3.6], [0.17, 3.0], [0.22, 2.7], [0.27, 2.65], [0.275, 2.3], [0.33, 2.15], [0.37, 1.7], [0.4, 1.2], [0.5, 1.2]])), y, wall, trim)
  const c = w / 2, a = c - e * w, b = c + e * w, z = 0.1 // the pediment in front
  f.fan(m, [[a, y + 0.1], [b, y + 0.1], [c, y + P]], z, wall); f.block(m, a - 0.1, b + 0.1, y - 0.06, y + 0.12, 0.03, 0.3, trim)
  for (const s of [-1, 1]) {
    const p = [c + s * (e * w + 0.12), y + 0.12], q = [c, y + P + 0.02], l = [p[0], p[1] + 0.2], r = [q[0], q[1] + 0.2], o = s < 0 ? [p, q, r, l] : [q, p, l, r]
    m.quad(...o.map((k) => f.p(...k, 0.3)), trim); m.quad(f.p(...o[3], 0.3), f.p(...o[2], 0.3), f.p(...o[2], -0.1), f.p(...o[3], -0.1), trim); m.quad(f.p(...o[0], 0.03), f.p(...o[1], 0.03), f.p(...o[1], 0.3), f.p(...o[0], 0.3), shade(trim, 0.8))
  }
  if (tall) return
  for (const u of [0.165, 0.835]) {
    ring(f, m, u * w, y + 1.0, 0.72, 0.56, 0.14, 0.03, 0.12, trim); f.fan(m, oval(u * w, y + 1.0, 0.58, 0.42), 0.035, SOOT); f.block(m, u * w - 0.02, u * w + 0.02, y + 0.6, y + 1.4, 0.035, 0.06, [0.35, 0.3, 0.27])
    for (const s of [-1, 1]) { f.prism(m, oval(u * w + s * 0.2, y + 1.85, 0.2, 0.09, 10), 0.03, 0.08, trim); f.prism(m, oval(u * w + s * 0.75, y + 1.0, 0.09, 0.26, 10), 0.03, 0.08, trim) }
  }
  for (const [s, t] of [[0.02, 0.45], [w - 0.47, 0.45]]) f.block(m, s, s + t, y, y + 4.3, 0.03, 0.12, trim)
  const g = [0.36, 0.5, 0.43]; f.block(m, c - 0.24, c + 0.24, y + P + 0.1, y + P + 0.42, -0.1, 0.32, trim) // green copper bust
  turned(f, out.get("bronze"), c, y + P + 0.42, 0.1, 1, [[0.13, 0], [0.12, 0.07], [0.26, 0.2], [0.27, 0.34], [0.1, 0.44], [0.085, 0.5], [0.14, 0.58], [0.155, 0.7], [0.12, 0.82], [0, 0.87]], g)
}
// 85: a triangular gable over a flat arch with a wreath, an urn on a scrolled pedestal at each end.
function wreath(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), c = w / 2
  profile(f, m, [[0.08, 1.12], [0.12, 1.2], [0.5, 2.55], [0.88, 1.2], [0.92, 1.12]].map(([u, v]) => [u * w, H + v]), H, wall, trim, { lip: 0.24, jut: 0.2 })
  const a = 0.17 * w, b = 0.83 * w, arc = outline(a, b, H + 1.42, 0.38)
  for (let i = 0; i < arc.length - 1; i++) for (const [q, t, d] of [[0, 0.2, 0.16], [0.24, 0.08, 0.09]]) {
    const [p, r] = [arc[i], arc[i + 1]]
    m.quad(f.p(p[0], p[1] - q - t, d), f.p(r[0], r[1] - q - t, d), f.p(r[0], r[1] - q, d), f.p(p[0], p[1] - q, d), trim)
    m.quad(f.p(p[0], p[1] - q, d), f.p(r[0], r[1] - q, d), f.p(r[0], r[1] - q, 0.03), f.p(p[0], p[1] - q, 0.03), trim); m.quad(f.p(p[0], p[1] - q - t, 0.03), f.p(r[0], r[1] - q - t, 0.03), f.p(r[0], r[1] - q - t, d), f.p(p[0], p[1] - q - t, d), shade(trim, 0.8))
  }
  ring(f, m, c, H + 0.62, 0.56, 0.36, 0.13, 0.03, 0.13, trim); for (let i = 0; i < 16; i++) f.prism(m, oval(c + Math.cos(i * 0.3927) * 0.5, H + 0.62 + Math.sin(i * 0.3927) * 0.3, 0.07, 0.06, 6), 0.12, 0.17, trim)
  for (const s of [-1, 1]) {
    const u = c + s * (w / 2 - 0.34)
    f.block(m, u - 0.3, u + 0.3, H, H + 0.16, -0.3, 0.24, trim); f.block(m, u - 0.23, u + 0.23, H + 0.16, H + 0.78, -0.24, 0.17, trim); f.block(m, u - 0.29, u + 0.29, H + 0.78, H + 0.9, -0.3, 0.23, trim)
    f.prism(m, oval(u, H + 0.42, 0.15, 0.15, 12), 0.17, 0.23, shade(trim, 0.92)); f.prism(m, oval(u - s * 0.34, H + 0.3, 0.17, 0.17, 12), -0.1, 0.14, trim)
    turned(f, m, u, H + 0.9, -0.03, 0.72, URN, [0.52, 0.42, 0.38])
  }
}
// 74: a stepped gable with a round hole and a bronze eagle at the left, a row of round merlons beside it.
function eagle(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), c = 0.235 * w, a = 0.22, L = c - a * w, R = c + a * w
  profile(f, m, [[L, 1.5], [L + 0.24, 1.5], [L + 0.26, 1.75], [L + 0.6, 1.85], [c - 0.72, 2.5], [c - 0.5, 3.05], [c - 0.26, 3.2], [c - 0.24, 3.55], [c + 0.24, 3.55], [c + 0.26, 3.2], [c + 0.5, 3.05], [c + 0.72, 2.5], [R - 0.6, 1.85], [R - 0.26, 1.75], [R - 0.24, 1.5], [R, 1.5]].map(([u, v]) => [u, H + v]), H, wall, trim, { lip: 0.1, jut: 0.09 })
  ring(f, m, c, H + 2.25, 0.32, 0.32, 0.08, 0.03, 0.1, trim); f.fan(m, oval(c, H + 2.25, 0.24, 0.24), 0.035, SOOT)
  f.prism(m, [[c - 0.62, H + 0.35], [c + 0.62, H + 0.35], ...outline(c - 0.62, c + 0.62, H + 1.5, 0.6).reverse()], 0.03, 0.07, trim); f.fan(m, [[c - 0.52, H + 0.45], [c + 0.52, H + 0.45], ...outline(c - 0.52, c + 0.52, H + 1.38, 0.6).reverse()], 0.075, wall)
  const n = 4, q = (w - R) / n, line = [[R, H + 0.62]]
  for (let i = 0; i < n; i++) { const s = R + i * q; line.push([s + 0.12, H + 0.62], ...outline(s + 0.13, s + q - 0.13, H + 1.28, 0.9), [s + q - 0.12, H + 0.62]) }
  line.push([w, H + 0.62]); profile(f, m, line, H, wall, trim, { lip: 0.09, jut: 0.08 })
  for (let i = 0; i <= n; i++) { const u = Math.min(w - 0.14, R + i * q); f.block(m, u - 0.12, u + 0.12, H, H + 0.95, 0.03, 0.15, trim); turned(f, m, u, H + 0.95, 0, 0.42, URN, trim, 8) }
  for (const u of [L + 0.12, R - 0.12]) turned(f, m, u, H + 1.5, -0.12, 0.6, URN, trim, 8)
  // The bird: body and head turned, wings and tail as thin leaves.
  const b = out.get("bronze"), k = [0.2, 0.2, 0.17], y = H + 3.55, z = -0.12
  turned(f, b, c, y, z, 1, [[0.17, 0], [0.13, 0.08], [0.07, 0.16], [0.13, 0.28], [0.19, 0.46], [0.17, 0.64], [0.09, 0.76], [0.1, 0.86], [0.06, 0.94], [0, 0.96]], k, 10)
  f.prism(b, [[c + 0.05, y + 0.84], [c + 0.2, y + 0.82], [c + 0.06, y + 0.92]], z - 0.03, z + 0.03, k)
  for (const s of [-1, 1]) {
    const e = [[0.1, 0.44], [0.12, 0.66], [0.4, 0.92], [0.72, 0.98], [1.05, 0.8], [0.95, 0.7], [0.86, 0.52], [0.72, 0.56], [0.62, 0.36], [0.48, 0.46], [0.36, 0.3]].map(([u, v]) => [c + s * u, y + v])
    for (let i = 1; i < e.length - 1; i++) for (const [d, g] of [[z + 0.03, 1], [z - 0.03, -1]]) { const t = [e[0], e[i], e[i + 1]], r = s * g > 0 ? t.reverse() : t; b.tri(...r.map((p) => f.p(...p, d)), [f.n[0] * g, 0, f.n[1] * g], r, k) }
  }
}
// 64: round battlements on a string of brackets with one small ornate gable.
function battlement(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), n = Math.round(w / 0.95), q = w / n, line = [], c = 0.24 * w
  for (let u = 0.2; u < w; u += 0.5) bracket(f, m, u, 0.14, H - 0.42, H, 0.24, trim)
  f.block(m, 0, w, H, H + 0.12, -0.3, 0.3, trim)
  for (let i = 0; i < n; i++) line.push([i * q, H + 0.75], [i * q + 0.14, H + 0.75], ...outline(i * q + 0.15, (i + 1) * q - 0.15, H + 1.2, 0.8), [(i + 1) * q - 0.14, H + 0.75])
  line.push([w, H + 0.75]); profile(f, m, line, H + 0.12, wall, trim, { lip: 0.09, jut: 0.08 })
  for (let i = 0; i < n; i++) f.fan(m, [[i * q + 0.24, H + 0.28], [(i + 1) * q - 0.24, H + 0.28], ...outline(i * q + 0.24, (i + 1) * q - 0.24, H + 0.92, 1).reverse()], 0.036, shade(wall, 0.72))
  profile(f, m, [[-0.95, 1.2], [-0.8, 1.5], [-0.56, 1.6], [-0.5, 2.1], [-0.28, 2.25], [0, 2.6], [0.28, 2.25], [0.5, 2.1], [0.56, 1.6], [0.8, 1.5], [0.95, 1.2]].map(([u, v]) => [c + u, H + v]), H + 0.12, wall, trim, { d: 0.12, lip: 0.1, jut: 0.1 })
  f.prism(m, oval(c, H + 1.55, 0.24, 0.32), 0.12, 0.18, trim); turned(f, m, c, H + 2.55, -0.1, 0.6, URN, trim, 10)
}
// 92: a gallery of small arches in threes with sgraffito in them, on a string of brackets under a dark edge.
function gallery(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), n = Math.round(w / 2.7), q = w / n, T = H + 1.75, line = [[0, T], [w, T]]
  for (let u = 0.3; u < w - 0.1; u += 0.9) for (const e of [0, 0.22]) bracket(f, m, u + e, 0.12, H - 0.62, H, 0.26, trim)
  f.block(m, 0, w, H, H + 0.14, -0.3, 0.34, trim); f.block(out.get("sheet"), 0, w, H + 0.14, H + 0.17, -0.3, 0.37, [0.26, 0.21, 0.19])
  profile(f, m, line, H + 0.14, wall, trim, { d: 0.06, lip: 0.14, jut: 0.16 })
  for (let i = 0; i < n; i++) for (let k = -1; k < 2; k++) {
    const c = (i + 0.5) * q + k * 0.56, top = outline(c - 0.2, c + 0.2, H + 1.42, 1)
    f.fan(m, [[c - 0.2, H + 0.42], [c + 0.2, H + 0.42], ...top.slice().reverse()], 0.066, SOOT); scratched(f, m, c - 0.18, c + 0.18, H + 0.44, H + 0.92, 0.07)
    for (const u of [c - 0.28, c + 0.28]) { f.block(m, u - 0.06, u + 0.06, H + 0.36, H + 1.2, 0.06, 0.14, trim); f.block(m, u - 0.09, u + 0.09, H + 1.2, H + 1.28, 0.06, 0.17, trim) }
  }
}
export const PARAPETS = { gallery, palace, sgraffito, shells, arcade, horned, wreath, eagle, battlement }
