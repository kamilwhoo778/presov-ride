// Bay windows, sgraffito and the balcony figure of single houses in Hlavná, drawn after photographs of those houses.
import { Frame, outline, pierced, glazing, surround, flowers, shade, mix } from "./facade.js"

const ROSE = [0.5, 0.31, 0.29], CREAM = [0.86, 0.82, 0.72], SHEET = [0.24, 0.2, 0.18]
const disc = (c, v, r, n = 12) => Array.from({ length: n }, (_, i) => [c + Math.cos((i / n) * 6.2832) * r, v + Math.sin((i / n) * 6.2832) * r])

// A panel of sgraffito: pale scrolls, tulips and birds scratched into rose plaster. d: how far it stands out.
export function scratched(f, m, u0, u1, v0, v1, d, back = ROSE) {
  const h = v1 - v0, n = Math.max(1, Math.round((u1 - u0) / (h * 1.1))), q = (u1 - u0) / n, z = d + 0.004
  f.rect(m, u0, u1, v0, v1, d, back)
  const arc = (c, v, r, a, b, t = 0.022) => { for (let i = 0; i < 8; i++) { const p = (k, r) => f.p(c + Math.cos(k) * r, v + Math.sin(k) * r, z), x = a + ((b - a) * i) / 8, y = a + ((b - a) * (i + 1)) / 8; m.quad(...(b > a ? [p(x, r), p(x, r + t), p(y, r + t), p(y, r)] : [p(y, r), p(y, r + t), p(x, r + t), p(x, r)]), CREAM, null, [f.n[0], 0, f.n[1]]) } }
  for (let i = 0; i < n; i++) {
    const c = u0 + (i + 0.5) * q, v = v0 + h * 0.12
    f.rect(m, c - 0.012, c + 0.012, v, v + h * 0.42, z, CREAM)
    f.fan(m, [[c - h * 0.05, v + h * 0.42], [c + h * 0.05, v + h * 0.42], [c + h * 0.12, v + h * 0.72], [c + h * 0.04, v + h * 0.6], [c, v + h * 0.76], [c - h * 0.04, v + h * 0.6], [c - h * 0.12, v + h * 0.72]], z, CREAM)
    for (const s of [-1, 1]) {
      arc(c + s * h * 0.24, v + h * 0.2, h * 0.16, 0, 5.2 * s); arc(c + s * h * 0.36, v + h * 0.56, h * 0.11, 3.1, 3.1 - 4.6 * s)
      f.fan(m, disc(c + s * h * 0.24, v + h * 0.2, h * 0.04, 8), z, CREAM); f.fan(m, disc(c + s * h * 0.36, v + h * 0.56, h * 0.035, 8), z, CREAM)
    }
  }
  for (const v of [v0 + 0.03, v1 - 0.05]) f.rect(m, u0, u1, v, v + 0.02, z, CREAM)
}

// A bay with three glazed sides. q: depth d, front (openings in the front), arch, sill and head of the openings, bowl
// (how far the round base reaches down), roof (height of the small roof), band (sgraffito under the cornice).
export function bay(f, out, c, w, v0, v1, wall, trim, frame, r, q) {
  const m = out.get("plaster"), sheet = out.get("sheet"), d = q.d, s = q.side ?? w * 0.26, plan = [[c - w / 2, 0], [c - w / 2 + s, d], [c + w / 2 - s, d], [c + w / 2, 0]]
  for (let i = 0; i < 3; i++) {
    const [a, b] = [plan[i], plan[i + 1]], A = f.p(...[a[0], 0, a[1]]), B = f.p(b[0], 0, b[1]), g = new Frame([A[0], A[2]], [B[0], B[2]]), n = i === 1 ? q.front : 1, k = g.w / n
    for (let j = 0; j < n; j++) {
      const wide = Math.min(k * 0.66, q.wide || 0.7), o = { u0: (j + 0.5) * k - wide / 2, u1: (j + 0.5) * k + wide / 2, v0: v0 + q.sill, v1: v0 + q.head, arch: q.arch }, top = pierced(g, m, j * k, (j + 1) * k, v0, v1, o, 0.13, wall)
      glazing(g, out, o, top, -0.1, frame, r, { parts: 1 }); surround(g, m, o, top, trim, "none", false)
    }
    // Sill, foot and head mouldings run round the bay.
    for (const [y0, y1, e] of [[v0 - 0.06, v0 + 0.08, 0.12], [v0 + q.sill - 0.17, v0 + q.sill - 0.05, 0.1], [v1 - 0.3, v1 - 0.18, 0.08], [v1 - 0.18, v1, 0.2]]) g.block(m, -0.05, g.w + 0.05, y0, y1, 0, e, trim)
    if (q.band) scratched(g, m, 0.05, g.w - 0.05, v0 + q.head + 0.22, v1 - 0.36, 0.02)
    else for (let u = 0.12; u < g.w - 0.1; u += 0.24) g.block(m, u, u + 0.12, v0 + 0.16, v0 + q.sill - 0.24, 0, 0.03, shade(trim, 0.92))
    if (q.band) for (const u of [0.1, g.w / 2, g.w - 0.1]) { g.block(m, u - 0.06, u + 0.06, v1 - 0.62, v1 - 0.3, 0, 0.12, trim); g.block(m, u - 0.05, u + 0.05, v1 - 0.8, v1 - 0.62, 0, 0.06, trim) }
    for (let j = 0; j < 7; j++) {
      const at = (t, p) => { const z = Math.sqrt(Math.max(0, 1 - t * t)); return f.p(c + (p[0] - c) * (0.12 + 0.88 * z), v0 - 0.05 - t * q.bowl, p[1] * z) }
      m.quad(at((j + 1) / 7, a), at((j + 1) / 7, b), at(j / 7, b), at(j / 7, a), q.band ? wall : trim)
    }
    const e = 0.22, over = ([x, y], up) => f.p(c + (x - c) * (1 + e / (w / 2)), v1 + up, y ? y + e : 0), tip = f.p(c + (a[0] + b[0] - 2 * c) * 0.18, v1 + q.roof, 0)
    sheet.tri(over(a, 0.02), over(b, 0.02), tip, [g.n[0] * 0.6, 0.8, g.n[1] * 0.6], [[0, 0], [1, 0], [0.5, 1]], q.tiles || SHEET)
    if (i === 1) { const t = [-1, 1].map((k) => f.p(c + k * (w / 2 - s) * 0.36, v1 + q.roof, 0)); sheet.quad(over(a, 0.02), over(b, 0.02), t[1], t[0], q.tiles || SHEET) }
  }
}

// 86: three bays with small arched windows, joined by a carved band under all windows and a moulding above them.
function palace(f, out, s) {
  const { gh, r } = s, m = out.get("plaster"), w = f.w, stone = [0.68, 0.65, 0.6], v = gh + 0.3
  f.block(m, 0, w, v, v + 0.1, 0, 0.14, stone); f.block(m, 0, w, v + 0.1, v + 0.46, 0, 0.05, stone, false); f.block(m, 0, w, v + 0.46, v + 0.56, 0, 0.12, stone)
  for (let u = 0.2; u < w - 0.2; u += 0.42) f.prism(m, disc(u, v + 0.28, 0.12, 10), 0.05, 0.085, shade(stone, 1.08))
  f.block(m, 0, w, gh + 2.72, gh + 2.82, 0, 0.1, stone)
  for (const c of [0.105, 0.625, 0.9]) bay(f, out, Math.min(w - 1.5, Math.max(1.5, c * w)), 2.75, gh + 0.25, gh + 3.05, s.wall, stone, s.frame, r, { d: 0.62, front: 2, wide: 0.56, arch: 1, sill: 0.62, head: 2.15, bowl: 0.55, roof: 0.55, tiles: [0.42, 0.36, 0.33] })
}
// 92: an Art Nouveau bay at the right end, sgraffito between the windows and under the gallery.
function nouveau(f, out, s) {
  const { gh, r } = s, m = out.get("plaster"), w = f.w, c = w - 1.75, gaps = s.up.map((q) => (Array.isArray(q) ? q[0] : q) * w)
  bay(f, out, c, 2.5, gh + 0.1, gh + 4.15, s.wall, [0.9, 0.86, 0.8], s.frame, r, { d: 0.95, front: 1, wide: 0.8, arch: 0.2, sill: 0.75, head: 2.95, bowl: 0.95, roof: 0.7, band: true })
  for (let i = 0; i < gaps.length; i++) { const a = gaps[i] + 0.85, b = i < gaps.length - 1 ? gaps[i + 1] - 0.85 : c - 1.45; if (b - a > 0.3) scratched(f, m, a, b, gh + 1.55, gh + 1.95, 0.02) }
}
// 97: long balcony before two windows with geraniums, and a girl of bronze with small wings who sits on its corner.
function girl(f, out, s) {
  const b = out.get("bronze"), col = [0.3, 0.27, 0.27], u = s.balc[1] * f.w + 0.1, v = s.gh + 1.76, d = 0.86, p = f.p(u, 0, d), at = (x, y, z) => f.p(u + x, v + y, d + z), limb = (a, c, r0, r1) => b.bar(at(...a), at(...c), r0, r1, 9, col)
  b.lathe(p[0], v, p[2], [[0, 0], [0.17, 0.01], [0.19, 0.08], [0.13, 0.2], [0.11, 0.3], [0.15, 0.44], [0.13, 0.53], [0.05, 0.57], [0.045, 0.63], [0.09, 0.67], [0.112, 0.75], [0.1, 0.84], [0.05, 0.9], [0, 0.91]], 14, col)
  for (const k of [-1, 1]) {
    limb([k * 0.08, 0.07, 0.05], [k * 0.09, 0.05, 0.42], 0.075, 0.055); limb([k * 0.09, 0.05, 0.42], [k * 0.07 + 0.04, -0.36, 0.5], 0.055, 0.035); limb([k * 0.07 + 0.04, -0.36, 0.48], [k * 0.07 + 0.05, -0.4, 0.64], 0.04, 0.025)
    limb([k * 0.15, 0.5, 0], [k * 0.21, 0.27, -0.05], 0.045, 0.035); limb([k * 0.21, 0.27, -0.05], [k * 0.19, 0.03, 0.03], 0.035, 0.025)
    const wing = [at(k * 0.05, 0.45, -0.13), at(k * 0.3, 0.62, -0.3), at(k * 0.27, 0.3, -0.28), at(k * 0.08, 0.22, -0.15)]; b.quad(...wing, col); b.quad(...wing.reverse(), col)
  }
  const a = s.balc[1] * f.w, e = s.balc[2] * f.w
  flowers(f, out, a + 0.5, e, s.gh + 1.62, 0.93, [0.78, 0.08, 0.08], s.r); flowers(f, out, a + 0.3, e, s.gh + 0.72, 0.93, [0.74, 0.1, 0.09], s.r)
}
// 133: the middle window opens under a high arch onto a small balcony.
function loggia(f, out, s) {
  const m = out.get("plaster"), c = 0.519 * f.w, R = 1.5, v = s.gh + 2.05, col = shade(s.trim, 0.96)
  for (const k of [-1, 1]) { f.block(m, c + k * (R + 0.16) - 0.16, c + k * (R + 0.16) + 0.16, s.gh + 0.14, v, 0, 0.14, col); f.block(m, c + k * (R + 0.16) - 0.22, c + k * (R + 0.16) + 0.22, v - 0.02, v + 0.14, 0, 0.2, col) }
  band(f, m, c, v + 0.12, R, 0.3, 0.14, col, 0.62)
  f.block(m, c - 0.14, c + 0.14, v + 0.12 + R * 0.62 - 0.02, v + 0.12 + R * 0.62 + 0.42, 0, 0.24, col)
}
// A flat moulding along an arch: radius r, width t, relief d; flat: height of the arch as a share of its radius.
function band(f, m, c, v, r, t, d, col, flat = 1) {
  const at = (a, q, e) => f.p(c - Math.cos(a) * q, v + Math.sin(a) * q * flat, e), n = 14
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI
    m.quad(at(a, r, d), at(b, r, d), at(b, r + t, d), at(a, r + t, d), col, null, [f.n[0], 0, f.n[1]])
    m.quad(at(a, r + t, d), at(b, r + t, d), at(b, r + t, 0), at(a, r + t, 0), col); m.quad(at(b, r, d), at(a, r, d), at(a, r, 0), at(b, r, 0), shade(col, 0.85))
  }
}
// 144, the pharmacy: a terrace on four stone columns with arches between them, an iron railing and a dark awning.
function pharmacy(f, out, s) {
  const [a, b] = s.porch, g = new Frame(a, b), m = out.get("plaster"), st = out.get("stone"), iron = out.get("metal"), w = g.w, v = s.gh - 0.12, back = -1.75, STONE = [0.72, 0.68, 0.6], DARK = [0.13, 0.13, 0.14]
  const xs = [0.32, w * 0.345, w * 0.655, w - 0.32], low = 2.55
  for (const u of xs) {
    const [x, , z] = g.p(u, 0, -0.32)
    st.lathe(x, 0, z, [[0.36, 0], [0.36, 0.14], [0.31, 0.2], [0.28, 0.28], [0.275, 1.2], [0.245, low - 0.2], [0.3, low - 0.12], [0.33, low - 0.08]], 18, STONE); g.block(st, u - 0.34, u + 0.34, low - 0.08, low + 0.04, -0.66, 0.02, STONE)
  }
  // Spandrels over the arches, front and back, and the soffit between them.
  for (let i = 0; i < 3; i++) {
    const u0 = xs[i] + 0.27, u1 = xs[i + 1] - 0.27, top = outline(u0, u1, v - 0.3, Math.min(1, 1.9 / (u1 - u0))), A = i ? (xs[i] + xs[i]) / 2 : 0, B = i < 2 ? xs[i + 1] : w
    for (const [z, flip] of [[0, 0], [-0.62, 1]]) {
      const q = (p) => (flip ? m.quad(p[1], p[0], p[3], p[2], s.wall) : m.quad(...p, s.wall))
      for (let k = 0; k < top.length - 1; k++) { const [x, y] = [top[k], top[k + 1]]; q([g.p(...x, z), g.p(...y, z), g.p(y[0], v, z), g.p(x[0], v, z)]) }
      q([g.p(A, low, z), g.p(u0, low, z), g.p(u0, v, z), g.p(A, v, z)]); q([g.p(u1, low, z), g.p(B, low, z), g.p(B, v, z), g.p(u1, v, z)])
    }
    for (let k = 0; k < top.length - 1; k++) m.quad(g.p(...top[k + 1], 0), g.p(...top[k], 0), g.p(...top[k], -0.62), g.p(...top[k + 1], -0.62), shade(s.wall, 0.92))
  }
  for (const u of [0, w - 0.3]) g.block(m, u, u + 0.3, v - 0.75, v, back, -0.02, s.wall)
  g.block(m, -0.05, w + 0.05, v, v + 0.2, back, 0.08, s.wall); g.block(m, -0.16, w + 0.16, v + 0.2, v + 0.32, back, 0.2, s.trim)
  const y = v + 0.32
  g.block(iron, 0, w, y + 1.0, y + 1.05, -0.03, 0.02, DARK); g.block(iron, 0, w, y + 0.1, y + 0.13, -0.02, 0.01, DARK)
  for (let u = 0; u <= w; u += 0.13) g.block(iron, u, u + 0.02, y, y + 1.0, -0.015, 0.005, DARK, false)
  for (const u of [0, w - 0.03]) { g.block(iron, u, u + 0.03, y + 1.0, y + 1.05, back, 0, DARK); for (let d = back + 0.1; d < 0; d += 0.13) g.block(iron, u, u + 0.02, y, y + 1, d, d + 0.02, DARK, false) }
  // Awning: a quarter of a barrel.
  const cloth = out.get("cloth"), arc = (k) => { const t = (k / 6) * 1.35; return [y + 1.75 + Math.cos(t) * 1.15, back + 0.02 + Math.sin(t) * 1.75] }
  for (let k = 0; k < 6; k++) { const [y0, d0] = arc(k), [y1, d1] = arc(k + 1), q = [g.p(0.2, y1, d1), g.p(w - 0.2, y1, d1), g.p(w - 0.2, y0, d0), g.p(0.2, y0, d0)]; cloth.quad(...q, [0.09, 0.09, 0.1]); cloth.quad(...q.slice().reverse(), [0.07, 0.07, 0.08]) }
  for (const u of [0.2, w - 0.2]) for (let k = 0; k < 6; k++) { const [y0, d0] = arc(k), [y1, d1] = arc(k + 1), q = [g.p(u, y0, back), g.p(u, y0, d0), g.p(u, y1, d1), g.p(u, y1, back)]; cloth.quad(...q, [0.09, 0.09, 0.1]); cloth.quad(...q.slice().reverse(), [0.09, 0.09, 0.1]) }
  // The green cross at the corner and the snake and bowl over the window.
  const c = f.w - 0.95, green = [0.05, 0.42, 0.3], lamp = out.get("paint"); for (const [p, q] of [[0.42, 0.14], [0.14, 0.42]]) f.block(lamp, c - p, c + p, s.gh + 0.05 - q, s.gh + 0.05 + q, 0.12, 0.26, green)
  f.prism(m, disc(0.88 * f.w, s.gh - 0.42, 0.34, 18), 0, 0.05, s.trim); f.prism(m, disc(0.88 * f.w, s.gh - 0.42, 0.27, 18), 0.05, 0.06, green)
}
// 56: white stucco scrolls over the windows, orange pilasters, a stone portal with a keystone.
function mint(f, out, s) {
  const m = out.get("plaster"), white = [0.88, 0.88, 0.84], w = f.w, gold = s.trim, H = s.gh + (s.levels - 1) * s.uh + 0.55, scroll = (c, v, W, h) => {
    for (const k of [-1, 1]) for (const [x, r] of [[0.3, 0.42], [0.17, 0.2], [0.44, 0.16]]) { const R = r * h; f.prism(m, disc(c + k * x * W, v + h * 0.5, R, 12), 0, 0.05, white); f.prism(m, disc(c + k * x * W, v + h * 0.5, R * 0.6, 10), 0.05, 0.052, shade(s.wall, 0.95)); f.prism(m, disc(c + k * x * W, v + h * 0.5, R * 0.3, 8), 0.05, 0.075, white) }
    f.prism(m, [[c - h * 0.16, v + h * 0.12], [c + h * 0.16, v + h * 0.12], [c + h * 0.3, v + h * 0.62], [c + h * 0.12, v + h * 0.72], [c, v + h * 0.95], [c - h * 0.12, v + h * 0.72], [c - h * 0.3, v + h * 0.62]], 0, 0.08, white)
  }
  for (const c of [0.27, 0.53, 0.85]) scroll(c * w, H - 0.98, 1.25, 0.36)
  scroll(0.84 * w, s.gh - 0.5, 1.5, 0.36)
  for (const [u, t] of [[0.02, 0.6], [w * 0.4 - 0.1, 0.2], [w * 0.68 - 0.1, 0.2], [w - 0.32, 0.3]]) { f.block(m, u, u + t, t > 0.25 ? s.gh + 0.14 : H - 1.25, H - 0.5, 0, 0.07, gold); f.block(m, u - 0.02, u + t + 0.02, H - 0.62, H - 0.5, 0, 0.12, gold) }
  f.block(m, 0, w, s.gh - 0.02, s.gh + 0.2, 0, 0.15, gold); f.block(m, 0, w, s.gh + 0.2, s.gh + 0.28, 0, 0.22, gold)
}
export const OWN = { mint,  palace, nouveau, girl, loggia, pharmacy }

// Side walls that a photograph shows. 144 towards the side street: seven axes, four of them blind, over blind arches.
function pharmacySide(f, out, s, H) {
  const { gh, wall, trim, r } = s, m = out.get("plaster"), st = out.get("stone"), w = f.w, at = [0.142, 0.28, 0.407, 0.529, 0.65, 0.769, 0.882].map((k) => k * w), open = [3, 4, 6], base = 0.95, cream = shade(trim, 1.02)
  const row = (v0, v1, y0, y1, arch) => {
    const list = open.map((i) => at[i]); let u = 0
    list.forEach((c, k) => {
      const end = k < list.length - 1 ? (c + list[k + 1]) / 2 : w, o = { u0: c - 0.5, u1: c + 0.5, v0: y0, v1: y1, arch }, top = pierced(f, m, u, end, v0, v1, o, 0.2, wall)
      glazing(f, out, o, top, -0.17, [0.86, 0.85, 0.82], r); u = end
    })
  }
  row(0, gh, 1.35, 2.75, 0); row(gh, H, gh + 1.0, gh + 2.95, 0)
  f.block(st, 0, w, 0, base, 0, 0.09, [0.7, 0.66, 0.57]); f.block(st, 0, w, base, base + 0.09, 0, 0.13, [0.72, 0.68, 0.6])
  at.forEach((c, i) => {
    const blind = !open.includes(i), y = gh + 1.0
    if (blind) { f.rect(m, c - 0.5, c + 0.5, y, y + 1.95, 0.006, shade(wall, 0.95)); f.rect(m, c - 0.5, c + 0.5, 1.1, 2.75, 0.006, shade(wall, 0.95)) }
    for (const k of [-1, 1]) { f.block(m, c + k * 0.58 - 0.08, c + k * 0.58 + 0.08, y, y + 2.03, 0, 0.06, cream); f.block(m, c + k * 0.66 - 0.12, c + k * 0.66 + 0.12, base + 0.09, 2.75, 0, 0.07, wall) }
    f.block(m, c - 0.66, c + 0.66, y + 1.95, y + 2.05, 0, 0.07, cream); f.block(m, c - 0.78, c + 0.78, y + 2.27, y + 2.42, 0, 0.17, cream)
    band(f, m, c, 2.89, 0.54, 0.14, 0.08, cream); f.rect(m, c - 0.5, c + 0.5, 2.75, 2.89, 0.01, wall)
  })
  f.block(m, 0, w, 2.75, 2.89, 0, 0.1, cream); f.block(m, 0, w, gh - 0.1, gh + 0.06, 0, 0.12, cream); f.block(m, 0, w, gh + 0.06, gh + 0.16, 0, 0.2, cream); f.block(m, 0, w, gh + 0.88, gh + 0.98, 0, 0.09, cream)
  f.block(m, 0, 0.42, gh + 0.16, H - 0.5, 0, 0.05, wall)
  // Deep eaves on small brackets.
  f.block(m, 0, w, H - 0.62, H - 0.5, 0, 0.1, cream); f.block(m, -0.4, w, H - 0.14, H, 0, 0.55, cream); for (let u = 0.2; u < w; u += 0.95) f.block(m, u - 0.07, u + 0.07, H - 0.36, H - 0.14, 0, 0.42, cream)
}
export const FLANKS = { pharmacy: pharmacySide }

