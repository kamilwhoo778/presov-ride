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
export const OWN = { palace, nouveau, girl }
