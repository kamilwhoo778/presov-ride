// The square in the south: the Jonáš Záborský Theatre and the paving, pergola and walls in front of it.
import { Frame, shade } from "./facade.js"
import { triangulate } from "./geometry.js"

const PALE = [0.7, 0.655, 0.575], BROWN = [0.1, 0.07, 0.05], BRONZE = [0.34, 0.24, 0.15], ROOF = [0.3, 0.32, 0.34], WHITE = [0.93, 0.92, 0.89]
// Pictures of lettering, cut out: { uv, k: height / width }.
export function letters(k = 1) {
  const c = document.createElement("canvas"); c.width = c.height = 1024 * k; const g = c.getContext("2d"), art = {}; g.scale(k, k); g.textAlign = "center"; g.textBaseline = "alphabetic"
  const put = (name, x, y, w, h, draw) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore(); art[name] = { k: h / w, uv: [[x / 1024, 1 - (y + h) / 1024], [(x + w) / 1024, 1 - (y + h) / 1024], [(x + w) / 1024, 1 - y / 1024], [x / 1024, 1 - y / 1024]] } }
  const text = (s, font, col, dy = 0.76) => (w, h) => { g.fillStyle = col; let q = h * 0.95; do g.font = font.replace("#", q--); while (g.measureText(s).width > w * 0.97); g.fillText(s, w / 2, h * dy) }
  put("novum", 0, 0, 1024, 300, (w, h) => {
    g.strokeStyle = "#f7f5f0"; g.lineWidth = 30; g.lineCap = g.lineJoin = "round"; const b = 270, t = 120
    const n = (x) => { g.beginPath(); g.moveTo(x, b); g.lineTo(x, t); g.moveTo(x, t + 60); g.bezierCurveTo(x + 10, t - 8, x + 110, t - 20, x + 112, t + 66); g.lineTo(x + 112, b); g.stroke() }
    n(40); g.beginPath(); g.ellipse(285, 195, 66, 74, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(395, t); g.lineTo(458, b); g.lineTo(521, t); g.stroke()
    g.beginPath(); g.moveTo(580, t); g.lineTo(580, 205); g.bezierCurveTo(582, 290, 690, 290, 692, 205); g.lineTo(692, t); g.moveTo(692, 200); g.lineTo(692, b); g.stroke()
    g.beginPath(); g.moveTo(752, b); g.lineTo(752, t); g.moveTo(752, t + 60); g.bezierCurveTo(760, t - 12, 862, t - 16, 864, t + 62); g.lineTo(864, b); g.moveTo(864, t + 60); g.bezierCurveTo(872, t - 12, 974, t - 16, 976, t + 62); g.lineTo(976, b); g.stroke()
    g.strokeStyle = "#d3202c"; g.lineWidth = 24; g.beginPath(); g.moveTo(588, 72); g.lineTo(612, 30); g.lineTo(636, 66); g.lineTo(660, 30); g.lineTo(684, 72); g.stroke()
  })
  put("theatre", 0, 304, 1024, 84, text("DIVADLO JONÁŠA ZÁBORSKÉHO", "700 #px Helvetica,Arial,sans-serif", "#17120e", 0.8))
  put("Mango", 0, 396, 340, 80, text("MANGO", "400 #px Georgia,serif", "#ffffff")); put("H&M", 344, 396, 200, 100, text("H&M", "italic 700 #px Georgia,serif", "#ffffff")); put("Sinsay", 560, 396, 300, 90, text("sinsay", "700 #px 'Trebuchet MS',Arial", "#ffffff"))
  put("Douglas", 0, 500, 380, 80, text("DOUGLAS", "400 #px Helvetica,Arial", "#ffffff")); put("Humanic", 390, 500, 340, 80, text("HUMANIC", "700 #px Helvetica,Arial", "#e3002b")); put("A3 SPORT", 0, 590, 380, 90, text("A3 SPORT", "italic 800 #px Helvetica,Arial", "#ffffff")); put("McDonald's", 390, 590, 460, 90, text("McDonald's", "700 #px Helvetica,Arial", "#ffc72c"))
  put("hex", 740, 690, 280, 243, (w, h) => { g.fillStyle = "#f4f2ec"; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(w / 2 + Math.cos((i * Math.PI) / 3) * w * 0.49, h / 2 + Math.sin((i * Math.PI) / 3) * w * 0.49); g.fill(); g.fillStyle = "#1a1512"; g.font = "700 92px Georgia,serif"; g.fillText("DJZ", w / 2, h * 0.58); g.font = "400 25px Helvetica,Arial"; g.fillText("PREŠOV", w / 2, h * 0.75) })
  put("poster", 0, 690, 700, 330, (w, h) => { const cols = ["#7a1420", "#1d3450", "#c9a24a", "#2f2a28", "#5b6b52"]; g.fillStyle = "#efe9dc"; g.fillRect(0, 0, w, h); cols.forEach((q, i) => { g.fillStyle = q; g.fillRect(8 + i * 138, 8, 130, h - 16); g.fillStyle = "rgba(255,240,210,.85)"; g.font = "700 22px Georgia,serif"; g.fillText(["OPERA", "MUZIKÁL", "ČINOHRA", "BALET", "KONCERT"][i], 73 + i * 138, 60); g.beginPath(); g.ellipse(73 + i * 138, 175, 34, 52, 0.2 * i, 0, 7); g.fill(); g.fillStyle = q; g.beginPath(); g.ellipse(80 + i * 138, 165, 20, 34, 0.2 * i, 0, 7); g.fill() }) })
  return { canvas: c, art }
}
// Depth and distance across, measured from the middle of the entrance front.
const M = [394.52, 527.88], N = [0.888, -0.46], T = [0.46, 0.888], D = (d, t) => [M[0] + N[0] * d + T[0] * t, M[1] + N[1] * d + T[1] * t]
export function theatre(...a) { house(...a); return true }
function house(b, ring, faces, out, options) {
  b.high = 14; const n = ring.length, stone = out.get("stone"), art = options.art || {}
  const cladding = (f, u0, u1, v0, v1, d = 0) => { const s = out.get("slabbed"); f.rect(s, u0, u1, v0, v1, d, PALE) }
  ring.forEach((a, i) => {
    const f = new Frame(a, ring[(i + 1) % n]), w = f.w, mid = f.p(w / 2, 0), depth = (mid[0] - M[0]) * N[0] + (mid[2] - M[1]) * N[1]; out.at(mid[0], mid[2])
    // Glass between bronze fins below, a broad band of travertine above.
    f.rect(out.get("slabbed"), 0, w, 0, 0.5, 0.02, shade(PALE, 0.7))
    if (w > 4 && depth < 52) {
      const k = Math.max(1, Math.round(w / 1.5)), s = w / k, glass = out.get("glass"), metal = out.get("metal")
      f.rect(out.get("window"), 0, w, 0.5, 7, -0.35, [0.16, 0.12, 0.09]); void glass
      for (let j = 0; j <= k; j++) { f.block(metal, Math.max(0, j * s - 0.05), Math.min(w, j * s + 0.05), 0.5, 7, -0.4, 0.16, BRONZE); f.block(metal, Math.max(0, j * s - 0.09), Math.min(w, j * s + 0.09), 0.5, 7, 0.14, 0.18, shade(BRONZE, 1.3)) }
      for (const v of [0.5, 3.5, 3.75, 6.9]) f.block(metal, 0, w, v, v + 0.12, -0.35, 0.06, shade(BRONZE, 0.7))
      f.block(out.get("slabbed"), 0, w, 6.95, 10.8, 0, 0.75, PALE); f.block(out.get("slabbed"), 0, w, 10.8, 11.0, 0, 0.82, shade(PALE, 0.86))
    } else {
      f.rect(out.get("slabbed"), 0, w, 0.5, 10.8, 0, w < 5 ? shade(PALE, i % 2 ? 0.97 : 0.9) : PALE); f.block(out.get("slabbed"), 0, w, 10.8, 11, 0, 0.12, shade(PALE, 0.86))
      if (w > 20) for (let u = 5; u + 2.4 < w; u += 6.2) for (const v of [1.4, 5.4]) { f.rect(out.get("window"), u, u + 2.4, v, v + 1.9, 0.015, [0.2, 0.2, 0.2]); f.block(out.get("metal"), u - 0.06, u + 2.46, v - 0.08, v, 0, 0.1, BRONZE) }
    }
    if (i === 26) {
      // Entrance: doors under a balcony of stone, letters, the hexagonal sign.
      const c = w / 2, s = out.get("slabbed"); f.block(s, c - 4.6, c + 4.6, 3.5, 5, 0, 2.6, PALE); f.rect(out.get("letters"), c - 3.3, c + 3.3, 3.62, 3.62 + 1.25, 2.62, [1, 1, 1], art.poster?.uv)
      for (const u of [-4.4, 4.1]) f.block(s, c + u, c + u + 0.3, 0, 3.5, 2.1, 2.5, shade(PALE, 0.9)); for (let u = -3.6; u < 3.6; u += 1.2) { f.rect(out.get("window"), c + u + 0.05, c + u + 1.15, 0.35, 2.7, 0.03, [0.3, 0.24, 0.18]); f.block(out.get("metal"), c + u - 0.03, c + u + 0.05, 0.3, 2.8, 0.02, 0.1, BRONZE); f.block(out.get("metal"), c + u + 0.98, c + u + 1.02, 1, 1.7, 0.08, 0.12, WHITE) }
      for (const [v, d] of [[0.14, 3.9], [0.28, 3.4], [0.42, 2.9]]) f.block(out.get("slabbed"), c - 5.6, c + 5.6, v - 0.14, v, 0, d, shade(PALE, 0.82))
      if (art.theatre) for (let k = 0; k < 3; k++) f.rect(out.get("letters"), 0.6, w - 0.6, 8.35, 8.35 + (w - 1.2) * art.theatre.k, 0.88 - k * 0.04, [1, 1, 1], art.theatre.uv)
    }
    if (i === 29) { if (art.theatre) for (let k = 0; k < 3; k++) f.rect(out.get("letters"), 7, 21, 8.3, 8.3 + 14 * art.theatre.k, 0.88 - k * 0.04, [1, 1, 1], art.theatre.uv); if (art.poster) { f.block(out.get("metal"), 33.8, 42.2, 7.3, 10.5, 0.75, 0.84, BROWN); f.rect(out.get("letters"), 34, 42, 7.4, 10.4, 0.86, [1, 1, 1], art.poster.uv) } }
    if (i === 24 && art.hex) for (let k = 0; k < 3; k++) f.rect(out.get("letters"), 3, 6.4, 4.2, 4.2 + 3.4 * art.hex.k, 1.0 - k * 0.05, [1, 1, 1], art.hex.uv)
    // Saw-tooth ribs of the long rear walls.
    if (w > 25 && depth >= 30) for (let u = 1; u < w - 0.6; u += 1.1) f.prism(out.get("slabbed"), [[u, 7], [u + 0.5, 7], [u + 0.5, 10.7], [u, 10.7]], 0, 0.3, PALE)
  })
  const top = (points, y, col, mat = "sheet") => { for (const t of triangulate(points, [])) out.at(...t[0]).get(mat).tri(...t.map((p) => [p[0], typeof y === "function" ? y(p) : y, p[1]]), [0, 1, 0], t.map((p) => [p[0] / 2, p[1] / 2]), col) }
  const upright = (points, y0, y1, col, ribs) => points.forEach((p, i) => { const q = points[(i + 1) % points.length], f = new Frame(p, q), m = f.p(f.w / 2, 0); out.at(m[0], m[2]); const a = typeof y1 === "function" ? y1(p) : y1, c = typeof y1 === "function" ? y1(q) : y1; out.get("slabbed").quad(f.p(0, y0), f.p(f.w, y0), f.p(f.w, c), f.p(0, a), col, [[0, y0], [f.w, y0], [f.w, c], [0, a]]); if (ribs) for (let u = 0.6; u < f.w - 0.4; u += 1.05) { const h = a + (c - a) * (u / f.w); f.block(out.get("slabbed"), u, u + 0.42, y0 + 0.3, h - 0.35, 0, 0.3, shade(col, 1.04)) } f.block(out.get("sheet"), 0, f.w, Math.min(a, c) - 0.02, Math.min(a, c) + 0.16, -0.2, 0.1, WHITE) })
  const ccw = (p) => { let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] }); return s < 0 ? p : p.slice().reverse() }
  top(ring, 10.8, ROOF)
  const second = ccw([[47, -32.4], [72.2, -18], [71.4, -10.1], [73, 15.4], [48.6, 29.3], [34.4, 22], [34.4, -25.2]].map((p) => D(...p))); upright(second, 10.8, 17.4, PALE, true); top(second, 17.4, ROOF)
  // The stage tower: a dark plane that climbs from the foyer to its white-edged ridge, folded at the end.
  const rise = (d) => 11.4 + (Math.max(12, Math.min(52, d)) - 12) * 0.46, deep = (p) => (p[0] - M[0]) * N[0] + (p[1] - M[1]) * N[1], tower = ccw([[12, -11], [11.8, 9.2], [34.9, 21.9], [52, 15.6], [52, -14.2], [34.2, -18.6]].map((p) => D(...p)))
  upright(tower, 10.8, (p) => rise(deep(p)), shade(PALE, 0.98), false)
  { const y = (p) => rise(deep(p)) + 0.05, s = out.at(...D(32, 0)).get("sheet"); for (const t of triangulate(tower, [])) { const q = t.map((p) => [p[0], y(p), p[1]]); s.tri(...q, [-0.418 * N[0], 0.908, -0.418 * N[1]], t.map((p) => [p[0] / 2, p[1] / 2]), ROOF) } }
  const back = ccw([[52, 15.6], [60.7, 7.4], [59.5, -11.8], [52, -14.2]].map((p) => D(...p))); upright(back, 17.4, 23, PALE, true); top(back, 23, ROOF)
  void stone
}

// Things that stand on the square.
export function square(out, world) {
  const pave = out.at(345, 560).get("sheet"), line = [0.88, 0.87, 0.83], wall = out.get("slabbed"), path = (P, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = Math.min(P.length - 2, Math.floor(t * (P.length - 1))), u = t * (P.length - 1) - k, q = (j) => P[Math.max(0, Math.min(P.length - 1, j))]; return [0, 1].map((a) => 0.5 * (2 * q(k)[a] + (q(k + 1)[a] - q(k - 1)[a]) * u + (2 * q(k - 1)[a] - 5 * q(k)[a] + 4 * q(k + 1)[a] - q(k + 2)[a]) * u * u + (3 * q(k)[a] - q(k - 1)[a] - 3 * q(k + 1)[a] + q(k + 2)[a]) * u * u * u)) })
  // Light bands divide the paving into large squares, one runs in a wide curve.
  const inlay = (a, b, w) => { const f = new Frame(a, b), q = [f.p(0, 0.024, -w), f.p(f.w, 0.024, -w), f.p(f.w, 0.024, w), f.p(0, 0.024, w)]; pave.quad(...q.reverse(), line, null, [0, 1, 0]) }
  for (let i = 0; i <= 10; i++) { const a = [340.5 + i * 3.9, 541.5 - i * 2.0], b = [a[0] + 17.2 - i * 0.25, a[1] + 33 - i * 2.6]; inlay(a, b, 0.07) }
  for (let i = 0; i <= 8; i++) { const a = [340.8 + i * 2.05, 542.5 + i * 3.95], l = 41 - i * 3.2; inlay(a, [a[0] + l * 0.89, a[1] - l * 0.456], 0.07) }
  { const p = path([[349, 572], [351, 556], [350, 545], [354, 541], [362, 549], [372, 556], [381, 555]], 40); for (let i = 0; i < p.length - 1; i++) inlay(p[i], p[i + 1], 0.16) }
  // Curved pergola: two rows of posts, beams above, creepers.
  const inner = path([[331.5, 541], [336.5, 551], [340.8, 562], [344.6, 574], [349, 586]], 22), metal = out.get("metal"), white = [0.88, 0.87, 0.84]
  inner.forEach((p, i) => {
    const q = inner[Math.min(inner.length - 1, i + 1)], o = i < inner.length - 1 ? p : inner[i - 1], t = i < inner.length - 1 ? q : p, l = Math.hypot(t[0] - o[0], t[1] - o[1]) || 1, n = [(t[1] - o[1]) / l, -(t[0] - o[0]) / l], r = [p[0] + n[0] * 2.6, p[1] + n[1] * 2.6], ext = (k) => [p[0] + n[0] * k, 3.02, p[1] + n[1] * k]; out.at(...p)
    if (i % 2 === 0) for (const c of [p, r]) { out.get("slabbed").lathe(c[0], 0, c[1], [[0.24, 0], [0.24, 0.1], [0.17, 0.14], [0.17, 2.78], [0.24, 2.84]], 14, white); world?.addCircle(c[0], c[1], 0.22) }
    const s = out.get("wood"), W = [0.5, 0.36, 0.23]; s.slat(ext(-0.5), ext(3.1), [0, 0.2, 0], [(t[0] - o[0]) / l * 0.09, 0, (t[1] - o[1]) / l * 0.09], W)
    if (i < inner.length - 1) { for (const k of [0, 2.6]) { const a = [p[0] + n[0] * k, 2.9, p[1] + n[1] * k], m = [(inner[Math.min(i + 2, inner.length - 1)][1] - q[1]), -(inner[Math.min(i + 2, inner.length - 1)][0] - q[0])], e = Math.hypot(...m) || 1, b = i < inner.length - 2 ? [q[0] + (m[0] / e) * k, 2.9, q[1] + (m[1] / e) * k] : [q[0] + n[0] * k, 2.9, q[1] + n[1] * k]; out.get("slabbed").slat(a, b, [0, 0.16, 0], [n[0] * 0.24, 0, n[1] * 0.24], white) } }
  })
  // Curved travertine wall with lamps round the planted bed.
  const curve = path([[352, 586], [351.5, 579], [357, 573.5], [363, 573.5], [367.5, 578], [371.5, 577], [370, 569.5], [373.5, 563.5], [380, 562], [386.5, 556], [389, 549.5]], 60)
  for (let i = 0; i < curve.length - 1; i++) { const a = curve[i], b = curve[i + 1], f = new Frame(a, b), g = new Frame(b, a), m = f.p(f.w / 2, 0); out.at(m[0], m[2]); for (const e of [f, g]) e.rect(out.get("slabbed"), 0, e.w, 0, 0.72, 0.17, PALE); f.block(out.get("slabbed"), 0, f.w, 0.72, 0.82, -0.25, 0.25, shade(PALE, 1.05)); world?.addCircle(m[0], m[2], 0.3); if (i % 12 === 6) { metal.lathe(m[0], 0.82, m[2], [[0.07, 0], [0.04, 0.05], [0.04, 2.3]], 8, [0.2, 0.2, 0.2]); out.get("lamp").lathe(m[0], 3.1, m[2], [[0.03, 0], [0.19, 0.1], [0.22, 0.24], [0.15, 0.4], [0, 0.44]], 14, [1, 0.97, 0.9]) } }
  // Round pavilion with a roof of glass at the hotel.
  { const c = [346, 530.5], R = 7.6, m = out.at(...c).get("sheet"), g = out.get("window"), from = 0.15, to = Math.PI + 0.75, k = 16, at = (j, r) => { const a = from + ((to - from) * j) / k - 0.25; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] }
    for (let j = 0; j < k; j++) { const a = at(j, R), b = at(j + 1, R), i0 = at(j, 1.4), i1 = at(j + 1, 1.4), f = new Frame(b, a); f.rect(g, 0.05, f.w - 0.05, 0.4, 3, 0, [0.4, 0.46, 0.48]); f.rect(out.get("slabbed"), 0, f.w, 0, 0.4, 0.05, PALE); f.block(m, 0, 0.09, 0, 3.05, -0.06, 0.07, white); f.block(m, 0, f.w, 3, 3.3, -0.1, 0.22, white); const roof = [[a[0], 3.3, a[1]], [b[0], 3.3, b[1]], [i1[0], 4.7, i1[1]], [i0[0], 4.7, i0[1]]]; g.quad(...roof.slice().reverse(), [0.36, 0.55, 0.62]); m.bar([a[0], 3.33, a[1]], [i0[0], 4.73, i0[1]], 0.05, 0.05, 6, white); world?.addCircle((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1.1) } }
  // The fountain "Lekno": a low round basin with water-lily leaves of steel.
  { const [x, z] = [322.1, 578.9], s = out.at(x, z).get("slabbed"); s.lathe(x, 0, z, [[2.2, 0], [2.2, 0.42], [1.85, 0.42], [1.85, 0.2]], 36, PALE); out.get("sheet").lathe(x, 0.24, z, [[1.86, 0], [0, 0.001]], 36, [0.28, 0.36, 0.38]); for (let i = 0; i < 7; i++) { const a = i * 0.9, r = i ? 1.05 : 0, h = i ? 0.42 + (i % 3) * 0.16 : 1.05, p = [x + Math.cos(a) * r, z + Math.sin(a) * r]; metal.bar([p[0], 0.2, p[1]], [p[0], h, p[1]], 0.03, 0.03, 7, [0.6, 0.62, 0.62]); metal.lathe(p[0], h, p[1], [[0.02, 0], [i ? 0.36 : 0.5, 0.07], [i ? 0.4 : 0.56, 0.12], [i ? 0.35 : 0.5, 0.1], [0.02, 0.03]], 20, [0.62, 0.66, 0.62]) } world?.addCircle(x, z, 2.3) }
  // Bicycle stands and a bin.
  for (const [x, z] of [[323, 575.8], [325.1, 579.4], [327.1, 583.5]]) for (let i = 0; i < 3; i++) { const p = [x + i * 0.45, z + i * 0.8]; out.at(...p); metal.bar([p[0] - 0.35, 0, p[1] + 0.18], [p[0] - 0.35, 0.8, p[1] + 0.18], 0.025, 0.025, 7, [0.55, 0.56, 0.57]); metal.bar([p[0] - 0.35, 0.8, p[1] + 0.18], [p[0] + 0.35, 0.8, p[1] - 0.18], 0.025, 0.025, 7, [0.55, 0.56, 0.57]); metal.bar([p[0] + 0.35, 0.8, p[1] - 0.18], [p[0] + 0.35, 0, p[1] - 0.18], 0.025, 0.025, 7, [0.55, 0.56, 0.57]); world?.addCircle(p[0], p[1], 0.3) }
}
