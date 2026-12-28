// The way from the main street to Saint Florian's gate: through the town hall, across its yard and Jarková, down Floriánova.
// Houses, colours, storeys and furnishings follow photographs of the street, positions the survey and the aerial photograph.
import { Frame, shade, mix, pierced, glazing, door, surround, flowers, balcony, outline, plainWall } from "./facade.js"
import { triangulate, random, raise, normalOf } from "./geometry.js"
import { archway, opening, inside as interior, lantern } from "./passages.js"

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) // own copy: used while the modules still load each other
const { hypot, PI, cos, sin, min, max } = Math
export const LINE = [[-11.2, 115.3], [-36.7, 128.1], [-67.7, 143.6], [-118, 169.5], [-158.6, 190.5]], CROSS = [[-88, 104], [-67.7, 143.6], [-48, 178]]
const IRON = [0.05, 0.05, 0.05], OCHRE = rgb("#efbc68"), CREAM = rgb("#ecd9a4")
// id: storeys, colours and habits of each house.
const HOUSES = {
  82411460: { levels: 2, c: "#b3bdc9", t: "#c9d3de", fr: "#2f2a2a", ped: "none", gh: 4.7, uh: 4.3, band: 1, pil: 0, rust: 0, arch: 0, rise: 3.4, roof: "slate", rc: "#5b5f66", awn: "#a02a2c" },
  82411675: { levels: 2, c: "#edd6a2", t: "#f4ead2", fr: "#6b4a34", ped: "tri", pil: 1, gh: 3.9, uh: 3.6, arch: 0, bays: 3, roof: "tiles" },
  82412381: { levels: 1, c: "#ece6c8", t: "#f3efe0", fr: "#2f4a3a", gh: 3.3, rise: 3, roof: "tiles", pil: 0, awn: "#e9e2d6", shops: [["Zmrzlina Croatia", "ice_cream"]] },
  82411926: { levels: 1, c: "#efdfae", t: "#e3bf6c", fr: "#4a3526", gh: 3.5, rise: 4.8, roof: "tiles", pil: 1, dormers: 3, shops: [["The MatCha Prešov", "cafe"], ["Oblečko", "clothes"]] },
  82412634: { levels: 2, c: "#a9cbb6", t: "#e4f0e8", fr: "#24453a", gh: 3.3, uh: 3.1, pil: 0, ped: "none", shops: [["TAIMAR Tailors", "clothes"]], roof: "tiles" },
  82410789: { levels: 2, c: "#efe3b0", t: "#f6f0dc", fr: "#e9e5da", gh: 3.3, uh: 3, ped: "none", pil: 0, shops: [["Fotoprint", "copyshop"]], roof: "tiles" },
  82410848: { levels: 2, c: "#f2dc92", t: "#f2f4f0", fr: "#4a3526", gh: 3.4, uh: 3.1, ped: "flat", pil: 0, shops: [["OM Turkish Kebab", "fast_food"], ["Milk-Agro", "convenience"]], roof: "tiles" },
  82410740: { levels: 2, c: "#9cc3ab", t: "#dcf0ec", fr: "#f0ede4", gh: 3.5, uh: 3.2, roof: "tiles", ped: "flat", balcony: 1, bays: 4, flowers: 1, pil: 0, shops: [["The Punjab Indian Restaurant", "restaurant"]] },
  82412112: { levels: 2, c: "#ead7a0", t: "#f4ecd0", fr: "#5a3a26", gh: 3.9, uh: 3.6, roof: "tiles", ground: "windows", ped: "flat", pil: 1 },
  82412416: { levels: 3, c: "#bcc1c2", t: "#d6d9d8", fr: "#2d2a29", gh: 4.5, uh: 3.8, arch: 0.8, ped: "arc", ped2: "key", rust: 1, band: 1, pil: 0, gc: "#b3926a", awn: "#b0282a" },
  82411649: { levels: 2, c: "#f0dfac", t: "#e4ad58", fr: "#4a2f20", gh: 3.7, uh: 3.3, ped: "flat", pil: 0, rust: 0, bays: 6, awn: "#ece2c8", shops: [["Piváreň u Floriána", "pub"], ["Kaviareň & cukráreň Átrium", "cafe"]], roof: "tiles" },
  82412044: { levels: 2, c: "#d8ccd6", t: "#e8e2e6", fr: "#efece6", gh: 3.4, uh: 3.1, ped: "none", balcony: 0, bays: 3, pil: 0, shops: [["Black Moon Coffee", "cafe"]], roof: "tiles" },
  82410677: { levels: 2, c: "#e8a596", t: "#ead6d0", fr: "#4a3526", gh: 3.4, uh: 3.2, ped: "key", pil: 0, shops: [["Papiernictvo", "stationery"]], roof: "tiles" },
  82412435: { levels: 2, c: "#f0be42", t: "#f3e2bc", fr: "#4a3526", gh: 3.4, uh: 3.1, ped: "none", pil: 0, shops: [["Pizzeria & Kaviareň", "restaurant"]], roof: "tiles" },
  82410902: { levels: 2, c: "#ecc04a", t: "#f5edd4", fr: "#4a3526", gh: 3.4, uh: 3.1, roof: "tiles", ped: "flat", pil: 0, shops: [["Zlatníctvo OPASAN", "jewelry"]] },
  82411093: { levels: 2, c: "#b9b09c", t: "#ddd8cc", fr: "#4a3a30", gh: 3.6, uh: 3.1, roof: "tiles", ped: "none", pil: 0, bays: 7, shops: [["Kaviareň", "cafe"], ["La Cucaracha", "restaurant"]] },
  82412581: { levels: 3, c: "#efcd76", t: "#f3e6c4", fr: "#5a3a26", gh: 3.6, uh: 3.3, ped: "none", pil: 0, ground: "windows" },
  82410748: { levels: 2, c: "#efe4c4", t: "#f6f1e2", fr: "#4a3a30", gh: 3.6, uh: 3.2, ped: "none", pil: 0, roof: "tiles" },
  82410773: { levels: 2, c: "#d8c08c", t: "#d8c08c", gh: 3, uh: 2.7, rise: 4.4, roof: "tiles" },
  82410084: { levels: 4, arch: 0.8, arch1: 0, gc: "#d8cfba", c: "#8b8375", t: "#d8dbdc", fr: "#3a3d40", gh: 3.9, uh: 3.3, ped: "none", ped2: "none", pil: 0, rust: 0 },
  82412013: { levels: 2, c: "#e6d3a0", t: "#f0e6c6", fr: "#5a3a26", gh: 3.6, uh: 3.2, roof: "tiles", ped: "none", ground: "windows" },
  82412153: { levels: 2, c: "#e8d6a6", t: "#f0e6c6", fr: "#5a3a26", gh: 3.6, uh: 3.2, roof: "tiles", ped: "none", ground: "windows" },
  82410117: { levels: 2, c: "#e8ca80", t: "#f3ecd4", gh: 4.7, uh: 2.3, roof: "tiles", rise: 2.3, blind: 1 },
}
const away = (p, line) => { let b = 1e9; for (let i = 0; i < line.length - 1; i++) { const [a, c] = [line[i], line[i + 1]], dx = c[0] - a[0], dz = c[1] - a[1], t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); b = min(b, hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)) } return b }
const WALLS = new Set([82410773, 82410117])

// Corrects the survey where the photographs show more: the arch belongs to the town hall, the houses have street fronts here.
export function prepare(city) {
  const list = city.buildings || [], hall = list.find((b) => b.nr === "73"), next = list.find((b) => b.nr === "75" && b.r.some((p) => p[0] === -9.74 || Math.abs(p[0] + 9.74) < 0.1)); if (city.florian || !hall || !next) return
  city.florian = true
  hall.r = [[-8.4, 120.1], ...hall.r.filter((p) => hypot(p[0] + 2.7, p[1] - 130) < 0.3 || hypot(p[0] - 7, p[1] - 123.8) < 0.3 || hypot(p[0] - 10.6, p[1] - 130.1) < 0.3), [27.9, 119.5], [17.3, 102.9], [-12.1, 113.8]]; hall.f = [0, 1, 1, 0, 2, 0, 1]
  const i = next.r.findIndex((p) => Math.abs(p[0] + 9.74) < 0.1); next.r[i] = [-12.1, 113.8]
  // The blue corner house is cut off wider than surveyed.
  for (const b of list) if (b.id === 82411460) for (const p of b.r) { if (hypot(p[0] + 71.84, p[1] - 153.26) < 0.1) [p[0], p[1]] = CUT[0]; else if (hypot(p[0] + 73.82, p[1] - 152.93) < 0.1) [p[0], p[1]] = CUT[1] }
  for (const b of list) {
    const h = HOUSES[b.id]; if (!h) continue
    Object.assign(b, h, { street: 1 }); if (h.shops && !h.shops.length) b.shops = []
    if (!WALLS.has(b.id)) b.f = b.f.map((k, j) => { const p = b.r[j], q = b.r[(j + 1) % b.r.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return hypot(q[0] - p[0], q[1] - p[1]) > 1.9 && (away(m, LINE) < 8.6 || (k === 1 && away(m, CROSS) < 13)) ? 2 : k })
  }
  city.bounds?.push({ r: [[-60, 112], [-52, 168], [-136, 214], [-172, 240], [-198, 222], [-216, 186], [-190, 168], [-150, 164], [-100, 140], [-86, 108]], h: [] })
}

const scroll = (f, m, c, v, r, k, col, turn = 1.4) => { let p = null; for (let i = 0; i <= 13; i++) { const t = i / 13, a = k * (t * turn * 2 * PI) + (k > 0 ? 0 : PI), q = r * (1 - t * 0.82), w = 0.05 * (1.2 - t * 0.6), o = [c + cos(a) * q, v + sin(a) * q], e = [c + cos(a) * max(0, q - w), v + sin(a) * max(0, q - w)]; if (p) m.quad(...(k > 0 ? [f.p(...p[1], 0.05), f.p(...p[0], 0.05), f.p(...o, 0.05), f.p(...e, 0.05)] : [f.p(...p[0], 0.05), f.p(...p[1], 0.05), f.p(...e, 0.05), f.p(...o, 0.05)]), col, null, [f.n[0], 0, f.n[1]]); p = [o, e] } }
const disc = (f, m, c, v, r, d, col, n = 20, e = 1) => f.fan(m, Array.from({ length: n }, (_, i) => [c + cos((i / n) * 2 * PI) * r, v + sin((i / n) * 2 * PI) * r * e]), d, col)
const hoop = (f, m, c, v, r, w, d, col, e = 1, n = 24) => { for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, b = ((i + 1) / n) * 2 * PI, P = (t, q, z) => f.p(c + cos(t) * q, v + sin(t) * q * e, z); m.quad(P(a, r, d), P(a, r + w, d), P(b, r + w, d), P(b, r, d), col, null, [f.n[0], 0, f.n[1]]); m.quad(P(a, r + w, d), P(a, r + w, 0), P(b, r + w, 0), P(b, r + w, d), col) } }

// ---- Town hall: seven axes, flower boxes, gate over the round steps, the great arch at the right end.
const COURT = [[9, 16.8], [18.2, 25.4]]
export function townHall(b, ring, faces, out) {
  const r = random(73), m = out.get("plaster"), st = out.get("stone"), white = rgb("#efede5"), trim = rgb("#f8f6ef"), panel = rgb("#cfc6aa"), brown = rgb("#43291f"), q = b.ways[0], up = raise.y, H = 11.9
  b.top = H + up; const list = ring.map((a, i) => [new Frame(a, ring[(i + 1) % ring.length]), faces[i]])
  for (const [f, kind] of list) {
    if (kind === 2) continue
    const s = { r, wall: OCHRE, trim: CREAM, levels: 3, gh: 3.7, uh: 3.8, way: opening(b, f) }; plainWall(f, out, s, H, kind === 1); f.rect(m, 0, f.w, -up, 0, 0, OCHRE.map((v) => v * 0.9))
    if (s.way) f.rect(m, 0, f.w, H, H + 0.3, 0, CREAM)
  }
  const f = list.find((l) => l[1] === 2)[0], w = f.w, o = opening(b, f), mids = [1.05, 3.45, 7, 10.15, 13.2, 16.15, 18.6], cut = [0, 2.25, 5.2, 8.6, 11.7, 14.75, 17.4, w]
  // Ground floor.
  const g = 3.6, low = [[0, 2.25, 1.05], [2.25, 4.9, 3.45], [4.9, 8.35, 6.6, 1], [8.35, 10.1, 9.2], [10.1, 12.05, 11], [12.05, 14.5, 13.1]]
  for (const [a, e, c, gate] of low) {
    const p = gate ? { u0: c - 1.25, u1: c + 1.25, v0: 0.02, v1: 3.05, arch: 0.92 } : { u0: c - 0.55, u1: c + 0.55, v0: 0.95, v1: 2.75 }, top = pierced(f, m, a, e, 0, g, p, gate ? 0.5 : 0.24, white)
    if (gate) { door(f, out, p, top, -0.46, rgb("#5a3524"), r); surround(f, m, p, top, trim, "key", false) } else { glazing(f, out, p, top, -0.2, brown, r); surround(f, m, p, top, trim, "none") }
    f.block(st, a, gate ? c - 1.5 : e, 0, 0.38, 0, 0.06, [0.62, 0.6, 0.56], false); if (gate) f.block(st, c + 1.5, e, 0, 0.38, 0, 0.06, [0.62, 0.6, 0.56], false)
  }
  f.rect(m, 0, 14.5, -up, 0, 0, white); archway(f, out, 14.5, w, g, o, white, trim); disc(f, m, (o.u0 + o.u1) / 2, 3.05, 0.24, 0.12, trim, 12)
  for (let v = 0.95; v < g - 0.3; v += 0.44) for (const [a, e] of [[0.05, 0.4], [1.7, 2.8], [4.1, 5.2], [8, 8.55], [9.85, 10.35], [11.65, 12.45], [13.75, 14.4]]) f.rect(m, a, e, v, v + 0.03, 0.004, shade(white, 0.7))
  f.block(m, 0, w, g - 0.14, g + 0.06, 0, 0.14, trim); f.block(m, 0, w, g + 0.06, g + 0.2, 0, 0.22, trim)
  // First floor: three arched windows in the middle; second floor: painted panels between the windows.
  const y1 = 8, purple = [0.86, 0.3, 0.68]
  mids.forEach((c, i) => {
    const mid = i > 1 && i < 5, a = cut[i], e = cut[i + 1], p = { u0: c - (mid ? 0.66 : 0.56), u1: c + (mid ? 0.66 : 0.56), v0: 4.6, v1: mid ? 7.05 : 6.6, arch: mid ? 0.95 : 0 }, top = pierced(f, m, a, e, g, y1, p, 0.24, white)
    glazing(f, out, p, top, -0.2, brown, r); surround(f, m, p, top, trim, mid ? "key" : "flat"); if (i !== 3) flowers(f, out, p.u0 - 0.15, p.u1 + 0.15, p.v0 - 0.02, 0.04, purple, r)
    if (!mid) { f.block(m, c - 0.7, c + 0.7, 7, 7.45, 0, 0.04, panel); for (const k of [-1, 1]) scroll(f, m, c + k * 0.36, 7.22, 0.2, k, trim) }
    f.block(m, c - 0.6, c + 0.6, 3.95, 4.3, 0, 0.05, shade(trim, 0.94))
    const q2 = { u0: c - 0.6, u1: c + 0.6, v0: 8.95, v1: 10.6 }, t2 = pierced(f, m, a, e, y1, H, q2, 0.24, white)
    glazing(f, out, q2, t2, -0.2, brown, r, { parts: 2 }); surround(f, m, q2, t2, trim, "none"); flowers(f, out, q2.u0 - 0.12, q2.u1 + 0.12, q2.v0 - 0.02, 0.04, purple, r)
    for (const [u0, u1] of [[a + 0.12, q2.u0 - 0.22], [q2.u1 + 0.22, e - 0.12]]) if (u1 - u0 > 0.2) { f.block(m, u0, u1, 8.75, 10.75, 0, 0.03, panel); const c2 = (u0 + u1) / 2, z = min(0.24, (u1 - u0) * 0.46); for (const [v, k] of [[9.1, 1], [9.65, -1], [10.2, 1]]) scroll(f, m, c2, v + 0.1, z, k, trim); disc(f, m, c2, 10.58, z * 0.4, 0.05, trim, 8) }
  })
  // Coupled pilasters of the middle part, single ones at the ends.
  for (const [u, k] of [[5.2, 2], [8.6, 1], [11.7, 1], [14.75, 2], [0.2, 1], [w - 0.2, 1]]) for (let j = 0; j < k; j++) {
    const c = u + (k > 1 ? (j - 0.5) * 0.52 : 0), h = 0.17
    f.block(m, c - 0.23, c + 0.23, g + 0.2, g + 0.55, 0, 0.2, trim); f.block(m, c - h, c + h, g + 0.55, 7.35, 0, 0.13, trim); for (const x of [-0.1, 0, 0.1]) f.rect(m, c + x - 0.018, c + x + 0.018, g + 0.75, 7.15, 0.134, shade(trim, 0.72))
    f.block(m, c - 0.24, c + 0.24, 7.35, 7.78, 0, 0.22, trim); for (const x of [-1, 1]) scroll({ p: (a, v, d) => f.p(a, v, d + 0.18), n: f.n }, m, c + x * 0.13, 7.56, 0.11, x, shade(trim, 0.86), 1)
    f.block(m, c - h, c + h, y1 + 0.35, 11, 0, 0.11, trim); f.block(m, c - 0.23, c + 0.23, 10.82, 11.1, 0, 0.18, trim)
  }
  for (const [v0, v1, d] of [[7.78, 7.95, 0.16], [7.95, 8.12, 0.3], [8.12, 8.3, 0.4], [11.1, 11.3, 0.18], [11.3, 11.62, 0.3], [11.62, 11.9, 0.52]]) f.block(m, 0, w, v0, v1, 0, d, trim)
  for (let u = 0.15; u < w - 0.1; u += 0.34) { f.block(m, u, u + 0.16, 7.8, 7.95, 0.1, 0.27, trim); f.block(m, u, u + 0.18, 11.12, 11.3, 0.1, 0.32, trim) }
  balcony(f, out, 8.8, 11.5, 4.42, trim)
  // Roof: steep slate towards the street, higher over the middle with the clock; flat sheet behind; the open wells.
  const sl = out.get("slate"), sh = out.get("sheet"), dark = [0.5, 0.52, 0.55], steep = (u0, u1, h, d, e) => { sl.quad(f.p(u0, H, e), f.p(u1, H, e), f.p(u1 - 0.55, H + h, e - d), f.p(u0 + 0.55, H + h, e - d), dark, [[u0, 0], [u1, 0], [u1 - 0.55, h], [u0 + 0.55, h]]); for (const [u, k] of [[u0, 1], [u1, -1]]) { const t = [f.p(u, H, e), f.p(u + 0.55 * k, H + h, e - d), f.p(u + 0.55 * k, H + h, -6.5), f.p(u, H, -7)]; k > 0 ? sl.quad(t[3], t[0], t[1], t[2], dark) : sl.quad(t[0], t[3], t[2], t[1], dark) } sh.quad(f.p(u0 + 0.55, H + h, e - d), f.p(u1 - 0.55, H + h, e - d), f.p(u1 - 0.55, H + 0.4, -8), f.p(u0 + 0.55, H + 0.4, -8), [0.62, 0.65, 0.66]) }
  steep(0, w, 1.75, 0.95, 0.38); steep(6.3, 13.9, 2.7, 1.1, 0.42)
  f.block(out.get("metal"), 6.85, 13.35, H + 2.7, H + 2.84, -1.1, -0.85, [0.3, 0.34, 0.33])
  const k = { p: (u, v, d) => f.p(u, v, d - 0.35), n: f.n, fan: f.fan }, rust = [0.42, 0.25, 0.16], br = out.get("bronze"); f.prism(m, [[9.5, H + 0.05], [10.8, H + 0.05], [10.8, H + 1.3], [10.15, H + 1.9], [9.5, H + 1.3]], -1.2, -0.42, rust); disc(k, out.get("glass"), 10.15, H + 1.15, 0.36, 0, [0.12, 0.13, 0.15]); hoop(k, br, 10.15, H + 1.15, 0.36, 0.16, 0.08, rust); for (const x of [-1, 1]) scroll({ p: (u, v, d) => k.p(u, v, d + 0.04), n: f.n }, br, 10.15 + x * 0.72, H + 0.75, 0.3, x, rust)
  for (const u of [0.3, 5.2, 8.6, 11.7, 14.75, w - 0.3]) { const p = f.p(u, 0, 0.1); m.lathe(p[0], H, p[2], [[0.17, 0], [0.1, 0.12], [0.2, 0.34], [0.13, 0.5], [0.04, 0.62], [0, 0.78]], 10, rust) }
  const mast = f.p(10.15, 0, -2.6); out.get("copper").lathe(mast[0], H + 3.1, mast[2], [[0.5, 0], [0.5, 0.5], [0.62, 0.55], [0.3, 1], [0.05, 1.9], [0.03, 3.1], [0, 3.12]], 8, [0.2, 0.22, 0.22])
  const wells = COURT.map(([a, e]) => [q.at(a, -q.w / 2), q.at(e, -q.w / 2), q.at(e, q.w / 2), q.at(a, q.w / 2)])
  for (const t of triangulate(ring, wells)) sh.tri(...t.map((p) => [p[0], H + 0.32, p[1]]), [0, 1, 0], t.map((p) => [p[0], p[1]]), [0.74, 0.77, 0.8])
  for (const [u, cols] of [[9.3, [[0.92, 0.92, 0.92], [0.05, 0.13, 0.42], [0.66, 0.05, 0.07]]], [10.95, [[0.03, 0.1, 0.42], [0.04, 0.12, 0.46], [0.03, 0.1, 0.42]]]]) {
    out.get("metal").bar(f.p(u, 5.3, 0.95), f.p(u, 7.6, 1.8), 0.025, 0.02, 6, [0.8, 0.78, 0.72])
    cols.forEach((col, i) => { const P = (a, s) => f.p(u + s * 0.12 + sin(a * 2 + s * 3) * 0.05, 7.6 - i * 0.02 - a * 1.6, 1.8 - s * 0.95); for (let j = 0; j < 4; j++) out.get("cloth").quad(P((j + 1) / 4, i / 3), P((j + 1) / 4, (i + 1) / 3), P(j / 4, (i + 1) / 3), P(j / 4, i / 3), col) })
  }
  interior(b, out, OCHRE)
  return true
}

// ---- Saint Florian's gate: rusticated front with a swept gable, the saint in an oval, two small windows and an inscription.
export function gate(b, ring, faces, out) {
  const list = ring.map((a, i) => new Frame(a, ring[(i + 1) % ring.length])), m = out.get("plaster"), wall = rgb("#e8ca80"), trim = rgb("#f4e6bc"), brown = [0.34, 0.2, 0.13]
  for (const f of list) {
    const o = opening(b, f); if (!o || f.w < 8) continue
    const c = (o.u0 + o.u1) / 2, W = min(4.9, c - 0.1, f.w - c - 0.1), east = f.n[0] > 0, H = 7.55; if (!east) continue
    for (let v = 0.5; v < 4.4; v += 0.5) for (const [a, e] of [[c - W, o.u0 - 0.5], [o.u1 + 0.5, c + W]]) if (e > a) f.rect(m, a, e, v, v + 0.035, 0.006, shade(wall, 0.7))
    f.block(m, c - W, c + W, 4.6, 4.75, 0, 0.12, trim); for (const u of [c - W + 0.25, c + W - 0.25]) f.block(m, u - 0.25, u + 0.25, 4.75, H, 0, 0.1, trim)
    for (const u of [c - 1.9, c + 1.9]) { f.rect(out.get("window"), u - 0.45, u + 0.45, 4.95, 6, 0.03, [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); surround(f, m, { u0: u - 0.45, u1: u + 0.45, v0: 4.95, v1: 6 }, [[u - 0.45, 6], [u + 0.45, 6]], trim, "none") }
    f.block(m, c - 3.9, c + 3.9, 6.25, 6.85, 0, 0.05, trim); for (let i = 0; i < 40; i++) if (i % 9 !== 8) for (const v of [6.38, 6.6]) f.rect(m, c - 3.7 + i * 0.185, c - 3.6 + i * 0.185, v, v + 0.12, 0.054, [0.3, 0.27, 0.22])
    disc(f, m, c, 4.32, 0.36, 0.13, trim, 10); for (const k of [-1, 1]) scroll(f, m, c + k * 0.42, 4.35, 0.2, k, trim)
    // Gable: concave shoulders, volutes, a small arched cap.
    const half = [[W, H - 0.02], [W, H + 0.35], [W * 0.82, H + 0.42], [W * 0.66, H + 0.75], [W * 0.54, H + 1.35], [W * 0.42, H + 1.75], [1.25, H + 1.95], [1.2, H + 2.5], [0.8, H + 2.72], [0, H + 2.86]]
    for (let i = 0; i < half.length - 1; i++) for (const k of [-1, 1]) {
      const [p, q] = [half[i], half[i + 1]], P = (u, v, d) => f.p(c + u * k, v, d), flip = (a) => (k > 0 ? a : [a[1], a[0], a[3], a[2]])
      m.quad(...flip([P(0, p[1], 0.02), P(p[0], p[1], 0.02), P(q[0], q[1], 0.02), P(0, q[1], 0.02)]), wall, null, [f.n[0], 0, f.n[1]]); m.quad(...flip([P(p[0], p[1], -0.45), P(0, p[1], -0.45), P(0, q[1], -0.45), P(q[0], q[1], -0.45)]), wall, null, [-f.n[0], 0, -f.n[1]])
      if (!i) continue
      m.quad(...flip([P(p[0], p[1] - 0.14, 0.16), P(p[0], p[1] + 0.06, 0.16), P(q[0], q[1] + 0.06, 0.16), P(q[0], q[1] - 0.14, 0.16)]), trim); m.quad(...flip([P(p[0], p[1] + 0.06, 0.16), P(p[0], p[1] + 0.06, -0.5), P(q[0], q[1] + 0.06, -0.5), P(q[0], q[1] + 0.06, 0.16)]), trim)
    }
    for (const k of [-1, 1]) { scroll(f, m, c + k * 0.62, H + 2.05, 0.46, k, trim, 1.6); scroll(f, m, c + k * (W * 0.6), H + 0.72, 0.36, -k, trim); const p = f.p(c + k * (W - 0.3), 0, -0.15); m.lathe(p[0], H + 0.4, p[2], [[0.22, 0], [0.14, 0.12], [0.26, 0.36], [0.16, 0.55], [0.05, 0.72], [0, 0.9]], 10, trim) }
    // Saint Florian pouring water on a burning town, in low relief.
    const v = H + 0.62, B = out.get("bronze"); disc(f, m, c, v, 1.02, 0.05, [0.5, 0.33, 0.24], 28, 1.12); hoop(f, m, c, v, 1.02, 0.17, 0.14, trim, 1.12, 28)
    disc(f, m, c, v + 0.55, 0.13, 0.13, brown, 10); f.prism(m, [[c - 0.24, v - 0.55], [c + 0.24, v - 0.55], [c + 0.17, v + 0.42], [c - 0.17, v + 0.42]], 0.04, 0.12, brown); f.prism(m, [[c + 0.1, v + 0.25], [c + 0.5, v - 0.02], [c + 0.54, v + 0.1], [c + 0.14, v + 0.38]], 0.04, 0.13, brown); B.bar(f.p(c - 0.38, v - 0.6, 0.12), f.p(c - 0.38, v + 0.72, 0.12), 0.02, 0.015, 5, brown); for (const [u, h] of [[0.3, 0.3], [0.52, 0.42], [0.72, 0.25]]) f.prism(m, [[c + u - 0.1, v - 0.72], [c + u + 0.1, v - 0.72], [c + u + 0.1, v - 0.72 + h], [c + u, v - 0.6 + h], [c + u - 0.1, v - 0.72 + h]], 0.04, 0.1, brown)
  }
  return false
}

// ---- Caraffa's prison: rough old walls on buttresses, small barred windows, a steep hipped roof of old tiles.
export function prison(b, ring, faces, out) {
  const m = out.get("plaster"), H = 6.1, wall = [0.86, 0.76, 0.55], tile = out.get("tiles"), dark = [0.05, 0.05, 0.05], list = ring.map((a, i) => new Frame(a, ring[(i + 1) % ring.length])), long = list.reduce((p, q) => (q.w > p.w ? q : p))
  const along = (p) => (p[0] - long.a[0]) * long.u[0] + (p[1] - long.a[1]) * long.u[1], deep = (p) => -(p[0] - long.a[0]) * long.n[0] - (p[1] - long.a[1]) * long.n[1]
  const us = ring.map(along), far = max(...ring.map(deep)), D = far - 2.15, u0 = max(-0.75, min(...us)), u1 = max(...us); b.top = H + raise.y
  const body = (p) => deep(p) < D - 0.4
  for (const f of list) {
    const out_ = !body(f.a) && !body([f.a[0] + f.u[0] * f.w, f.a[1] + f.u[1] * f.w]) && f.w < 2.6, h = H
    f.rect(m, 0, f.w, -raise.y, h, 0, wall); if (out_) f.block(out.get("tiles"), -0.08, f.w + 0.08, H - 1.5, H - 1.38, 0, 0.12, [0.9, 0.8, 0.74])
    f.block(out.get("stone"), 0, f.w, -raise.y, 0.7, 0, 0.07, [0.66, 0.6, 0.48], false)
    if (f.w < 3) continue
    const n = max(1, Math.round(f.w / 4.2)); for (let i = 0; i < n; i++) for (const v of [1.5, 4.1]) {
      const c = ((i + 0.5) * f.w) / n, w = 0.36, p = { u0: c - w, u1: c + w, v0: v, v1: v + 0.95 }; f.block(m, c - w - 0.14, c + w + 0.14, v - 0.14, v + 1.09, 0, 0.05, shade(wall, 1.08)); f.rect(out.get("window"), p.u0, p.u1, p.v0, p.v1, 0.056, [0.5, 0.5, 0.5], [[0, 0], [1, 0], [1, 1], [0, 1]])
      for (let k = 0; k < 4; k++) f.block(out.get("metal"), p.u0 + 0.08 + k * 0.18, p.u0 + 0.1 + k * 0.18, v, v + 0.95, 0.06, 0.1, dark); f.block(out.get("metal"), p.u0, p.u1, v + 0.45, v + 0.48, 0.06, 0.11, dark)
    }
  }
  for (const t of triangulate(ring, [])) { const q = t.map((p) => [p[0], H, p[1]]), n = normalOf(...q); if (n) tile.tri(...(n[1] < 0 ? [q[0], q[2], q[1]] : q), [0, 1, 0], t.map((p) => [p[0], p[1]]), [1, 0.94, 0.88]) }
  const P = (u, d, y) => long.p(u, y, -d), o = 0.4, r = D / 2, rise = 5.2, e = min(r * 0.8, (u1 - u0) * 0.3), y0 = H - 0.1, A = P(u0 - o, -o, y0), B = P(u1 + o, -o, y0), C = P(u1 + o, D + o, y0), E = P(u0 - o, D + o, y0), R0 = P(u0 + e, r, H + rise), R1 = P(u1 - e, r, H + rise), l = hypot(r + o, rise), col = [1, 0.93, 0.86]
  const face = (q, uv) => { for (let i = 1; i < q.length - 1; i++) { const t = [q[0], q[i], q[i + 1]], n = normalOf(...t); if (!n) continue; n[1] < 0 ? tile.tri(t[0], t[2], t[1], n.map((v) => -v), [uv[0], uv[i + 1], uv[i]], col) : tile.tri(...t, n, [uv[0], uv[i], uv[i + 1]], col) } }
  face([A, B, R1, R0], [[u0 - o, 0], [u1 + o, 0], [u1 - e, l], [u0 + e, l]]); face([C, E, R0, R1], [[u1 + o, 0], [u0 - o, 0], [u0 + e, l], [u1 - e, l]]); face([B, C, R1], [[-o, 0], [D + o, 0], [r, l]]); face([E, A, R0], [[-o, 0], [D + o, 0], [r, l]])
  for (const q of [[A, B, C, E], [E, C, B, A]]) if (normalOf(...q)[1] < 0) out.get("wood").quad(...q, [0.4, 0.3, 0.2])
  tile.bar(R0, R1, 0.12, 0.12, 8, col); for (const [a, q] of [[A, R0], [E, R0], [B, R1], [C, R1]]) tile.bar(a, q, 0.1, 0.1, 6, col)
  return true
}

// ---- What stands and hangs in the yard and the street.
// Art Nouveau corner house: above the cut corner a tall shaped gable with a pair of windows under its own slate roof.
const CUT = [[-71.35, 154.13], [-74.96, 153.55]]
export function corner(b, ring, faces, out) {
  const f = new Frame(...CUT), m = out.get("plaster"), slate = out.get("slate"), wall = rgb("#b3bdc9"), trim = rgb("#c9d3de"), w = f.w, H = 9.55, c = w / 2, roof = [0.5, 0.52, 0.56]
  const half = [[c + 0.16, H - 0.1], [c + 0.16, H + 1.5], [c - 0.25, H + 2.5], [c - 0.75, H + 3.3], [0.55, H + 3.9]], edge = [...half.map(([x, y]) => [c + x, y]), ...half.map(([x, y]) => [c - x, y]).reverse()]
  f.prism(m, edge, -0.35, 0.06, wall)
  for (let i = 0; i < edge.length - 1; i++) { // roof over the gable, reaching forward and back into the main roof
    const [p, q] = [edge[i], edge[i + 1]], up = (e) => [e[0] + (e[0] - c) * 0.05, e[1] + 0.1], [P, Q] = [up(p), up(q)]
    const a = f.p(P[0], P[1], 0.5), d = f.p(Q[0], Q[1], 0.5), g = f.p(c + (Q[0] - c) * 0.96, H - 0.3, -7), h = f.p(c + (P[0] - c) * 0.96, H - 0.3, -7)
    slate.quad(a, h, g, d, roof, [[0, 0], [6, 0], [6, 1], [0, 1]]); m.quad(d, g, h, a, [0.6, 0.6, 0.6]); m.quad(f.p(P[0], P[1] - 0.16, 0.5), f.p(Q[0], Q[1] - 0.16, 0.5), d, a, i < edge.length / 2 ? trim : trim); m.quad(a, d, f.p(Q[0], Q[1] - 0.16, 0.5), f.p(P[0], P[1] - 0.16, 0.5), trim)
  }
  for (const k of [-1, 1]) {
    const u = c + k * 0.42, o = { u0: u - 0.32, u1: u + 0.32, v0: H + 1.15, v1: H + 2.6 }; f.rect(out.get("window"), o.u0, o.u1, o.v0, o.v1, 0.075, [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); surround(f, m, o, [[o.u0, o.v1], [o.u1, o.v1]], trim, "none")
    f.block(m, u - 0.3, u + 0.3, H + 0.3, H + 0.95, 0.06, 0.1, trim); f.block(m, u - 0.22, u + 0.22, H + 0.38, H + 0.87, 0.1, 0.12, wall)
  }
  // Relief panels below the windows of the first floor.
  for (const k of [-1, 1]) { const u = c + k * 0.38; f.block(m, u - 0.3, u + 0.3, 4.85, 5.45, 0, 0.06, trim); f.block(m, u - 0.2, u + 0.2, 4.95, 5.35, 0.06, 0.08, wall) }
  return false
}
// Long cloth awning along a wall: two rafters every two metres, a scalloped valance.
function awning(out, a, b, u0, u1, y, depth, col, stripe) {
  const f = new Frame(a, b), m = out.at(...a).get("cloth"), iron = out.get("metal"), n = Math.round((u1 - u0) / 0.32), drop = depth * 0.42, k = (u1 - u0) / n, c = rgb(col)
  for (let i = 0; i < n; i++) {
    const p = u0 + i * k, q = p + k, t = stripe && i % 2 ? [0.9, 0.87, 0.82] : shade(c, 0.96 + 0.06 * (i % 3)), low = shade(t, 0.7)
    for (let j = 0; j < 3; j++) { const s = [j / 3, (j + 1) / 3], Y = (e) => y - drop * e - 0.05 * sin(PI * e), D = (e) => 0.03 + (depth - 0.03) * e
      m.quad(f.p(p, Y(s[1]), D(s[1])), f.p(q, Y(s[1]), D(s[1])), f.p(q, Y(s[0]), D(s[0])), f.p(p, Y(s[0]), D(s[0])), t); m.quad(f.p(p, Y(s[0]) - 0.01, D(s[0])), f.p(q, Y(s[0]) - 0.01, D(s[0])), f.p(q, Y(s[1]) - 0.01, D(s[1])), f.p(p, Y(s[1]) - 0.01, D(s[1])), low) }
    const v = y - drop; for (const [e, g] of [[p, p + k / 2], [p + k / 2, q]]) { const l = e === p ? 0.2 : 0.26, r = e === p ? 0.26 : 0.2; m.quad(f.p(e, v - l, depth), f.p(g, v - r, depth), f.p(g, v, depth), f.p(e, v, depth), t); m.quad(f.p(g, v - r, depth - 0.004), f.p(e, v - l, depth - 0.004), f.p(e, v, depth - 0.004), f.p(g, v, depth - 0.004), low) }
  }
  iron.bar(f.p(u0, y - drop - 0.02, depth - 0.02), f.p(u1, y - drop - 0.02, depth - 0.02), 0.02, 0.02, 6, IRON); f.block(iron, u0, u1, y - 0.02, y + 0.1, 0, 0.12, [0.16, 0.15, 0.15])
  for (let u = u0 + 0.3; u < u1; u += 2.2) iron.bar(f.p(u, y - drop - 0.35, 0.02), f.p(u, y - drop - 0.03, depth - 0.04), 0.012, 0.012, 5, IRON)
}
const AWNINGS = [[[-94.83, 150.82], [-77.34, 141.49], 1.2, 8.6, 3.62, 1.7, "#8c2024"], [[-94.83, 150.82], [-77.34, 141.49], 9, 16.4, 3.62, 1.7, "#8c2024"], [CUT[1], [-85.53, 159.27], 0.8, 8.8, 3.55, 1.6, "#7e2a33", 1], [[-110.79, 159.33], [-94.83, 150.82], 0.8, 7.6, 2.95, 1.5, "#e9e0cc"], [[-110.79, 159.33], [-94.83, 150.82], 9.4, 17.2, 2.95, 1.5, "#e9e0cc"]]
// "Pedestrian zone": white board with a blue disc, people and lines of small print.
function zone(out, [x, z], [dx, dz], circle) {
  const m = out.at(x, z).get("metal"), P = (u, y, d = 0) => [x + dz * u + dx * d, y, z - dx * u + dz * d], grey = [0.55, 0.56, 0.57]; m.bar([x, 0, z], [x, 3.25, z], 0.032, 0.032, 8, grey); circle(x, z, 0.08)
  const face = (u0, u1, v0, v1, d, c) => { const q = [P(u0, v0, d), P(u1, v0, d), P(u1, v1, d), P(u0, v1, d)], n = normalOf(q[0], q[1], q[2]); if (n[0] * dx + n[2] * dz < 0) q.reverse(); out.get("paint").quad(...q, c) }
  face(-0.32, 0.32, 2.25, 3.2, 0.04, [0.93, 0.93, 0.92]); { const q = [P(-0.32, 2.25, 0.03), P(-0.32, 3.2, 0.03), P(0.32, 3.2, 0.03), P(0.32, 2.25, 0.03)], n = normalOf(q[0], q[1], q[2]); if (n[0] * dx + n[2] * dz > 0) q.reverse(); out.get("paint").quad(...q, grey) }
  const paint = out.get("paint"); for (let i = 0; i < 20; i++) { const a = (i / 20) * 2 * PI, b = ((i + 1) / 20) * 2 * PI, q = [P(0, 2.78, 0.045), P(cos(a) * 0.22, 2.78 + sin(a) * 0.22, 0.045), P(cos(b) * 0.22, 2.78 + sin(b) * 0.22, 0.045)], n = normalOf(...q); if (n[0] * dx + n[2] * dz < 0) q.reverse(); paint.tri(...q, [dx, 0, dz], [[0, 0], [1, 0], [1, 1]], [0.05, 0.2, 0.55]) }
  for (const [u, h] of [[-0.06, 0.24], [0.08, 0.16]]) { face(u - 0.022, u + 0.022, 2.66, 2.66 + h * 0.7, 0.05, [0.95, 0.95, 0.95]); face(u - 0.02, u + 0.02, 2.67 + h * 0.74, 2.67 + h * 0.9, 0.05, [0.95, 0.95, 0.95]) }
  for (let i = 0; i < 10; i++) if (i !== 5) face(-0.24 + i * 0.049, -0.206 + i * 0.049, 3.07, 3.13, 0.045, [0.08, 0.08, 0.08]); for (const v of [2.48, 2.42, 2.36, 2.3]) face(-0.24, 0.24 - (v * 37) % 0.12, v, v + 0.018, 0.045, [0.2, 0.2, 0.2])
}
export function street(out, world) {
  const at = (s, o) => { let l = 0; for (let i = 0; i < LINE.length - 1; i++) { const [a, b] = [LINE[i], LINE[i + 1]], d = hypot(b[0] - a[0], b[1] - a[1]); if (s < l + d || i === LINE.length - 2) { const t = s - l, ux = (b[0] - a[0]) / d, uz = (b[1] - a[1]) / d; return [a[0] + ux * t - uz * o, a[1] + uz * t + ux * o, ux, uz] } l += d } }, circle = (x, z, r) => world?.addCircle(x, z, r)
  // Two smooth tracks in the setts, from the arch to the crossing (o > 0 is the north side).
  for (let s = 0; s < 57; s += 3) for (const o of [-0.95, 0.95]) { const P = (a, e) => { const q = at(a, e); return [q[0], 0.022, q[1]] }, e = min(57, s + 3); out.at(...at(s, 0)).get("stone").quad(P(s, o + 0.3), P(e, o + 0.3), P(e, o - 0.3), P(s, o - 0.3), [0.95, 0.92, 0.86], [[s, 0], [e, 0], [e, 0.6], [s, 0.6]], [0, 1, 0]) }
  const bollard = (s, o) => { const [x, z] = at(s, o); out.at(x, z).get("stone").lathe(x, 0, z, [[0.15, 0], [0.15, 0.06], [0.125, 0.1], [0.12, 0.78], [0.1, 0.84], [0, 0.95]], 8, [0.86, 0.83, 0.76]); circle(x, z, 0.16) }
  for (const o of [-2.4, 0, 2.4]) bollard(71, o); for (const o of [-1.5, 1.5]) bollard(56, o)
  for (const o of [-1.25, 1.25]) { const x = -161.8 - o * 0.46 + (o > 0 ? 0 : 0), z = 192.2 - o * 0.88; out.at(x, z).get("metal").lathe(x, 0, z, [[0.09, 0], [0.09, 0.9], [0, 1.02]], 4, IRON, PI / 4); circle(x, z, 0.14) }
  for (const a of AWNINGS) awning(out, ...a)
  { const p = at(72.5, 3.9), q = at(60, 3.9), l = hypot(q[0] - p[0], q[1] - p[1]); zone(out, p, [(q[0] - p[0]) / l, (q[1] - p[1]) / l], circle) }
  kiosk(out, at, circle)
  // Lanterns on brackets, strings of small lights, umbrellas, tubs with box and flowers.
  for (const [s, o] of [[13, 4.1], [30, -4.6]]) {
    const [x, z, ux, uz] = at(s, o), k = -Math.sign(o), e = [x - uz * k * 0.75, 3.75, z + ux * k * 0.75], m = out.at(x, z).get("metal"); m.bar([x, 3.7, z], e, 0.022, 0.022, 6, IRON); m.bar([x, 3.2, z], [x - uz * k * 0.5, 3.68, z + ux * k * 0.5], 0.015, 0.015, 5, IRON); lantern(out, e)
  }
  for (const [s, o] of LAMPS) post(out, at(s, o), circle)
  // Strings of small lights hung lengthwise between cables across the street.
  const lines = [17, 27, 78, 90, 102, 114, 126, 138, 150], thin = out.get("thin"), glow = out.get("lamp"), hang = (s, o) => { const q = at(s, o); return [q[0], 6.1 - 0.35 * cos((o / 5) * 1.5), q[1]] }
  for (const s of lines) for (let o = -4.8; o < 4.7; o += 1.6) thin.bar(hang(s, o), hang(s, o + 1.6), 0.009, 0.009, 3, IRON)
  for (let i = 0; i < lines.length - 1; i++) if (lines[i + 1] - lines[i] < 20) for (let o = -4; o <= 4; o += 1.6) {
    const a = lines[i], b = lines[i + 1], P = (t) => { const p = hang(a, o), q = hang(b, o); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 0.7 * sin(PI * t), p[2] + (q[2] - p[2]) * t] }
    for (let k = 0; k < 8; k++) { thin.bar(P(k / 8), P((k + 1) / 8), 0.005, 0.005, 3, IRON); const q = P(k / 8 + 0.06); glow.bar(q, [q[0], q[1] - 0.06, q[2]], 0.016, 0.01, 3, [1, 0.88, 0.62]) }
  }
  // Narrow flagged pavements on both sides behind a pale kerb.
  for (let s = 74; s < 158; s += 3) for (const k of [-1, 1]) {
    const e = min(158, s + 3), P = (a, o, y) => { const q = at(a, o * k); return [q[0], y, q[1]] }, strip = (m, o0, o1, y, col) => { const q = [P(s, o0, y), P(e, o0, y), P(e, o1, y), P(s, o1, y)], uv = [[s, o0], [e, o0], [e, o1], [s, o1]]; k > 0 ? m.quad(q[3], q[2], q[1], q[0], col, [uv[3], uv[2], uv[1], uv[0]], [0, 1, 0]) : m.quad(...q, col, uv, [0, 1, 0]) }, o = out.at(...at(s, 0))
    strip(o.get("slabs"), 3.05, 7, 0.02, [0.95, 0.84, 0.78]); strip(o.get("stone"), 2.85, 3.05, 0.028, [0.92, 0.9, 0.85])
  }
  for (const t of DECKS) deck(out, at, circle, ...t)
  signpost(out, at(8.5, 2.9), circle)
  for (const u of [4.85, 8.35]) flowerColumn(out, [27.9 - 0.538 * u + 0.6, 119.5 - 0.843 * u - 0.38], circle, 1.1)
  for (const [s, o, col, c2] of UMBRELLAS) umbrella(out, at(s, o), col, c2, circle)
  for (const [s, o, big] of [[24, -4], [54, 3.4], [69, -3.3, 1], [73, 4.6], [87, -5.2], [95, 4], [104, -5.4], [116, 4], [131, -5], [140, 4], [154, -4.8], [154, 4.2]]) tub(out, at(s, o), big, circle)
}
const LAMPS = [[79, 3], [97, -3], [113, 3], [129, -3], [143, 3], [155, 3]], DECKS = [[76, 86, -4.9, -2.9, 0], [90, 101, 2.9, 4.9, 1], [143, 156, 2.9, 4.8, 0], [120, 127, 2.9, 4.8, 2]]
// Cast-iron lamp post with one lantern, green-black.
function post(out, [x, z], circle) {
  const m = out.at(x, z).get("metal"), k = [0.05, 0.075, 0.065]
  m.lathe(x, 0, z, [[0.17, 0], [0.17, 0.22], [0.12, 0.27], [0.13, 0.5], [0.09, 0.56], [0.075, 0.95], [0.1, 1], [0.1, 1.06], [0.055, 1.12], [0.045, 2.75], [0.075, 2.8], [0.075, 2.86], [0.04, 2.92], [0.035, 3.12], [0.1, 3.2], [0.12, 3.24]], 12, k)
  for (const a of [0, PI / 2, PI, PI * 1.5]) m.bar([x + cos(a) * 0.04, 2.95, z + sin(a) * 0.04], [x + cos(a) * 0.2, 3.13, z + sin(a) * 0.2], 0.012, 0.012, 5, k)
  out.get("lamp").lathe(x, 3.24, z, [[0.1, 0], [0.19, 0.46]], 6, [1, 0.88, 0.64]); for (let g = 0; g < 6; g++) { const e = g * 1.0472; m.bar([x + cos(e) * 0.11, 3.22, z + sin(e) * 0.11], [x + cos(e) * 0.2, 3.72, z + sin(e) * 0.2], 0.012, 0.012, 4, k) }
  m.lathe(x, 3.7, z, [[0.24, 0], [0.22, 0.05], [0.1, 0.2], [0.1, 0.26], [0.03, 0.32], [0.035, 0.38], [0, 0.44]], 6, k); circle(x, z, 0.2)
}
// Wooden terrace: a low deck, rails with crossed boards, tables with benches.
function deck(out, at, circle, s0, s1, o0, o1, look) {
  const wood = out.at(...at((s0 + s1) / 2, o0)).get("wood"), tone = [[0.36, 0.25, 0.18], [0.24, 0.17, 0.12], [0.4, 0.33, 0.24]][look], P = (s, o, y) => { const q = at(s, o); return [q[0], y, q[1]] }, street = Math.abs(o0) < Math.abs(o1) ? o0 : o1, back = street === o0 ? o1 : o0
  const plank = (a, b, r = 0.045) => wood.bar(a, b, r, r, 4, tone)
  for (let s = s0; s < s1 - 0.01; s += (s1 - s0) / 8) { const e = s + (s1 - s0) / 8, q = [P(s, o0, 0.13), P(e, o0, 0.13), P(e, o1, 0.13), P(s, o1, 0.13)], n = normalOf(q[0], q[1], q[2]), uv = [[s, o0], [e, o0], [e, o1], [s, o1]]; n[1] > 0 ? wood.quad(...q, shade(tone, 0.8), uv) : wood.quad(q[3], q[2], q[1], q[0], shade(tone, 0.8), uv.reverse()); for (const o of [street]) { const w = [P(s, o, 0), P(e, o, 0), P(e, o, 0.13), P(s, o, 0.13)]; wood.quad(...w, shade(tone, 0.6)); wood.quad(w[1], w[0], w[3], w[2], shade(tone, 0.6)) } }
  const rail = (a, b) => { const l = hypot(a[0] - b[0], a[2] - b[2]), n = max(1, Math.round(l / 1.7)), Q = (t, y) => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]; for (let i = 0; i <= n; i++) plank(Q(i / n, 0), Q(i / n, 1.12), 0.055); for (const y of [0.28, 1.05]) plank(Q(0, y), Q(1, y)); for (let i = 0; i < n; i++) { plank(Q(i / n, 0.3), Q((i + 1) / n, 1.03), 0.032); plank(Q(i / n, 1.03), Q((i + 1) / n, 0.3), 0.032) } for (let t = 0; t <= 1; t += 0.4 / l) circle(...[Q(t, 0)[0], Q(t, 0)[2]], 0.2) }
  rail(P(s0, street, 0), P(s1, street, 0)); rail(P(s0, back, 0), P(s0, street, 0)); rail(P(s1, street, 0), P(s1, back, 0))
  const mid = (o0 + o1) / 2, r = random(Math.round(s0 * 3)), leaf = out.get("leaf")
  for (let s = s0 + 1.3; s < s1 - 1; s += 2.4) {
    const c = P(s, mid, 0); for (const k of [-0.28, 0, 0.28]) plank(P(s + k - 0.0, mid - 0.68, 0.86), P(s + k, mid + 0.68, 0.86), 0.09); for (const o of [-0.5, 0.5]) { plank(P(s - 0.35, mid + o, 0.13), P(s + 0.3, mid + o, 0.84), 0.035); plank(P(s + 0.35, mid + o, 0.13), P(s - 0.3, mid + o, 0.84), 0.035) }
    for (const k of [-0.78, 0.78]) { for (const e of [-0.07, 0.07]) plank(P(s + k + e, mid - 0.68, 0.58), P(s + k + e, mid + 0.68, 0.58), 0.05); for (const o of [-0.5, 0.5]) plank(P(s + k, mid + o, 0.13), P(s + k, mid + o, 0.56), 0.035) } circle(c[0], c[2], 0.75)
  }
  // Geraniums along the rail.
  for (let s = s0 + 0.2; s < s1 - 0.2; s += 0.05) { const o = street + (r() - 0.5) * 0.2, y = 1.08 + r() * 0.24, w = 0.05 + r() * 0.04, c = r() < 0.3 ? [0.8, 0.1 + r() * 0.12, 0.12] : [0.1 + r() * 0.08, 0.26 + r() * 0.12, 0.08], a = P(s - w, o, y), b = P(s + w, o, y); leaf.quad(a, b, [b[0], y + w * 2, b[2]], [a[0], y + w * 2, a[2]], c, [[2, 0], [2.99, 0], [2.99, 0.99], [2, 0.99]], [0, 1, 0]) }
}
// Column of petunias, as they stand on both sides of the town hall gate.
function flowerColumn(out, [x, z], circle, base) {
  const r = random(Math.round(x * 9 + z * 5)), leaf = out.at(x, z).get("leaf"); for (let i = 0; i < 640; i++) { const v = r(), a = r() * 6.283, q = 0.5 * Math.sqrt(1 - Math.max(0, v - 0.75) ** 2 * 12) * (0.9 + r() * 0.16), px = x + cos(a) * q, pz = z + sin(a) * q, y = base + 0.05 + v * 1.85, s = 0.05 + r() * 0.045, t = a + PI / 2 + (r() - 0.5) * 1.2, ux = cos(t) * s, uz = sin(t) * s, c = r() < 0.72 ? [0.78 + r() * 0.2, 0.24 + r() * 0.16, 0.62 + r() * 0.16] : [0.12, 0.28 + r() * 0.1, 0.09]; leaf.quad([px - ux, y - s, pz - uz], [px + ux, y - s, pz + uz], [px + ux, y + s, pz + uz], [px - ux, y + s, pz - uz], c, [[2, 0], [2.99, 0], [2.99, 0.99], [2, 0.99]], [cos(a) * 0.9, 0.4, sin(a) * 0.9]) }
  circle(x, z, 0.5)
}
// Wooden boards with arrows to the sights, on an iron post with a lantern.
function signpost(out, p, circle) {
  const [x, z, ux, uz] = p, m = out.at(x, z).get("metal"), wood = out.get("wood"); post(out, p, circle)
  for (let i = 0; i < 7; i++) { const y = 1.55 + i * 0.19, a = [x - uz * 0.08 + ux * 0.07, y, z + ux * 0.08 + uz * 0.07], b = [a[0] - uz * 0.72, y, a[2] + ux * 0.72]; wood.bar(a, b, 0.075, 0.075, 4, [0.62, 0.42, 0.2]) }
}
const RED = [0.62, 0.08, 0.07], GREEN = [0.06, 0.3, 0.17], BLUE = [0.04, 0.16, 0.45], IVORY = [0.88, 0.84, 0.74], BROWN = [0.3, 0.17, 0.1]
const UMBRELLAS = [[77, 3.9, IVORY], [80.8, 3.9, RED], [107, 4, IVORY], [111, 4, IVORY], [112, -4.1, BLUE], [118, -4.1, BLUE], [133, 4, BROWN], [137, 4, BROWN], [137, -4.1, IVORY]]
function umbrella(out, [x, z, ux, uz], col, _, circle) {
  const R = 1.55, wood = out.at(x, z).get("wood"), cl = out.get("cloth"), iron = out.get("metal"), P = (a, r, y) => [x + (ux * cos(a) - uz * sin(a)) * r, y, z + (uz * cos(a) + ux * sin(a)) * r]
  out.get("stone").lathe(x, 0, z, [[0.3, 0], [0.3, 0.09], [0.06, 0.13]], 12, [0.5, 0.5, 0.5]); wood.lathe(x, 0.1, z, [[0.03, 0], [0.025, 2.75], [0.04, 2.8], [0, 2.9]], 8, [0.45, 0.3, 0.18]); wood.lathe(x, 0.73, z, [[0.42, 0], [0.42, 0.03], [0, 0.031]], 18, [0.42, 0.27, 0.16])
  // Square canopy with a hanging border.
  const q = [0, 1, 2, 3].map((i) => PI / 4 + (i * PI) / 2)
  q.forEach((a, i) => { const b = q[(i + 1) % 4], A = P(a, R * 1.3, 2.2), B = P(b, R * 1.3, 2.2), T = [x, 2.78, z], A2 = [A[0], 2, A[2]], B2 = [B[0], 2, B[2]], mid = (a + b) / 2, n = P(mid, 0.35, 0), N = [n[0] - x, 0.93, n[2] - z]; cl.tri(B, A, T, N, [[1, 0], [0, 0], [0.5, 1]], col); cl.tri(A, B, T, [0, -1, 0], [[0, 0], [1, 0], [0.5, 1]], shade(col, 0.6)); cl.quad(B2, A2, A, B, shade(col, 0.95)); cl.quad(A2, B2, B, A, shade(col, 0.6)); iron.bar(P(a, 0.05, 2.7), P(a, R * 1.28, 2.18), 0.01, 0.01, 4, [0.6, 0.6, 0.6]) })
  for (let i = 0; i < 4; i++) chair(out, P((i * PI) / 2, 0.92, 0), Math.atan2(P((i * PI) / 2, 1, 0)[0] - x, P((i * PI) / 2, 1, 0)[2] - z))
  circle(x, z, 0.5)
}
function chair(out, [x, , z], yaw) {
  const w = out.at(x, z).get("metal"), s = sin(yaw), c = cos(yaw), P = (a, y, d) => [x + a * c + d * s, y, z - a * s + d * c], col = [0.33, 0.2, 0.13]
  for (const a of [-0.2, 0.2]) { w.bar(P(a, 0, -0.2), P(a, 0.46, -0.18), 0.014, 0.014, 5, IRON); w.bar(P(a, 0, 0.22), P(a, 0.46, 0.18), 0.014, 0.014, 5, IRON); w.bar(P(a, 0.46, 0.18), P(a, 0.92, 0.27), 0.014, 0.014, 5, IRON) }
  const wood = out.get("wood"); wood.quad(P(-0.22, 0.47, 0.2), P(0.22, 0.47, 0.2), P(0.22, 0.47, -0.22), P(-0.22, 0.47, -0.22), col, null, [0, 1, 0]); wood.quad(P(-0.22, 0.45, -0.22), P(0.22, 0.45, -0.22), P(0.22, 0.45, 0.2), P(-0.22, 0.45, 0.2), col, null, [0, -1, 0])
  for (const y of [0.6, 0.72, 0.84]) { wood.quad(P(0.2, y, 0.215 + (y - 0.6) * 0.18), P(-0.2, y, 0.215 + (y - 0.6) * 0.18), P(-0.2, y + 0.07, 0.23 + (y - 0.6) * 0.18), P(0.2, y + 0.07, 0.23 + (y - 0.6) * 0.18), col); wood.quad(P(-0.2, y, 0.235 + (y - 0.6) * 0.18), P(0.2, y, 0.235 + (y - 0.6) * 0.18), P(0.2, y + 0.07, 0.25 + (y - 0.6) * 0.18), P(-0.2, y + 0.07, 0.25 + (y - 0.6) * 0.18), col) }
}
// A tub with a clipped bush; the big ones carry the purple petunias that stand as a wall at the corner.
function tub(out, [x, z], big, circle) {
  const r = random(Math.round(x * 7 + z * 3)), leaf = out.at(x, z).get("leaf"), h = big ? 1.75 : 1.05, w = big ? 0.75 : 0.34, base = big ? 0.25 : 0.42
  out.get("stone").lathe(x, 0, z, big ? [[0.6, 0], [0.7, 0.4], [0.64, 0.42]] : [[0.24, 0], [0.33, 0.42], [0.29, 0.44]], 12, big ? [0.6, 0.57, 0.5] : [0.52, 0.25, 0.15])
  for (let i = 0; i < (big ? 620 : 210); i++) { const v = r(), a = r() * 6.283, q = w * (big ? 0.85 + 0.15 * sin(v * 3) : Math.sqrt(max(0.05, 1 - v * v * 0.9))) * (0.85 + r() * 0.2), px = x + cos(a) * q, pz = z + sin(a) * q, y = base + v * h, s = 0.05 + r() * 0.05, t = r() * 6.283, c = big && r() < 0.66 ? [0.5 + r() * 0.25, 0.12 + r() * 0.1, 0.45 + r() * 0.15] : [0.1 + r() * 0.07, 0.22 + r() * 0.12, 0.07], ux = cos(t) * s, uz = sin(t) * s, n = [cos(a) * 0.8, 0.6, sin(a) * 0.8]; leaf.quad([px - ux, y - s * 0.6, pz - uz], [px + ux, y - s * 0.6, pz + uz], [px + ux, y + s, pz + uz], [px - ux, y + s, pz - uz], c, [[2, 0], [2.99, 0], [2.99, 0.99], [2, 0.99]], n) }
  circle(x, z, big ? 0.72 : 0.34)
}
// The coffee stall in the yard: orange counter, clear curtains, ivory canopy with scalloped border.
function kiosk(out, at, circle) {
  const s0 = 11.5, s1 = 17.5, o0 = -4.1, o1 = -1.55, P = (s, o, y) => { const q = at(s, o); return [q[0], y, q[1]] }, A = at((s0 + s1) / 2, (o0 + o1) / 2), pa = out.at(A[0], A[1]).get("paint"), cl = out.get("cloth"), iron = out.get("metal"), gl = out.get("glass"), org = [0.86, 0.36, 0.08]
  const face = (m, a, b, y0, y1, col, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) => { const p = [P(...a, y0), P(...b, y0), P(...b, y1), P(...a, y1)]; m.quad(...p, col, uv); m.quad(p[1], p[0], p[3], p[2], shade(col, 0.8), [uv[1], uv[0], uv[3], uv[2]]) }
  const c = [[s0, o0], [s1, o0], [s1, o1], [s0, o1]], wood = out.get("wood"); wood.quad(P(s0 - 0.1, o1 + 0.1, 0.12), P(s1 + 0.1, o1 + 0.1, 0.12), P(s1 + 0.1, o0, 0.12), P(s0 - 0.1, o0, 0.12), [0.4, 0.28, 0.18], null, [0, 1, 0])
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; if (i === 1) { for (let k = 0; k < 11; k++) { const t = (k + 0.5) / 11, q = P(a[0], a[1] + (b[1] - a[1]) * t, 0); pa.bar([q[0], 0.1, q[2]], [q[0], 1.15, q[2]], 0.09, 0.09, 4, org) } } else if (!i) face(pa, a, b, 0.1, 2.35, [0.3, 0.2, 0.14]); iron.bar(P(...a, 0), P(...a, 2.5), 0.035, 0.035, 6, [0.8, 0.78, 0.72]); face(cl, a, b, 2.2, 2.52, IVORY) }
  const T = [P(s0 - 0.35, o0 - 0.1, 2.5), P(s1 + 0.35, o0 - 0.1, 2.5), P(s1 + 0.35, o1 + 0.35, 2.5), P(s0 - 0.35, o1 + 0.35, 2.5)], R0 = P(s0 + 1, (o0 + o1) / 2, 3.05), R1 = P(s1 - 1, (o0 + o1) / 2, 3.05)
  cl.quad(T[1], T[0], R0, R1, IVORY); cl.quad(T[3], T[2], R1, R0, IVORY); cl.tri(T[0], T[3], R0, normalOf(T[0], T[3], R0), [[0, 0], [1, 0], [0.5, 1]], IVORY); cl.tri(T[2], T[1], R1, normalOf(T[2], T[1], R1), [[0, 0], [1, 0], [0.5, 1]], IVORY); cl.quad(T[0], T[1], T[2], T[3], shade(IVORY, 0.6), null, [0, -1, 0])
  // Coffee beans on the border, counter and machine.
  for (let i = 0; i < 7; i++) { const q = P(s0 + 0.5 + i * 0.85, o1 + 0.02, 2.36); pa.lathe(q[0], q[1] - 0.05, q[2], [[0, 0], [0.07, 0.03], [0.07, 0.07], [0, 0.1]], 8, [0.2, 0.1, 0.05]) }
  for (let i = 0; i < 2; i++) { const q = at(s0 + 1.4 + i * 1.7, (o0 + o1) / 2); wood.lathe(q[0], 0.12, q[1], [[0.2, 0], [0.03, 0.05], [0.03, 0.68], [0.34, 0.7], [0.34, 0.73], [0, 0.73]], 12, [0.42, 0.27, 0.16]); chair(out, [q[0] + 0.55, 0, q[1]], PI / 2); chair(out, [q[0] - 0.5, 0, q[1] - 0.2], -PI / 2) }
  for (let s = s0; s <= s1; s += 0.6) for (const o of [o0, o1]) circle(...at(s, o), 0.3); for (let o = o0; o <= o1; o += 0.6) for (const s of [s0, s1]) circle(...at(s, o), 0.3)
}
