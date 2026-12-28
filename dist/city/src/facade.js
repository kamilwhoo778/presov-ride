// Burgher-house façades: walls with real openings, frames, sills, pediments, shopfronts and cornices.
import { random, raise, light } from "./geometry.js"
import { archway } from "./passages.js"

import { PARAPETS } from "./attics.js"
import { OWN } from "./bays.js"

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
export const shade = (c, k) => c.map((v) => Math.max(0, Math.min(1, v * k)))
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const WHITE = rgb("#ece6d8"), FRAME = rgb("#e9e5da"), BROWN = rgb("#5a3a26"), DARK = rgb("#2b2623"), GREEN = rgb("#1f3d31")
const PALETTE = ["#ecd9a0", "#e8c886", "#dfb89a", "#e5c1a9", "#cfd8bd", "#b9cdbf", "#d9dfe2", "#c4d2dc", "#eee3c8", "#e2d2b2", "#d8b3a0", "#e9d3b8", "#f0e2ae", "#d6cfc2"]

// A wall plane. u runs left to right as seen from outside, v is height, d is distance out of the wall.
export class Frame {
  constructor(a, b) {
    this.a = a
    this.w = Math.hypot(b[0] - a[0], b[1] - a[1])
    this.u = [(b[0] - a[0]) / this.w, (b[1] - a[1]) / this.w]
    this.n = [-this.u[1], this.u[0]]
    this.light = light.open(a, b, this.u, this.n, this.w)
  }
  p(u, v, d = 0) { light.now = this.light; return [this.a[0] + this.u[0] * u + this.n[0] * d, v, this.a[1] + this.u[1] * u + this.n[1] * d] }
  rect(m, u0, u1, v0, v1, d, col, uvs) {
    if (u1 - u0 < 1e-4 || v1 - v0 < 1e-4) return
    m.quad(this.p(u0, v0, d), this.p(u1, v0, d), this.p(u1, v1, d), this.p(u0, v1, d), col, uvs || [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [this.n[0], 0, this.n[1]])
  }
  // Moulding: front, top, bottom and both ends.
  block(m, u0, u1, v0, v1, d0, d1, col, under = true) {
    this.rect(m, u0, u1, v0, v1, d1, col)
    m.quad(this.p(u0, v1, d1), this.p(u1, v1, d1), this.p(u1, v1, d0), this.p(u0, v1, d0), col, [[u0, 0], [u1, 0], [u1, d1], [u0, d1]])
    if (under) m.quad(this.p(u0, v0, d0), this.p(u1, v0, d0), this.p(u1, v0, d1), this.p(u0, v0, d1), col, [[u0, 0], [u1, 0], [u1, d1], [u0, d1]])
    m.quad(this.p(u0, v0, d0), this.p(u0, v0, d1), this.p(u0, v1, d1), this.p(u0, v1, d0), col, [[0, v0], [d1, v0], [d1, v1], [0, v1]])
    m.quad(this.p(u1, v0, d1), this.p(u1, v0, d0), this.p(u1, v1, d0), this.p(u1, v1, d1), col, [[0, v0], [d1, v0], [d1, v1], [0, v1]])
  }
  // Convex or fan-shaped polygon in the wall plane, from (u, v) points counter-clockwise.
  fan(m, points, d, col, uv = (u, v) => [u, v]) {
    const n = [this.n[0], 0, this.n[1]]
    for (let i = 1; i < points.length - 1; i++) {
      const t = [points[0], points[i], points[i + 1]]
      m.tri(...t.map(([u, v]) => this.p(u, v, d)), n, t.map(([u, v]) => uv(u, v)), col)
    }
  }
  // Raised polygon with side faces, for pediments and gables.
  prism(m, points, d0, d1, col) {
    this.fan(m, points, d1, col)
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length]
      m.quad(this.p(a[0], a[1], d1), this.p(a[0], a[1], d0), this.p(b[0], b[1], d0), this.p(b[0], b[1], d1), col)
    }
  }
}

// Top outline of an opening from left to right. arch: 0 flat, 1 full semicircle, between = segmental.
export function outline(u0, u1, top, arch) {
  if (!arch) return [[u0, top], [u1, top]]
  if (arch === "gothic") {
    const w = u1 - u0, spring = top - w * 0.86, out = []
    for (let i = 0; i <= 6; i++) { const a = Math.PI - (i / 6) * (Math.PI / 3); out.push([u1 + Math.cos(a) * w, spring + Math.sin(a) * w * 0.993]) }
    for (let i = 5; i >= 0; i--) { const a = (i / 6) * (Math.PI / 3); out.push([u0 + Math.cos(a) * w, spring + Math.sin(a) * w * 0.993]) }
    out[0] = [u0, spring]; out[out.length - 1] = [u1, spring]
    return out
  }
  const w = (u1 - u0) / 2, rise = w * arch, r = (w * w + rise * rise) / (2 * rise), n = arch > 0.7 ? (u1 - u0 > 3 ? 22 : 12) : 6, a0 = Math.asin(Math.min(1, w / r)), out = []
  for (let i = 0; i <= n; i++) {
    const a = -a0 + (2 * a0 * i) / n
    out.push([(u0 + u1) / 2 + Math.sin(a) * r, top - r + Math.cos(a) * r])
  }
  out[0][0] = u0
  out[n][0] = u1
  return out
}
// Wall between u0..u1, v0..v1 with one opening, plus the reveal around it.
export function pierced(f, m, u0, u1, v0, v1, o, depth, col, reveal = col, d = 0) {
  const top = outline(o.u0, o.u1, o.v1, o.arch || 0)
  f.rect(m, u0, o.u0, v0, v1, d, col)
  f.rect(m, o.u1, u1, v0, v1, d, col)
  f.rect(m, o.u0, o.u1, v0, o.v0, d, col)
  const n = [f.n[0], 0, f.n[1]]
  for (let i = 0; i < top.length - 1; i++) {
    const [a, b] = [top[i], top[i + 1]]
    m.quad(f.p(a[0], a[1], d), f.p(b[0], b[1], d), f.p(b[0], v1, d), f.p(a[0], v1, d), col, [[a[0], a[1]], [b[0], b[1]], [b[0], v1], [a[0], v1]], n)
    m.quad(f.p(a[0], a[1], d - depth), f.p(b[0], b[1], d - depth), f.p(b[0], b[1], d), f.p(a[0], a[1], d), shade(reveal, 0.8), [[a[0], 0], [b[0], 0], [b[0], depth], [a[0], depth]])
  }
  const l = top[0], r = top[top.length - 1]
  m.quad(f.p(o.u0, o.v0, d), f.p(o.u0, o.v0, d - depth), f.p(o.u0, l[1], d - depth), f.p(o.u0, l[1], d), reveal)
  m.quad(f.p(o.u1, o.v0, d - depth), f.p(o.u1, o.v0, d), f.p(o.u1, r[1], d), f.p(o.u1, r[1], d - depth), reveal)
  m.quad(f.p(o.u0, o.v0, d), f.p(o.u1, o.v0, d), f.p(o.u1, o.v0, d - depth), f.p(o.u0, o.v0, d - depth), reveal)
  return top
}
// What a shop window shows: goods, books, bar, clothes, office, white shelves, salon, nothing.
const TRADE = [[1, /book|station|copy|religion|kiosk|music/], [2, /cafe|restaurant|bar|pub|nightclub|wine|alcohol|fast_food|ice_cream|confection|pastry|bakery|deli/], [3, /clothes|shoes|household_linen|sewing|tailor|outdoor|baby/], [4, /bank|travel|office|pawn|estate|insurance|bureau|doors|laundry/], [5, /optic|pharmacy|cosmet|chemist|jewel|perfum|health|mobile|electronics|cannabis|e-cig/], [6, /beauty|hair|massage|tattoo|clinic|doctor|dentist/]]
export const trade = (kind) => (TRADE.find(([, re]) => re.test(kind || "")) || [0])[0]
// Number of the house that is being built. Its windows carry it, and the rooms behind them follow from it.
const houses = new Map(), house = { seed: 1 }, numbered = (id) => { if (!houses.has(id)) houses.set(id, houses.size + 1); return houses.get(id) }
export function glazing(f, out, o, top, d, col, r, opt = {}) {
  const glass = out.get("glass"), paint = out.get("paint")
  // Tint varies per window: dark rooms, pale curtains.
  const k = r(), tint = opt.shop ? [Math.pow((opt.kind + 0.5) / 8, 1 / 2.2), Math.pow(Math.min(1, raise.y / 2), 1 / 2.2), 1] : k < 0.3 ? [0.75, 0.72, 0.66] : k < 0.5 ? [0.5, 0.46, 0.4] : [0.2, 0.22, 0.24]
  f.fan(glass, [[o.u0, o.v0], [o.u1, o.v0], ...top.slice().reverse()], d, tint, (u) => [2 + house.seed + (Math.max(-3.9, (opt.shop ? 0 : o.v0 - 0.85) + raise.y) + 4) / 64, u])
  const t = opt.t || 0.07, z = d + 0.035, lo = top[0][1], w = o.u1 - o.u0
  f.block(paint, o.u0, o.u0 + t, o.v0, lo, d, z, col)
  f.block(paint, o.u1 - t, o.u1, o.v0, lo, d, z, col)
  f.block(paint, o.u0 + t, o.u1 - t, o.v0, o.v0 + t * 1.3, d, z, col)
  for (let i = 0; i < top.length - 1; i++) {
    const [a, b] = [top[i], top[i + 1]]
    paint.quad(f.p(a[0], a[1] - t, z), f.p(b[0], b[1] - t, z), f.p(b[0], b[1], z), f.p(a[0], a[1], z), col)
  }
  const parts = opt.parts ?? (w > 0.7 ? 2 : 1)
  for (let i = 1; i < parts; i++) f.block(paint, o.u0 + (w * i) / parts - t * 0.55, o.u0 + (w * i) / parts + t * 0.55, o.v0 + t, Math.max(lo, o.v1 - t * 1.5), d, z + 0.012, col)
  const cross = opt.cross ?? (o.v1 - o.v0 > 1.3 ? 0.68 : 0)
  if (cross) f.block(paint, o.u0 + t, o.u1 - t, o.v0 + (o.v1 - o.v0) * cross - t * 0.45, o.v0 + (o.v1 - o.v0) * cross + t * 0.45, d, z + 0.006, col)
}
export function door(f, out, o, top, d, col, r) {
  const wood = out.get("wood"), lo = Math.min(top[0][1], o.v0 + 2.7), w = o.u1 - o.u0
  if (lo < o.v1 - 0.3 || top.length > 2) {
    // Fanlight above the door leaves.
    f.fan(out.get("glass"), [[o.u0, lo], [o.u1, lo], ...top.slice().reverse()], d, [0.2, 0.2, 0.2], (u, v) => [u, v])
    f.block(out.get("paint"), o.u0, o.u1, lo - 0.06, lo + 0.05, d, d + 0.06, col)
    for (let i = 1; i < 5; i++) f.block(out.get("paint"), o.u0 + (w * i) / 5 - 0.02, o.u0 + (w * i) / 5 + 0.02, lo, lo + (o.v1 - lo) * (i === 1 || i === 4 ? 0.62 : 0.95), d, d + 0.03, col)
  }
  col = shade(col, 0.62)
  f.rect(wood, o.u0, o.u1, o.v0, lo, d, col, [[0, 0], [w, 0], [w, lo], [0, lo]])
  for (const side of [0, 1]) {
    const a = o.u0 + (w / 2) * side
    for (const [v0, v1] of [[0.18, 0.85], [1.0, 1.75], [1.88, lo - o.v0 - 0.18]])
      if (v1 - v0 > 0.15) f.block(wood, a + 0.12, a + w / 2 - 0.12, o.v0 + v0, o.v0 + v1, d, d + 0.035, shade(col, 0.86))
  }
  f.block(out.get("paint"), (o.u0 + o.u1) / 2 - 0.025, (o.u0 + o.u1) / 2 + 0.025, o.v0, lo, d, d + 0.05, shade(col, 0.8))
  f.block(out.get("metal"), (o.u0 + o.u1) / 2 + 0.07, (o.u0 + o.u1) / 2 + 0.2, o.v0 + 1.02, o.v0 + 1.06, d + 0.03, d + 0.1, [0.75, 0.6, 0.35])
}
export function surround(f, m, o, top, trim, style, sill = true) {
  const t = 0.13, lo = top[0][1], mid = (o.u0 + o.u1) / 2, w = o.u1 - o.u0
  f.block(m, o.u0 - t, o.u0, o.v0, lo, 0, 0.045, trim)
  f.block(m, o.u1, o.u1 + t, o.v0, lo, 0, 0.045, trim)
  for (let i = 0; i < top.length - 1; i++) {
    const [a, b] = [top[i], top[i + 1]], out = ([u, v]) => { if (top.length === 2) return [u + (u < mid ? -t : t), v + t]; const l = Math.hypot(u - mid, v - lo + w * 0.4) || 1; return [u + ((u - mid) / l) * t * 1.25, v + ((v - lo + w * 0.4) / l) * t] }
    const c = out(a), e = out(b)
    m.quad(f.p(...a, 0.045), f.p(...b, 0.045), f.p(...e, 0.045), f.p(...c, 0.045), trim)
    m.quad(f.p(...c, 0.045), f.p(...e, 0.045), f.p(...e, 0), f.p(...c, 0), trim)
  }
  if (sill) {
    f.block(m, o.u0 - 0.2, o.u1 + 0.2, o.v0 - 0.11, o.v0, 0, 0.14, trim)
    f.block(m, o.u0 - 0.12, o.u0 + 0.02, o.v0 - 0.3, o.v0 - 0.11, 0, 0.08, trim)
    f.block(m, o.u1 - 0.02, o.u1 + 0.12, o.v0 - 0.3, o.v0 - 0.11, 0, 0.08, trim)
  }
  const y = o.v1 + t + 0.1, a = o.u0 - 0.26, b = o.u1 + 0.26
  if (style === "flat" || style === "tri" || style === "arc") {
    f.block(m, o.u0 - t, o.u1 + t, o.v1 + t, y, 0, 0.03, shade(trim, 0.95))
    f.block(m, a, b, y, y + 0.1, 0, 0.16, trim)
  }
  if (style === "tri") {
    f.prism(m, [[a, y + 0.1], [b, y + 0.1], [mid, y + 0.5]], 0, 0.06, shade(trim, 0.93))
    for (const [p, q] of [[a, mid], [mid, b]]) {
      const v0 = p === a ? y + 0.1 : y + 0.5, v1 = p === a ? y + 0.5 : y + 0.1
      m.quad(f.p(p, v0, 0.16), f.p(q, v1, 0.16), f.p(q, v1 + 0.09, 0.16), f.p(p, v0 + 0.09, 0.16), trim)
      m.quad(f.p(p, v0 + 0.09, 0.16), f.p(q, v1 + 0.09, 0.16), f.p(q, v1 + 0.09, 0), f.p(p, v0 + 0.09, 0), trim)
      m.quad(f.p(p, v0, 0), f.p(q, v1, 0), f.p(q, v1, 0.16), f.p(p, v0, 0.16), trim)
    }
  }
  if (style === "arc") {
    const arc = outline(a, b, y + 0.5, 0.5)
    for (let i = 0; i < arc.length - 1; i++) {
      const [p, q] = [arc[i], arc[i + 1]]
      m.quad(f.p(p[0], p[1] - 0.09, 0.15), f.p(q[0], q[1] - 0.09, 0.15), f.p(...q, 0.15), f.p(...p, 0.15), trim)
      m.quad(f.p(...p, 0.15), f.p(...q, 0.15), f.p(...q, 0), f.p(...p, 0), trim)
      m.quad(f.p(p[0], y + 0.1, 0.04), f.p(q[0], y + 0.1, 0.04), f.p(...q, 0.04), f.p(...p, 0.04), shade(trim, 0.92))
    }
  }
  if (style === "key" || style === "arc") f.block(m, mid - 0.09, mid + 0.09, o.v1 - 0.02, o.v1 + 0.24, 0, 0.09, trim)
}
export function flowers(f, out, u0, u1, v, d, col, r) {
  const m = out.get("leaf")
  f.block(out.get("paint"), u0, u1, v, v + 0.16, d, d + 0.18, [0.35, 0.2, 0.14])
  for (let u = u0; u < u1; u += 0.055) {
    const w = 0.09 + r() * 0.06, h = v + 0.1 + r() * 0.22 - (r() < 0.5 ? 0.2 : 0), z = d + 0.02 + r() * 0.24, c = r() < 0.62 ? shade(col, 0.75 + r() * 0.5) : [0.16 + r() * 0.1, 0.3 + r() * 0.12, 0.1]
    m.quad(f.p(u - w / 2, h, z), f.p(u + w / 2, h, z + 0.03), f.p(u + w / 2, h + w, z), f.p(u - w / 2, h + w, z - 0.03), c, [[2, 0], [2.99, 0], [2.99, 0.99], [2, 0.99]])
  }
}
export function balcony(f, out, u0, u1, v, trim) {
  const m = out.get("plaster"), iron = out.get("metal")
  f.block(m, u0, u1, v - 0.18, v, 0, 0.95, trim)
  for (const u of [u0 + 0.25, u1 - 0.25]) f.prism(m, [[u - 0.1, v - 0.7], [u + 0.1, v - 0.7], [u + 0.1, v - 0.18], [u - 0.1, v - 0.18]], 0, 0.5, trim)
  f.block(iron, u0, u1, v + 0.98, v + 1.03, 0.88, 0.93, DARK)
  f.block(iron, u0, u1, v + 0.08, v + 0.11, 0.89, 0.92, DARK)
  for (let u = u0; u <= u1; u += 0.12) f.block(iron, u, u + 0.018, v, v + 1, 0.895, 0.915, DARK, false)
  for (const u of [u0, u1 - 0.03]) for (let d = 0.06; d < 0.92; d += 0.12) f.block(iron, u, u + 0.03, v, v + 1, d, d + 0.018, DARK, false)
  for (const u of [u0, u1 - 0.04]) f.block(iron, u, u + 0.04, v + 0.98, v + 1.03, 0, 0.93, DARK)
}

export function describe(b) {
  const r = random(b.id), s = b.style || {}, seed = (house.seed = numbered(b.id))
  const levels = b.levels || (b.nr ? (r() < 0.8 ? 2 : 3) : 2)
  const wall = rgb(b.c || PALETTE[Math.floor(r() * PALETTE.length)])
  return {
    r, seed, levels, wall, trim: b.t ? rgb(b.t) : mix(WHITE, wall, 0.18 + r() * 0.15), ground: b.gc ? rgb(b.gc) : r() < 0.3 ? shade(wall, 0.9) : wall,
    gh: b.gh || 3.7 + r() * 0.4, uh: b.uh || 3.35 + r() * 0.35, bay: b.bay || 2.5 + r() * 0.6, bays: b.bays, ped: b.ped || ["flat", "tri", "arc", "key", "none", "flat"][Math.floor(r() * 6)],
    top: b.ped2 || ["flat", "none", "key"][Math.floor(r() * 3)], frame: b.fr ? rgb(b.fr) : r() < 0.55 ? FRAME : BROWN, arch: b.arch ?? (r() < 0.2 ? 0.35 : 0),
    band: b.band ?? r() < 0.5, pil: b.pil ?? r() < 0.35, gate: b.gate, attic: b.attic, own: b.own, porch: b.porch, balcony: b.balcony, oriel: b.oriel, garden: b.flowers, shops: b.shops || [], blind: b.blind, gf: b.gf, up: b.up, up2: b.up2, uw: b.uw, ut: b.ut, pls: b.pls, pan: b.pan, quo: b.quo, rustu: b.rustu, niche: b.niche, coat: b.coat, balc: b.balc, jul: b.jul, ori: b.ori, gfr: b.gfr ? rgb(b.gfr) : null, awn: b.awn, arch1: b.arch1, rusticated: b.rust ?? r() < 0.35, ground0: b.ground, wood: b.wood ? rgb(b.wood) : [BROWN, GREEN, rgb("#6d2f1f"), rgb("#4a2c1c")][Math.floor(r() * 4)],
  }
}
export const eaves = (s) => s.gh + (s.levels - 1) * s.uh + 0.55

// Detailed street front. sign(name, kind) returns texture coordinates for a shop sign.
export function streetFront(f, out, s, sign) {
  const { r, wall, trim, gh, uh, levels } = s, m = out.get("plaster"), w = f.w, H = eaves(s)
  if (w < 1.4) { f.rect(m, 0, w, 0, H, 0, wall); cornice(f, out, 0, w, H, trim, false); return }
  house.seed = s.seed
  if (s.gf) return measured(f, out, s, sign, H)
  const own = s.bays && w > s.width * 0.8, n = Math.max(1, own ? s.bays : Math.round(w / s.bay)), bw = w / n
  const way = s.way, taken = (i) => way && i * (w / n) < way.u1 + 0.3 && (i + 1) * (w / n) > way.u0 - 0.3
  let gate = s.gate ?? (w > 7 ? (r() < 0.5 ? 0 : n - 1) : -1), shops = s.shops.slice()
  let trading = shops.length ? trade(shops[0][1]) : 7
  const ground = s.ground, stone = shade(mix(wall, [0.6, 0.58, 0.55], 0.75), 1.3)
  if (way) { gate = -1; const l = Array.from({ length: n }, (_, i) => i).filter(taken); if (l.length) archway(f, out, l[0] * bw, (l[l.length - 1] + 1) * bw, gh, way, ground, trim) }
  for (let i = 0; i < n; i++) {
    const a = i * bw, b = a + bw, c = (a + b) / 2
    let o, top
    if (taken(i)) o = null
    else if (i === gate && bw > 2.1) {
      const h = Math.min(bw * 0.42, 1.35)
      o = { u0: c - h, u1: c + h, v0: 0.02, v1: Math.min(gh - 0.55, 3.25), arch: s.arch ? 0.9 : 0.55 }
      top = pierced(f, m, a, b, 0, gh, o, 0.42, ground)
      door(f, out, o, top, -0.4, s.wood, r)
      surround(f, m, o, top, trim, "key", false)
    } else if (s.ground0 === "windows") {
      o = { u0: c - 0.55, u1: c + 0.55, v0: 1.05, v1: 2.75, arch: s.arch }
      top = pierced(f, m, a, b, 0, gh, o, 0.2, ground)
      glazing(f, out, o, top, -0.18, s.frame, r)
      surround(f, m, o, top, trim, "none")
    } else {
      // Shopfront: display window or glazed door, sometimes arched.
      const isDoor = (i + (gate === 0 ? 1 : 0)) % 3 === 1 || n === 1, h = isDoor ? Math.min(0.62, bw * 0.4) : Math.min(bw * 0.37, 1.15)
      o = { u0: c - h, u1: c + h, v0: isDoor ? 0.02 : 0.55, v1: gh - 1.02, arch: s.arch ? 0.8 : 0 }
      top = pierced(f, m, a, b, 0, gh, o, 0.28, ground)
      const col = r() < 0.6 ? s.wood : DARK, shop = shops.length && !isDoor ? shops.shift() : null
      if (shop) trading = trade(shop[1])
      glazing(f, out, o, top, -0.25, col, r, { shop: true, kind: trading, t: isDoor ? 0.11 : 0.08, parts: isDoor ? 1 : h > 0.9 ? 2 : 1, cross: isDoor ? 0.8 : 0 })
      if (isDoor) f.block(out.get("paint"), o.u0 + 0.1, o.u1 - 0.1, 0.02, 0.5, -0.25, -0.2, col)
      surround(f, m, o, top, trim, "none", !isDoor)
      if (shop && sign) {
        const uv = sign(shop[0], shop[1]), width = Math.min(bw * 0.92, 2.9), h2 = width / 6
        f.block(out.get("paint"), c - width / 2 - 0.04, c + width / 2 + 0.04, gh - 0.86, gh - 0.86 + h2 + 0.06, 0, 0.07, DARK)
        f.rect(out.get("sign"), c - width / 2, c + width / 2, gh - 0.83, gh - 0.83 + h2, 0.075, [1, 1, 1], uv)
      }
      if (!isDoor && r() < 0.2 && bw > 2.2 && !s.awn) {
        // Striped awning.
        const col = [[0.5, 0.12, 0.1], [0.12, 0.3, 0.2], [0.75, 0.68, 0.5], [0.16, 0.22, 0.38]][Math.floor(r() * 4)], y = gh - 1.0, z = 1.15, paint = out.get("cloth")
        for (let k = 0, q = 10; k < q; k++) {
          const u0 = o.u0 - 0.15 + ((o.u1 - o.u0 + 0.3) * k) / q, u1 = o.u0 - 0.15 + ((o.u1 - o.u0 + 0.3) * (k + 1)) / q, cc = k % 2 ? [0.9, 0.87, 0.8] : col
          paint.quad(f.p(u0, y - 0.6, z), f.p(u1, y - 0.6, z), f.p(u1, y, 0.02), f.p(u0, y, 0.02), cc)
          paint.quad(f.p(u1, y - 0.61, z), f.p(u0, y - 0.61, z), f.p(u0, y - 0.01, 0.02), f.p(u1, y - 0.01, 0.02), shade(cc, 0.6))
          f.rect(paint, u0, u1, y - 0.8, y - 0.6, z, cc)
        }
      }
    }
    // Plinth on both sides of the opening.
    if (!o) { /* the way through the house */ } else if (o.v0 > 0.4) f.block(out.get("stone"), a, b, 0, 0.45, 0, 0.05, stone, false)
    else { f.block(out.get("stone"), a, o.u0 - 0.13, 0, 0.45, 0, 0.05, stone, false); f.block(out.get("stone"), o.u1 + 0.13, b, 0, 0.45, 0, 0.05, stone, false) }
    for (let k = 1; k < levels; k++) {
      const v0 = gh + (k - 1) * uh, v1 = k === levels - 1 ? H : v0 + uh, half = Math.min(0.56, bw * 0.27), tall = k === 1 ? 1.95 : levels === 2 ? 1.9 : 1.55
      const win = { u0: c - half, u1: c + half, v0: v0 + 0.85, v1: v0 + 0.85 + Math.min(tall, uh - 1.3), arch: k === 1 ? s.arch1 ?? s.arch : 0 }
      const t = pierced(f, m, a, b, v0, v1, win, 0.2, wall)
      glazing(f, out, win, t, -0.17, s.frame, r)
      surround(f, m, win, t, trim, k === 1 ? s.ped : s.top)
      if (s.garden || r() < 0.05) flowers(f, out, win.u0 - 0.1, win.u1 + 0.1, win.v0, 0.02, s.garden ? [0.82, 0.2, 0.42] : [0.8, 0.16, 0.12], r)
    }
  }
  if (s.rusticated) for (let v = 0.75; v < gh - 0.2; v += 0.42)
    for (let i = 0; i < n; i++) { const a = i * bw, q = bw * 0.1; f.rect(m, a, a + q, v, v + 0.03, 0.004, shade(ground, 0.6)); f.rect(m, a + bw - q, a + bw, v, v + 0.03, 0.004, shade(ground, 0.6)) }
  if (levels < 2 && H > gh) f.rect(m, 0, w, gh, H, 0, wall) // a house of one storey: the strip up to the eaves
  // String course over the ground floor.
  f.block(m, 0, w, gh - 0.1, gh + 0.04, 0, 0.1, trim)
  f.block(m, 0, w, gh + 0.04, gh + 0.14, 0, 0.16, trim)
  if (s.band && levels > 2) f.block(m, 0, w, gh + uh - 0.02, gh + uh + 0.12, 0, 0.09, trim)
  if (s.pil) for (const u of [0.02, w - 0.42]) {
    f.block(m, u, u + 0.4, gh + 0.14, H - 0.5, 0, 0.07, trim)
    f.block(m, u - 0.04 < 0 ? 0 : u - 0.04, Math.min(w, u + 0.44), H - 0.72, H - 0.5, 0, 0.12, trim)
  }
  // Painted corner blocks when there are no pilasters.
  else if (s.rusticated) for (let v = gh + 0.2, k = 0; v < H - 0.7; v += 0.36, k++) { const q = k % 2 ? 0.34 : 0.5; f.block(m, 0, q, v, v + 0.32, 0, 0.03, trim); f.block(m, w - q, w, v, v + 0.32, 0, 0.03, trim) }
  if (s.balcony !== undefined && w > s.width * 0.8 && n > 1) balcony(f, out, (s.balcony + 0.02) * bw - 0.1, (s.balcony + 0.98) * bw + 0.1, gh + 0.72, trim)
  if (s.oriel !== undefined && w > s.width * 0.8) oriel(f, out, (s.oriel + 0.5) * bw, Math.min(bw * 0.92, 2.5), gh + 0.35, Math.min(H - 0.55, gh + 3.35), wall, trim, s.frame || [0.25, 0.18, 0.13], r)
  cornice(f, out, 0, w, H, trim, r() < 0.6)
  if (s.attic) crowning(s)(f, out, w, H, wall, trim)
  // Downpipe at one side.
  const u = r() < 0.5 ? 0.12 : w - 0.12
  out.get("metal").bar(f.p(u, 0.1, 0.12), f.p(u, H - 0.3, 0.12), 0.05, 0.05, 7, shade([0.45, 0.36, 0.3], 0.9))
}
// A front written down from a photograph: every opening has its own kind, place and width.
// gf: [kind, centre 0..1, width m, arch?]; G gate, g plain gate, D door, E arched door, S shop window, T shop down to the ground, A arched shop window, W window, a arched window.
const OPENINGS = {
  G: { v0: 0.02, v1: (gh) => Math.min(gh - 0.5, 3.35), arch: 0.55 }, g: { v0: 0.02, v1: (gh) => Math.min(gh - 0.7, 2.95), arch: 0 },
  D: { v0: 0.02, v1: (gh) => gh - 1.02, arch: 0 }, E: { v0: 0.02, v1: (gh) => gh - 0.92, arch: 0.8 }, T: { v0: 0.05, v1: (gh) => gh - 1.02, arch: 0 },
  S: { v0: 0.55, v1: (gh) => gh - 1.02, arch: 0 }, A: { v0: 0.5, v1: (gh) => gh - 0.92, arch: 0.7 }, W: { v0: 1.05, v1: () => 2.8, arch: 0 }, a: { v0: 1.05, v1: () => 2.85, arch: 0.8 },
}
// Splits a wall into cells, one per opening, meeting half way between neighbours.
function cells(list, w) {
  list.sort((a, b) => a.u0 - b.u0)
  for (let i = 1; i < list.length; i++) if (list[i].u0 < list[i - 1].u1 + 0.24) { const m = (list[i].u0 + list[i - 1].u1) / 2; list[i - 1].u1 = m - 0.12; list[i].u0 = m + 0.12 }
  return list.filter((o) => o.u1 - o.u0 > 0.3).map((o, i, l) => ({ o, a: i ? (l[i - 1].u1 + o.u0) / 2 : 0, b: i < l.length - 1 ? (o.u1 + l[i + 1].u0) / 2 : w }))
}
function relief(f, m, c, v, w, h, col) {
  f.block(m, c - w / 2, c + w / 2, v, v + h, 0, 0.035, col)
  f.block(m, c - w / 2 + 0.07, c + w / 2 - 0.07, v + 0.06, v + h - 0.06, 0.035, 0.036, shade(col, 0.82), false)
  const disc = (u, y, r, d) => f.prism(m, Array.from({ length: 10 }, (_, i) => [u + Math.cos(i * 0.6283) * r, y + Math.sin(i * 0.6283) * r]), 0.03, d, col)
  disc(c, v + h / 2, h * 0.3, 0.09); for (const k of [-1, 1]) { disc(c + k * w * 0.24, v + h * 0.5, h * 0.17, 0.075); disc(c + k * w * 0.37, v + h * 0.42, h * 0.12, 0.065) }
}
function measured(f, out, s, sign, H) {
  const { r, wall, trim, gh, uh, levels, ground } = s, m = out.get("plaster"), w = f.w, way = s.way, shops = s.shops.slice(), stone = shade(mix(wall, [0.6, 0.58, 0.55], 0.75), 1.3)
  let trading = shops.length ? trade(shops[0][1]) : 7
  const clear = (u0, u1) => ({ u0: Math.max(0.16, u0), u1: Math.min(w - 0.16, u1) })
  const low = s.gf.map(([kind, c, wide, arch]) => { const k = OPENINGS[kind]; return { ...clear(c * w - wide / 2, c * w + wide / 2), kind, v0: k.v0, v1: k.v1(gh), arch: arch ?? k.arch } }).filter((o) => !way || o.u1 < way.u0 - 0.2 || o.u0 > way.u1 + 0.2)
  if (way) low.push({ u0: way.u0, u1: way.u1, way })
  for (const { o, a, b } of cells(low, w)) {
    const c = (o.u0 + o.u1) / 2, wide = o.u1 - o.u0
    if (o.way) { archway(f, out, a, b, gh, way, ground, trim); continue }
    if (o.arch) o.arch = Math.min(o.arch, (1.7 * (o.v1 - o.v0)) / wide)
    const gate = o.kind === "G" || o.kind === "g", window = o.kind === "W" || o.kind === "a", top = pierced(f, m, a, b, 0, gh, o, gate ? 0.42 : window ? 0.2 : 0.28, ground)
    if (gate) { door(f, out, o, top, -0.4, s.wood, r); surround(f, m, o, top, trim, o.kind === "G" ? "key" : "none", false) }
    else if (window) { glazing(f, out, o, top, -0.18, s.frame, r); surround(f, m, o, top, trim, "none") }
    else {
      const slim = o.kind === "D" || o.kind === "E", shop = shops.length && wide > 1.25 ? shops.shift() : null, col = s.gfr || (s.frame[0] > 0.6 ? DARK : s.frame)
      if (shop) trading = trade(shop[1])
      glazing(f, out, o, top, -0.25, col, r, { shop: true, kind: trading, t: slim ? 0.11 : 0.08, parts: Math.max(1, Math.round(wide / 1.05)), cross: slim || o.kind === "T" ? 0.78 : 0 })
      if (o.v0 < 0.1) f.block(out.get("paint"), o.u0 + 0.1, o.u1 - 0.1, 0.02, slim ? 0.5 : 0.3, -0.25, -0.2, col)
      surround(f, m, o, top, trim, "none", o.v0 > 0.4)
      if (shop && sign) {
        const uv = sign(shop[0], shop[1]), W = Math.min(Math.max(1.7, wide * 1.04), 2.9, (b - a) * 0.96), h2 = W / 6, k = Math.min(Math.max(c, W / 2 + 0.1), w - W / 2 - 0.1)
        f.block(out.get("paint"), k - W / 2 - 0.04, k + W / 2 + 0.04, gh - 0.84, gh - 0.78 + h2, 0, 0.07, DARK)
        f.rect(out.get("sign"), k - W / 2, k + W / 2, gh - 0.81, gh - 0.81 + h2, 0.075, [1, 1, 1], uv)
      }
    }
    if (o.v0 > 0.4) f.block(out.get("stone"), a, b, 0, 0.45, 0, 0.05, stone, false)
    else { f.block(out.get("stone"), a, o.u0 - 0.13, 0, 0.45, 0, 0.05, stone, false); f.block(out.get("stone"), o.u1 + 0.13, b, 0, 0.45, 0, 0.05, stone, false) }
    if (s.rusticated) for (let v = 0.78; v < gh - 0.2; v += 0.42) for (const [p, q] of [[a, o.u0 - 0.16], [o.u1 + 0.16, b]]) if (q - p > 0.08) f.rect(m, p, q, v, v + 0.03, 0.004, shade(ground, 0.62))
  }
  for (let k = 1; k < levels; k++) {
    const v0 = gh + (k - 1) * uh, v1 = k === levels - 1 ? H : v0 + uh, tall = k === 1 ? s.ut || 1.95 : levels === 2 ? 1.9 : Math.min(s.ut || 1.6, 1.6)
    const row = ((k > 1 && s.up2) || s.up).map((q) => { const [c, wide] = Array.isArray(q) ? q : [q, s.uw || Math.min(1.12, (w / s.up.length) * 0.5)]; return { ...clear(c * w - wide / 2, c * w + wide / 2), v0: v0 + 0.85, v1: v0 + 0.85 + Math.min(tall, v1 - v0 - 1.3), arch: k === 1 ? s.arch1 ?? 0 : 0 } })
    for (const { o, a, b } of cells(row, w)) {
      const c = (o.u0 + o.u1) / 2, wide = o.u1 - o.u0, top = pierced(f, m, a, b, v0, v1, o, 0.2, wall)
      glazing(f, out, o, top, -0.17, s.frame, r, { parts: Math.max(2, Math.round(wide / 0.72)) })
      surround(f, m, o, top, trim, k === 1 ? s.ped : s.top)
      if (s.pan && k === 1 && v1 - o.v1 > 1.05) relief(f, m, c, o.v1 + (s.ped === "none" || s.ped === "key" ? 0.24 : 0.42), wide + 0.2, 0.36, trim)
      if (s.garden) flowers(f, out, o.u0 - 0.1, o.u1 + 0.1, o.v0, 0.02, [0.82, 0.2, 0.42], r)
      if (s.jul) { const iron = out.get("metal"); f.block(iron, o.u0 - 0.06, o.u1 + 0.06, o.v0 + 0.7, o.v0 + 0.74, 0.13, 0.17, DARK); f.block(iron, o.u0 - 0.06, o.u1 + 0.06, o.v0 + 0.1, o.v0 + 0.13, 0.13, 0.17, DARK); for (let u = o.u0 - 0.04; u < o.u1 + 0.05; u += 0.11) f.block(iron, u, u + 0.016, o.v0 + 0.1, o.v0 + 0.7, 0.14, 0.156, DARK, false) }
      if (s.rustu) for (let v = v0 + 0.55; v < v1 - 0.6; v += 0.4) for (const [p, q] of [[a, o.u0 - 0.28], [o.u1 + 0.28, b]]) if (q - p > 0.08) f.rect(m, p, q, v, v + 0.028, 0.004, shade(wall, 0.66))
    }
  }
  if (levels < 2 && H > gh) f.rect(m, 0, w, gh, H, 0, wall) // a house of one storey: the strip up to the eaves
  f.block(m, 0, w, gh - 0.1, gh + 0.04, 0, 0.1, trim)
  f.block(m, 0, w, gh + 0.04, gh + 0.14, 0, 0.16, trim)
  if (s.band && levels > 2) f.block(m, 0, w, gh + uh - 0.02, gh + uh + 0.12, 0, 0.09, trim)
  for (const p of s.pls || []) {
    const u = Math.min(w - 0.44, Math.max(0.02, p * w - 0.2))
    f.block(m, u, u + 0.4, gh + 0.14, H - 0.5, 0, 0.07, trim); f.block(m, u - 0.02, u + 0.42, gh + 0.14, gh + 0.42, 0.07, 0.11, trim)
    f.block(m, Math.max(0, u - 0.05), Math.min(w, u + 0.45), H - 0.78, H - 0.5, 0, 0.13, trim); f.block(m, u + 0.09, u + 0.31, gh + 0.7, H - 1, 0.07, 0.072, shade(trim, 0.9), false)
  }
  if (s.quo) for (let v = gh + 0.2, k = 0; v < H - 0.7; v += 0.36, k++) { const q = k % 2 ? 0.34 : 0.5; f.block(m, 0, q, v, v + 0.32, 0, 0.03, trim); f.block(m, w - q, w, v, v + 0.32, 0, 0.03, trim) }
  if (s.niche) {
    const c = s.niche * w, v = gh + 0.85, n = outline(c - 0.3, c + 0.3, v + 1.9, 1), p = f.p(c, 0, 0.12), dark = shade(wall, 0.62), bronze = [0.34, 0.25, 0.2]
    f.fan(m, [[c - 0.3, v + 0.25], [c + 0.3, v + 0.25], ...n.slice().reverse()], 0.012, dark)
    m.lathe(p[0], v - 0.05, p[2], [[0, 0], [0.09, 0.05], [0.12, 0.16], [0.24, 0.3], [0.26, 0.36], [0, 0.37]], 12, trim)
    m.lathe(p[0], v + 0.32, p[2], [[0.17, 0], [0.19, 0.1], [0.15, 0.45], [0.13, 0.62], [0.17, 0.8], [0.18, 0.95], [0.07, 1.06], [0.055, 1.1], [0.09, 1.16], [0.095, 1.24], [0.06, 1.33], [0, 1.35]], 12, bronze)
  }
  for (const p of s.coat || []) {
    const c = p * w, v = gh + 1.75
    f.prism(m, [[-0.3, 0.5], [-0.36, 0.2], [-0.28, -0.25], [0, -0.55], [0.28, -0.25], [0.36, 0.2], [0.3, 0.5]].map(([x, y]) => [c + x, v + y]), 0, 0.07, trim)
    f.prism(m, Array.from({ length: 12 }, (_, i) => [c + Math.cos(i * 0.5236) * 0.19, v + Math.sin(i * 0.5236) * 0.27]), 0.07, 0.12, shade(trim, 0.92))
    for (const [x, y, q] of [[0, 0.62, 0.15], [-0.4, 0.42, 0.1], [0.4, 0.42, 0.1], [-0.42, -0.15, 0.09], [0.42, -0.15, 0.09], [0, -0.68, 0.1]]) f.prism(m, Array.from({ length: 8 }, (_, i) => [c + x + Math.cos(i * 0.785) * q, v + y + Math.sin(i * 0.785) * q]), 0, 0.09, trim)
  }
  if (s.balc) balcony(f, out, s.balc[1] * w, s.balc[2] * w, gh + (s.balc[0] - 1) * uh + 0.72, trim)
  if (s.own) OWN[s.own](f, out, s)
  if (s.ori) oriel(f, out, s.ori * w, Math.min(w * 0.32, 2.3), gh + 0.35, Math.min(H - 0.55, gh + 3.35), wall, trim, s.frame, r)
  cornice(f, out, 0, w, H, trim, true)
  if (s.attic) crowning(s)(f, out, w, H, wall, trim)
  const u = r() < 0.5 ? 0.09 : w - 0.09
  out.get("metal").bar(f.p(u, 0.1, 0.12), f.p(u, H - 0.3, 0.12), 0.05, 0.05, 7, shade([0.45, 0.36, 0.3], 0.9))
}
// Bay window on a tapering base, three glazed sides and a small sheet roof.
function oriel(f, out, c, w, v0, v1, wall, trim, frame, r) {
  const m = out.get("plaster"), d = 0.85, q = w * 0.27, plan = [[c - w / 2, 0], [c - w / 2 + q, d], [c + w / 2 - q, d], [c + w / 2, 0]]
  for (let i = 0; i < 3; i++) {
    const [a, b] = [plan[i], plan[i + 1]], A = f.p(a[0], 0, a[1]), B = f.p(b[0], 0, b[1]), g = new Frame([A[0], A[2]], [B[0], B[2]]), o = { u0: 0.14, u1: g.w - 0.14, v0: v0 + 0.95, v1: v1 - 0.5, arch: 0 }
    glazing(g, out, o, pierced(g, m, 0, g.w, v0, v1, o, 0.12, trim), -0.1, frame, r)
    g.block(m, 0.1, g.w - 0.1, v0 + 0.2, v0 + 0.8, 0, 0.05, wall)
    for (const [y0, y1, e] of [[v0 - 0.05, v0 + 0.1, 0.1], [v0 + 0.85, v0 + 0.95, 0.09], [v1 - 0.15, v1, 0.16]]) g.block(m, -0.04, g.w + 0.04, y0, y1, 0, e, trim)
    for (let k = 0; k < 5; k++) {
      const s = (t, p) => { const z = Math.sqrt(1 - t * t); return f.p(c + (p[0] - c) * (0.35 + 0.65 * z), v0 - t * 0.95, p[1] * z) }, t0 = k / 5, t1 = (k + 1) / 5
      m.quad(s(t1, a), s(t1, b), s(t0, b), s(t0, a), wall)
    }
    out.get("sheet").tri(f.p(a[0], v1, a[1] + (a[1] ? 0.12 : 0)), f.p(b[0], v1, b[1] + (b[1] ? 0.12 : 0)), f.p(c, v1 + 0.6, 0), [f.n[0] * 0.5, 0.86, f.n[1] * 0.5], [[0, 0], [1, 0], [0.5, 1]], [0.24, 0.2, 0.18])
  }
}
export function cornice(f, out, u0, u1, H, trim, dentils) {
  const m = out.get("plaster")
  f.block(m, u0, u1, H - 0.5, H - 0.4, 0, 0.07, trim)
  f.block(m, u0, u1, H - 0.24, H - 0.12, 0, 0.24, trim)
  f.block(m, u0, u1, H - 0.12, H, 0, 0.38, trim)
  if (dentils) for (let u = u0 + 0.12; u < u1 - 0.14; u += 0.27) f.block(m, u, u + 0.13, H - 0.37, H - 0.24, 0, 0.17, trim)
}
// Curved baroque gable in front of the roof.
function attic(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), c = w / 2, shape = []
  const curve = [[1, 0], [1, 0.9], [0.84, 1.0], [0.7, 1.15], [0.56, 1.7], [0.5, 2.3], [0.34, 2.45], [0.24, 2.95], [0.12, 3.2], [0, 3.28]]
  for (const [x, y] of curve) shape.push([c + x * w * 0.5, H + y])
  for (const [x, y] of curve.slice(0, -1).reverse()) shape.push([c - x * w * 0.5, H + y])
  const n = [f.n[0], 0, f.n[1]], half = shape.length / 2
  for (let i = 0; i < Math.floor(half); i++) {
    const a = shape[i], b = shape[i + 1], a2 = shape[shape.length - 1 - i], b2 = shape[shape.length - 2 - i]
    m.quad(f.p(...a2, 0.02), f.p(...a, 0.02), f.p(...b, 0.02), f.p(...b2, 0.02), wall, null, n)
    m.quad(f.p(...a, -0.4), f.p(...a2, -0.4), f.p(...b2, -0.4), f.p(...b, -0.4), wall)
  }
  for (let i = 0; i < shape.length - 1; i++) {
    const a = shape[i], b = shape[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l * 0.12, ny = -(b[0] - a[0]) / l * 0.12
    const a1 = [a[0] + nx, a[1] + ny], b1 = [b[0] + nx, b[1] + ny]
    m.quad(f.p(...a, 0.14), f.p(...a1, 0.14), f.p(...b1, 0.14), f.p(...b, 0.14), trim)
    m.quad(f.p(...a1, 0.14), f.p(...a1, -0.45), f.p(...b1, -0.45), f.p(...b1, 0.14), trim)
    m.quad(f.p(...a, 0), f.p(...a, 0.14), f.p(...b, 0.14), f.p(...b, 0), trim)
  }
  for (const u of [0.25, w - 0.25, c]) {
    const y = u === c ? H + 3.35 : H + 0.95, p = f.p(u, 0, -0.18)
    m.lathe(p[0], y, p[2], [[0.12, 0], [0.08, 0.12], [0.2, 0.32], [0.16, 0.5], [0.05, 0.6], [0.07, 0.72], [0, 0.82]], 10, trim)
  }
  f.prism(m, outline(c - 0.55, c + 0.55, H + 2.1, 1).reverse().concat([[c - 0.55, H + 0.9], [c + 0.55, H + 0.9]]), 0.02, 0.06, trim)
}
// Renaissance parapet: blind arcade under a row of swallowtail merlons, typical of eastern Slovakia.
function crown(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), h = 2.0, n = Math.max(3, Math.round(w / 1.15)), q = w / n
  f.rect(m, 0, w, H, H + h, 0.05, wall)
  f.block(m, 0, w, H + h, H + h + 0.16, -0.45, 0.2, trim)
  m.quad(f.p(w, H, -0.45), f.p(0, H, -0.45), f.p(0, H + h, -0.45), f.p(w, H + h, -0.45), wall)
  for (const u of [0, w]) m.quad(f.p(u, H, u ? 0.05 : -0.45), f.p(u, H, u ? -0.45 : 0.05), f.p(u, H + h, u ? -0.45 : 0.05), f.p(u, H + h, u ? 0.05 : -0.45), wall)
  f.block(m, 0, w, H + 0.02, H + 0.14, 0.05, 0.16, trim)
  for (let i = 0; i < n; i++) {
    const a = i * q, c = a + q / 2, arch = outline(a + 0.12, a + q - 0.12, H + h - 0.18, 1)
    f.block(m, a - 0.07 < 0 ? 0 : a - 0.07, a + 0.07, H + 0.14, H + h, 0.05, 0.13, trim)
    f.fan(m, [[a + 0.12, H + 0.3], [a + q - 0.12, H + 0.3], ...arch.slice().reverse()], 0.056, shade(wall, 0.72))
    for (let k = 0; k < arch.length - 1; k++) { const [p, r] = [arch[k], arch[k + 1]]; m.quad(f.p(p[0], p[1] - 0.02, 0.11), f.p(r[0], r[1] - 0.02, 0.11), f.p(r[0], r[1] + 0.08, 0.11), f.p(p[0], p[1] + 0.08, 0.11), trim) }
    const y = H + h + 0.16, s = q * 0.3
    f.prism(m, [[c - s, y], [c + s, y], [c + s * 0.55, y + 0.3], [c + s * 0.95, y + 0.62], [c + s * 0.55, y + 0.95], [c, y + 0.68], [c - s * 0.55, y + 0.95], [c - s * 0.95, y + 0.62], [c - s * 0.55, y + 0.3]], -0.3, 0.02, trim)
  }
}
// Broad curved pediment across the whole front.
function broad(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), base = 0.7, a = 0.12 * w, arc = outline(a, w - a, H + base + w * 0.2, 0.5)
  f.rect(m, 0, w, H, H + base, 0.03, wall)
  f.block(m, 0, w, H + base, H + base + 0.14, -0.3, 0.18, trim)
  f.fan(m, [[a, H + base], [w - a, H + base], ...arc.slice().reverse()], 0.03, wall)
  f.fan(m, [[a + 0.5, H + base + 0.3], [w - a - 0.5, H + base + 0.3], ...arc.slice(1, -1).reverse().map(([u, v]) => [u, v - 0.35])], 0.05, shade(trim, 0.95))
  for (let i = 0; i < arc.length - 1; i++) {
    const [p, q] = [arc[i], arc[i + 1]]
    m.quad(f.p(p[0], p[1] - 0.16, 0.2), f.p(q[0], q[1] - 0.16, 0.2), f.p(q[0], q[1], 0.2), f.p(p[0], p[1], 0.2), trim)
    m.quad(f.p(...p, 0.2), f.p(...q, 0.2), f.p(...q, -0.35), f.p(...p, -0.35), trim)
    m.quad(f.p(q[0], H, -0.35), f.p(p[0], H, -0.35), f.p(...p, -0.35), f.p(...q, -0.35), wall)
  }
  for (const u of [0.35, w - 0.35]) { const p = f.p(u, 0, -0.1); m.lathe(p[0], H + base + 0.14, p[2], [[0.2, 0], [0.12, 0.14], [0.26, 0.4], [0.2, 0.6], [0.06, 0.74], [0.09, 0.86], [0, 0.98]], 10, trim) }
}
// Swept gable: scrolls at both ends, low triangle in the middle.
function wave(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), shape = [[0, 2.3], [0.05, 2.15], [0.12, 1.55], [0.2, 1.1], [0.3, 0.95], [0.5, 1.7], [0.7, 0.95], [0.8, 1.1], [0.88, 1.55], [0.95, 2.15], [1, 2.3]].map(([u, v]) => [u * w, H + v])
  for (let i = 0; i < shape.length - 1; i++) {
    const [p, q] = [shape[i], shape[i + 1]]
    m.quad(f.p(p[0], H, 0.03), f.p(q[0], H, 0.03), f.p(...q, 0.03), f.p(...p, 0.03), wall)
    m.quad(f.p(q[0], H, -0.35), f.p(p[0], H, -0.35), f.p(...p, -0.35), f.p(...q, -0.35), wall)
    m.quad(f.p(p[0], p[1] - 0.14, 0.16), f.p(q[0], q[1] - 0.14, 0.16), f.p(...q, 0.16), f.p(...p, 0.16), trim)
    m.quad(f.p(...p, 0.16), f.p(...q, 0.16), f.p(...q, -0.38), f.p(...p, -0.38), trim)
    m.quad(f.p(p[0], p[1] - 0.14, 0.03), f.p(q[0], q[1] - 0.14, 0.03), f.p(q[0], q[1] - 0.14, 0.16), f.p(p[0], p[1] - 0.14, 0.16), trim)
  }
  f.block(m, 0.3 * w, 0.7 * w, H + 0.62, H + 0.76, 0.03, 0.14, trim)
  for (const u of [0.1, 0.9]) { const c = [], n = 14; for (let i = 0; i < n; i++) c.push([u * w + Math.cos((i / n) * 6.283) * 0.34, H + 0.75 + Math.sin((i / n) * 6.283) * 0.24]); f.prism(m, c, 0.03, 0.09, trim); f.fan(out.get("glass"), c.map(([a, b]) => [u * w + (a - u * w) * 0.7, H + 0.75 + (b - H - 0.75) * 0.7]), 0.1, [0.1, 0.1, 0.1]) }
}
// The parapet of Hlavná 46: a jutting ledge on brackets, paired columns, two shells, a small gable between raised ends.
function volute(f, out, w, H, wall, trim) {
  const m = out.get("plaster"), n = Math.max(5, Math.round(w / 1.2)), q = w / n, D = 0.62, y = H + 0.75, pink = shade(trim, 0.97)
  for (let i = 0; i <= n; i++) { const c = Math.min(w - 0.12, Math.max(0.12, i * q)); f.prism(m, [[c - 0.11, H - 0.55], [c + 0.11, H - 0.55], [c + 0.11, H + 0.1], [c - 0.11, H + 0.1]], 0, 0.3, pink); f.block(m, c - 0.11, c + 0.11, H - 0.2, H + 0.1, 0.3, 0.52, pink) }
  for (let i = 0; i < n; i++) {
    const top = outline(i * q + 0.11, (i + 1) * q - 0.11, H + 0.42, 0.9)
    f.rect(m, i * q, i * q + 0.11, H + 0.1, y, D, wall); f.rect(m, (i + 1) * q - 0.11, (i + 1) * q, H + 0.1, y, D, wall)
    for (let k = 0; k < top.length - 1; k++) { const [a, b] = [top[k], top[k + 1]]; m.quad(f.p(a[0], a[1], D), f.p(b[0], b[1], D), f.p(b[0], y, D), f.p(a[0], y, D), wall); m.quad(f.p(a[0], a[1], 0), f.p(b[0], b[1], 0), f.p(b[0], b[1], D), f.p(a[0], a[1], D), shade(wall, 0.8)) }
  }
  f.block(m, 0, w, y, y + 0.14, -0.3, D + 0.12, trim)
  const Y = y + 0.14, e = [[0, 2.35], [0.05, 2.3], [0.17, 1.75], [0.24, 1.6], [0.3, 1.36], [0.36, 1.6], [0.4, 1.8], [0.5, 2.4]], line = [...e, ...e.slice(0, -1).reverse().map(([u, v]) => [1 - u, v])].map(([u, v]) => [u * w, Y + v])
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]], z = D - 0.1
    m.quad(f.p(a[0], Y, z), f.p(b[0], Y, z), f.p(...b, z), f.p(...a, z), wall); m.quad(f.p(b[0], Y, -0.1), f.p(a[0], Y, -0.1), f.p(...a, -0.1), f.p(...b, -0.1), wall)
    m.quad(f.p(a[0], a[1] - 0.14, z + 0.12), f.p(b[0], b[1] - 0.14, z + 0.12), f.p(...b, z + 0.12), f.p(...a, z + 0.12), pink); m.quad(f.p(...a, z + 0.12), f.p(...b, z + 0.12), f.p(...b, -0.1), f.p(...a, -0.1), pink)
  }
  for (const [u, h] of [[0.05, 1.95], [0.17, 1.4], [0.4, 1.4], [0.6, 1.4], [0.83, 1.4], [0.95, 1.95]]) { const p = f.p(u * w, 0, D); m.lathe(p[0], Y, p[2], [[0.17, 0], [0.17, 0.12], [0.12, 0.17], [0.125, 0.5], [0.105, h - 0.2], [0.17, h - 0.1], [0.17, h], [0, h]], 12, pink) }
  for (const u of [0.285, 0.715]) for (let k = 0; k < 7; k++) { const a = 0.35 + k * 0.407, c = u * w, v = Y + 0.6; f.prism(m, [[c, v - 0.03], [c + Math.cos(a - 0.17) * 0.42, v + Math.sin(a - 0.17) * 0.42], [c + Math.cos(a + 0.17) * 0.42, v + Math.sin(a + 0.17) * 0.42]], D - 0.1, D - 0.02 + (k % 2) * 0.03, pink) }
  f.block(m, 0.46 * w, 0.54 * w, Y + 0.2, Y + 1.3, D - 0.1, D - 0.02, pink)
}
const ATTICS = { volute, crown, arc: broad, wave, baroque: attic }, crowning = (s) => ATTICS[s.attic] || PARAPETS[s.attic] || attic
// Side and rear walls: flush windows, no mouldings.
export function plainWall(f, out, s, H, windows = true) {
  const m = out.get("plaster"), col = mix(s.wall, [0.7, 0.67, 0.6], 0.35)
  const way = s.way; if (way) { archway(f, out, 0, f.w, Math.min(H, s.gh), way, col, s.trim); f.rect(m, 0, f.w, Math.min(H, s.gh), H + 0.04, 0, col) } else f.rect(m, 0, f.w, 0, H + 0.04, 0, col)
  if (!windows || f.w < 3.4 || s.blind) return
  const n = Math.floor(f.w / 3.1), bw = f.w / n
  for (let k = 0; k < s.levels; k++) for (let i = 0; i < n; i++) {
    if (s.r() < 0.18) continue
    const c = (i + 0.5) * bw, v = k === 0 ? 1.1 : s.gh + (k - 1) * s.uh + 0.9, q = 0.5
    if (way && k === 0 && c + q > way.u0 - 0.4 && c - q < way.u1 + 0.4) continue
    f.rect(out.get("window"), c - q, c + q, v, v + 1.5, 0.015, [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]])
  }
}
