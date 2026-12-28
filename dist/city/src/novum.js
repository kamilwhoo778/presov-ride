// NOVUM: the shopping centre with its passage on two floors. Shops stand where the map has them. Everything inside is
// measured along the passage: s metres from the main entrance in the east, o to its north side.
import { Room, LitCollector } from "./rooms.js"
import { Frame, shade, glazing, rgb } from "./facade.js"
import { inside, triangulate, random } from "./geometry.js"

export const UP = 5.4
const AXIS = [[314.0, 581.7], [288, 588], [167, 625.5], [118.9, 626.7]], HALF = 6.5, CEIL = [4.4, 9.6], SKY = 12.2, H = 13
const SEG = AXIS.slice(1).map((b, i) => { const a = AXIS[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, l, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] } })
const TURN = AXIS.map((_, i) => { const p = SEG[Math.max(0, i - 1)].u, q = SEG[Math.min(SEG.length - 1, i)].u, n = [-(p[1] + q[1]), p[0] + q[0]], k = 2 / (n[0] * n[0] + n[1] * n[1]); return [n[0] * k, n[1] * k] })
const LONG = SEG.reduce((s, g) => s + g.l, 0), BENDS = [SEG[0].l, SEG[0].l + SEG[1].l]
export const at = (s, o) => { let i = 0, d = s; while (i < SEG.length - 1 && d > SEG[i].l) d -= SEG[i++].l; const g = SEG[i], t = Math.max(0, Math.min(1, d / g.l)), n = [0, 1].map((k) => TURN[i][k] * (1 - t) + TURN[i + 1][k] * t); return [g.a[0] + g.u[0] * d + n[0] * o, g.a[1] + g.u[1] * d + n[1] * o] }
const find = (x, z) => { let best = null, s0 = 0; for (const g of SEG) { const d = Math.max(0, Math.min(g.l, (x - g.a[0]) * g.u[0] + (z - g.a[1]) * g.u[1])), px = g.a[0] + g.u[0] * d, pz = g.a[1] + g.u[1] * d, e = Math.hypot(x - px, z - pz); if (!best || e < best.e) best = { e, s: s0 + d, o: ((x - px) * -g.u[1] + (z - pz) * g.u[0] >= 0 ? 1 : -1) * e }; s0 += g.l } return best }
const cuts = (s0, s1, step = 6) => { const n = Math.max(1, Math.ceil((s1 - s0) / step)), l = Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n); for (const b of BENDS) if (b > s0 + 0.05 && b < s1 - 0.05) l.push(b); return l.sort((a, b) => a - b) }
const band = (s0, s1, o0, o1) => { const c = cuts(s0, s1); return [...c.map((s) => at(s, o0)), ...c.slice().reverse().map((s) => at(s, o1))] }

const VOIDS = [[47.2, 59.45, 1.3], [64, 88, 3], [127.9, 140.2, 1.3], [150, 172, 3]], SKIES = [[9, 43, 5], [146, 178, 5]]
const STAIRS = [[48, 59.5], [139.5, 128]] // bottom, top
const FOOD = /restaurant|fast_food|cafe|coffee|pastry|bakery|confection|ice/
const COLUMNS = []; for (let s = 9; s < LONG - 6; s += 11.6) for (const o of [-5, 5]) COLUMNS.push([s, o])

// Which shop has which stretch of the passage: order and places from the map, widths so that all of them fit.
export function tenants(list, shell) {
  const rows = [[[], []], [[], []]]
  for (const [name, kind, x, z, level] of list) {
    const p = find(x, z), side = p.o >= 0 ? 1 : 0; if (Math.abs(p.o) < 1.5 && level === null) continue
    let l = level === null ? (/restaurant|fast_food/.test(kind) && p.s < 75 ? 1 : null) : level > 0 ? 1 : 0
    if (l === null) { const load = (k) => rows[k][side].filter((q) => Math.abs(q.s - p.s) < 6).length; l = load(0) <= load(1) ? 0 : 1 }
    rows[l][side].push({ name, kind, s: Math.max(3, Math.min(LONG - 3, p.s)) })
  }
  const out = []
  rows.forEach((pair, level) => pair.forEach((row, side) => {
    row.sort((a, b) => a.s - b.s); const n = row.length, e = [Math.max(level ? 1 : 4, row[0].s - 6), ...row.slice(1).map((q, i) => (q.s + row[i].s) / 2), Math.min(LONG - 1.5, row[n - 1].s + 6)]
    for (let k = 0; k < 400; k++) for (let i = 0; i < n; i++) { const lack = 5.4 - (e[i + 1] - e[i]); if (lack > 0) { e[i] = Math.max(level ? 1 : 4, e[i] - lack * 0.25); e[i + 1] = Math.min(LONG - 1.5, e[i + 1] + lack * 0.25) } }
    row.forEach((q, i) => {
      const mid = (e[i] + e[i + 1]) / 2, w = Math.min(15, e[i + 1] - e[i]), s0 = mid - w / 2, s1 = mid + w / 2, g = side ? 1 : -1; let depth = 8.5
      while (depth > 1.5 && ![s0, mid, s1].every((s) => { const p = at(s, g * (HALF + depth + 0.7)); return inside(shell, p[0], p[1]) })) depth -= 0.5
      if (w > 3 && depth > 1.5) out.push({ ...q, level, side: g, s0, s1, depth: Math.min(depth, 5 + w * 0.35) })
    })
  }))
  return out
}
export const doorOf = (t) => { const w = t.s1 - t.s0, d = Math.min(3.4, w * 0.42), c = (t.s0 + t.s1) / 2 + (FOOD.test(t.kind) ? 0 : (w - d) * 0.18); return [c - d / 2, c + d / 2] }
// Furniture of a shop as boxes in its own frame: a across the front 0..w, b depth 0..depth, height, what it is.
function fixtures(t) {
  const w = t.s1 - t.s0 - 0.4, d = t.depth, list = [], add = (a0, b0, a1, b1, h, what) => { if (a1 - a0 > 0.2 && b1 - b0 > 0.1) list.push({ a0, b0, a1, b1, h, what }) }, [g0, g1] = doorOf(t).map((s) => s - t.s0 - 0.2), k = t.kind
  if (FOOD.test(k)) { const c = Math.min(2, d * 0.45); add(0.2, c, w - 0.2, c + 0.7, 1.12, "bar"); add(0.2, d - 0.5, w - 0.2, d - 0.05, 2.1, "back"); return list }
  add(0.05, d - 0.45, w - 0.05, d - 0.02, 2.4, "wall")
  if (/clothes|shoes|sports|outdoor|bag|games|fitness|variety|houseware|bed|furniture|household/.test(k)) {
    add(0.02, 1.2, 0.5, d - 0.7, 2.2, "wall"); add(w - 0.5, 1.2, w - 0.02, d - 0.7, 2.2, "wall")
    for (let b = 1.7; b < d - 1.7; b += 1.75) for (let a = 1.3; a < w - 1.7; a += 2.3) if (!(a < g1 - 0.2 && a + 1.2 > g0 + 0.2 && b < 2.4)) add(a, b, a + 1.2, b + 0.5, 1.35, /shoes|bag|houseware|bed|variety/.test(k) ? "table" : "rail")
    add(w - 2.1, d - 1.25, w - 0.7, d - 0.7, 1.05, "desk")
  } else if (/bank|office|travel|bookmaker|clinic|dentist|hairdresser|beauty|laundry/.test(k)) { for (let a = 0.7; a < w - 1.6; a += 2.4) add(a, d * 0.55, a + 1.5, d * 0.55 + 0.7, 0.95, "desk") }
  else if (/jewel|optician|mobile|electronics|telecom|cosmetics|perfumery|watches/.test(k)) { add(0.02, 1, 0.4, d - 0.6, 2.2, "wall"); add(w - 0.4, 1, w - 0.02, d - 0.6, 2.2, "wall"); for (let a = 1.1; a < w - 1.4; a += 2.1) if (!(a < g1 && a + 1.1 > g0)) add(a, 1.5, a + 1.1, 2.1, 1.0, "case"); add(w * 0.3, d - 1.4, w * 0.7, d - 0.9, 1.05, "desk") }
  else { for (let a = 1.2; a < w - 1.6; a += 2.1) add(a, 1.9, a + 0.85, d - 1.4, 1.7, "shelf"); add(0.02, 1, 0.4, d - 0.6, 2.2, "wall"); add(w - 1.7, 0.9, w - 0.5, 1.45, 1.05, "desk") }
  return list.filter((q) => !(q.b0 < 1.6 && q.what !== "wall" && q.a0 < g1 && q.a1 > g0))
}
const cell = (t, a, b) => at(t.s0 + 0.2 + a, t.side * (HALF + b))
// Tables of the food court [s, o] with chairs on both sides; planters, sofas, desks in the passage [s0, s1, o0, o1, level, kind].
const TABLES = []; for (let s = 11; s < 44; s += 2.55) for (const o of [-2.9, -0.2, 2.5]) if (!(Math.abs(o) < 1 && s > 40)) TABLES.push([s, o])
const THINGS = [
  [12, 41.5, -4.35, -3.95, 1, "hedge"], [12, 41.5, 3.75, 4.15, 1, "hedge"],
  [9.5, 13, -1.1, 1.1, 0, "info"], [18, 21.4, -1.2, 1.2, 0, "island"], [26, 29.4, -1.2, 1.2, 0, "sofa"], [35, 38.4, -1.2, 1.2, 0, "island"], [42, 43.1, -0.4, 0.4, 0, "kiosk"],
  [68, 71.4, -1.2, 1.2, 0, "sofa"], [76, 79.4, -1.2, 1.2, 0, "island"], [83, 86.4, -1.2, 1.2, 0, "sofa"], [97, 100.4, -1.2, 1.2, 0, "island"], [108, 111, -1.1, 1.1, 0, "stand"], [118, 121.4, -1.2, 1.2, 0, "sofa"],
  [153, 156.4, -1.2, 1.2, 0, "island"], [161, 164.4, -1.2, 1.2, 0, "sofa"], [168, 171.4, -1.2, 1.2, 0, "island"], [184, 187, -1.1, 1.1, 0, "stand"],
  [95, 98.4, -1.2, 1.2, 1, "sofa"], [106, 109.4, -1.2, 1.2, 1, "island"], [116, 119.4, -1.2, 1.2, 1, "sofa"], [178, 181.4, -1.2, 1.2, 1, "island"], [188, 191.4, -1.2, 1.2, 1, "sofa"],
]
const DOOR = { u0: 20.2, u1: 25.6, h: 3.3 } // main entrance on the east front, measured along that wall

export function plan(shell, list) {
  const all = tenants(list, shell), plus = [[], []], minus = [[], []], walls = [[], []], e = new Frame(shell[15], shell[16]), q = (u, d) => { const p = e.p(u, 0, d); return [p[0], p[2]] }
  for (const l of [0, 1]) plus[l].push(band(0, LONG, HALF, -HALF))
  plus[0].push([q(DOOR.u0 + 2.75, -3.4), q(DOOR.u1 - 0.15, -3.4), q(DOOR.u1 - 0.15, 0.9), q(DOOR.u0 + 2.75, 0.9)])
  const w = new Frame(shell[1], shell[2]), wc = [118.9, 626.7], wu = (wc[0] - w.a[0]) * w.u[0] + (wc[1] - w.a[1]) * w.u[1], r = (u, d) => { const p = w.p(u, 0, d); return [p[0], p[2]] }
  plus[0].push([r(wu - 1.5, -1.8), r(wu + 1.5, -1.8), r(wu + 1.5, 0.9), r(wu - 1.5, 0.9)])
  for (const t of all) {
    const [g0, g1] = doorOf(t), s = t.side, a = t.s0 + 0.2, b = t.s1 - 0.2
    plus[t.level].push(band(a, b, s * (HALF - 0.1), s * (HALF + t.depth)))
    walls[t.level].push(band(t.s0, g0, s * (HALF - 0.06), s * (HALF + 0.06)), band(g1, t.s1, s * (HALF - 0.06), s * (HALF + 0.06)))
    for (const f of fixtures(t)) minus[t.level].push([cell(t, f.a0, f.b0), cell(t, f.a1, f.b0), cell(t, f.a1, f.b1), cell(t, f.a0, f.b1)])
  }
  for (const [a, b, o] of VOIDS) minus[1].push(band(a, b, -o, o))
  for (const [a, b, c, d, l] of THINGS) minus[l].push(band(a, b, c, d))
  for (const [s, o] of TABLES) minus[1].push(band(s - 0.36, s + 0.36, o - 0.4, o + 0.4))
  const posts = COLUMNS.map(([s, o]) => [...at(s, o), 0.4]), ramps = STAIRS.flatMap(([a, b]) => [[-0.62, 0.5], [0.62, -0.5]].map(([o, drive]) => ({ a: at(a, o), b: at(b, o), w: 1.05, y0: 0.02, y1: UP, from: 0, to: 1, drive, flat: 0.9 })))
  const room = new Room({ id: "novum", shell, echo: 0.6, ramps, floors: [{ y: 0.02, plus: plus[0], minus: minus[0], walls: walls[0], posts, ceiling: CEIL[0], tall: VOIDS.map(([a, b, o]) => band(a, b, -o, o)) }, { y: UP, plus: plus[1], minus: minus[1], walls: walls[1], posts, ceiling: CEIL[1], tall: SKIES.map(([a, b, o]) => band(a, b, -o, o)) }] })
  room.veil = { a: q(DOOR.u0, -3.35), b: q(DOOR.u1, -3.35), y0: 0, y1: DOOR.h, tone: [0.42, 0.4, 0.37] }; room.eye = 0.95; room.glow = [0.62, 0.61, 0.6, 1]; room.tone = "mall"; room.crowd = 30; room.tenants = all; room.nodes = []; room.benches = []
  for (let s = 5; s < LONG - 3; s += 4.6) for (const o of [-3.9, 3.9, 0]) for (const l of [0, 1]) { const p = at(s, o); if (room.has(p[0], p[1], l) && !room.ramp(p[0], p[1], l) && [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([x, z]) => room.has(p[0] + x, p[1] + z, l))) room.nodes.push([p[0], p[1], l]) }
  // Seats face each other across the tables and look out from the sofas.
  const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1])
  TABLES.forEach(([s, o], i) => { if (i % 2) return; const c = at(s, o); for (const d of [-0.78, 0.78]) { const p = at(s + d, o); room.benches.push({ x: p[0], y: UP, z: p[1], yaw: yawTo(p, c), level: 1, single: true }) } })
  for (const [a, b, , o, l, k] of THINGS) if (k === "sofa" || k === "island") for (const d of [-1, 1]) { const p = at((a + b) / 2, d * (o - 0.28)), t = at((a + b) / 2, d * (o + 2)); room.benches.push({ x: p[0], y: l ? UP : 0.02, z: p[1], yaw: yawTo(p, t), level: l }) }
  return room
}
const LOOK = { "McDonald's": ["#26241f", "#ffc72c"], "McCafé": ["#3a2a1f", "#e8d9b8"], Starbucks: ["#0b3d2e", "#ffffff"], Mango: ["#f4f3f0", "#111111"], "H&M": ["#ffffff", "#d3141d"], Douglas: ["#0f3d3a", "#ffffff"], Sinsay: ["#ffffff", "#141414"], CCC: ["#f58220", "#ffffff"], dm: ["#ffffff", "#c8102e"], Deichmann: ["#0b7a3b", "#ffffff"], "A3 SPORT": ["#111111", "#ffffff"], Humanic: ["#ffffff", "#d6002a"], Telekom: ["#e20074", "#ffffff"], Orange: ["#111111", "#ff7900"], Pepco: ["#0052a3", "#ffffff"], Tchibo: ["#0d2b52", "#f1c40f"], "Yves Rocher": ["#e8efe2", "#1d5a33"], Intersport: ["#ffffff", "#0a4ea2"], "New Yorker": ["#111111", "#ffffff"], Bershka: ["#ffffff", "#111111"], Pandora: ["#f6dfe2", "#222222"], Smyk: ["#ffffff", "#e2231a"], "Slovenská sporiteľňa": ["#ffffff", "#1660a8"], "Tatra banka": ["#123a6b", "#ffffff"], "Cinemax": ["#1c1c22", "#e8392c"], "Regatta Great Outdoors": ["#1a2c4e", "#ffffff"], "Pet Center": ["#e6f0da", "#3c7a1e"], Benu: ["#ffffff", "#d3202f"], Action: ["#0061a8", "#ffffff"], "PLANEO Elektro": ["#e2001a", "#ffffff"], "Tommy Hilfiger": ["#12203f", "#ffffff"], "Calzedonia": ["#ffffff", "#1d4c8f"], "FaxCopy": ["#f7c600", "#1a1a1a"], ORION: ["#d11f2c", "#ffffff"], "Pho Yo": ["#c0392b", "#ffffff"] }
const PAGE = 1024, CW = 204, CH = 38
export function boards(all, k = 1) {
  const c = document.createElement("canvas"); c.width = c.height = PAGE * k; const g = c.getContext("2d"), uv = {}; g.scale(k, k); g.fillStyle = "#222"; g.fillRect(0, 0, PAGE, PAGE); g.textAlign = "center"; g.textBaseline = "middle"
  const names = ["novum · Informácie", "Food court  ↑", "Východ  Hlavná", ...new Set(all.map((t) => t.name))].slice(0, 130)
  names.forEach((n, i) => {
    const x = (i % 5) * CW, y = Math.floor(i / 5) * CH, h = [...n].reduce((s, q) => (s * 31 + q.charCodeAt(0)) % 997, 7), [bg, fg] = LOOK[n] || [["#1c1c1e", "#ffffff"], ["#f2f0ec", "#1a1a1a"], ["#2a3238", "#f0e6d2"], ["#ffffff", "#7a1f2b"], ["#23302a", "#eadfc4"], ["#ede6da", "#3a2a1e"]][h % 6]
    g.fillStyle = bg; g.fillRect(x, y, CW, CH); g.fillStyle = fg; let s = 23; const face = ["Helvetica,Arial,sans-serif", "Georgia,serif", "'Trebuchet MS',Verdana,sans-serif"][LOOK[n] ? 0 : h % 3]; do g.font = `${LOOK[n] || h % 2 ? 700 : 400} ${s--}px ${face}`; while (g.measureText(n).width > CW - 18 && s > 8); g.fillText(n, x + CW / 2, y + CH / 2 + 1)
    uv[n] = { uv: [[x / PAGE, 1 - (y + CH) / PAGE], [(x + CW) / PAGE, 1 - (y + CH) / PAGE], [(x + CW) / PAGE, 1 - y / PAGE], [x / PAGE, 1 - y / PAGE]], bg: rgb(bg) }
  })
  return { canvas: c, uv }
}
const WHITE = [0.88, 0.88, 0.86], GREY = [0.72, 0.72, 0.7], DARK = [0.13, 0.13, 0.135], OAK = [0.68, 0.48, 0.3], LEAF = [0.16, 0.3, 0.1], woody = (mat, c) => (mat === "m-flat" && c[0] > 0.25 && c[0] > c[2] * 1.7 ? "m-oak" : mat)
export function build(all, uv, lite = false) {
  const light = (p, n) => { const low = p[1] < UP - 0.2 ? p[1] / CEIL[0] : (p[1] - UP) / CEIL[0], e = n[1] > 0.5 ? 0.74 : n[1] < -0.5 ? 0.8 : 0.5 + 0.22 * Math.max(0, Math.min(1, low)) + 0.07 * n[0], q = find(p[0], p[2]); let k = e * (1 - 0.3 * Math.max(0, Math.min(1, (Math.abs(q.o) - HALF - 1) / 6))); if (p[1] > UP - 0.2) for (const [a, b] of SKIES) { const d = Math.max(0, a - q.s, q.s - b); k += 0.42 * Math.exp(-d * 0.2) * (n[1] > 0.3 ? 1.2 : 0.6) } else for (const [a, b] of VOIDS) { const d = Math.max(0, a - q.s, q.s - b); if (b - a > 15) k += 0.16 * Math.exp(-d * 0.25) } if (n[1] > 0.5 && Math.abs(q.o) > HALF - 0.7 && Math.abs(q.o) < HALF) k *= 0.86; return [k, k * 0.985, k * 0.95] }
  // Things standing on the floor darken it around them; shop fronts throw their light out on the tiles.
  const solid = [0, 1].map((l) => [...THINGS.filter((q) => q[4] === l).map(([a, b, c, d]) => [a, b, c, d, 0.6]), ...COLUMNS.map(([s, o]) => [s - 0.3, s + 0.3, o - 0.3, o + 0.3, 0.45]), ...(l ? TABLES.map(([s, o]) => [s - 0.8, s + 0.8, o - 0.3, o + 0.3, 0.3]) : STAIRS.map(([a, b]) => [Math.min(a, b) - 0.4, Math.max(a, b), -1.2, 1.2, 0.75]))])
  const lit = (p, n) => {
    const e = light(p, n), l = p[1] > UP - 0.3 ? 1 : 0, y = p[1] - (l ? UP : 0), q = find(p[0], p[2]), a = Math.abs(q.o); let k = 1
    if (n[1] > 0.5 && y < 0.1) { for (const [s0, s1, o0, o1, dark] of solid[l]) { const x = Math.max(s0 - q.s, 0, q.s - s1), z = Math.max(o0 - q.o, 0, q.o - o1); if (x < 2.5 && z < 2.5) k *= 1 - dark * Math.exp(-Math.hypot(x, z) * 2.2) } if (a < HALF) k *= 0.9 + 0.22 * Math.exp(-Math.abs(a - 5.2) * 0.9) + 0.12 * Math.exp(-(q.o ** 2) * 0.5) }
    else if (n[1] < -0.5) k *= a < HALF ? 0.8 : 0.72
    else { k *= 0.72 + 0.4 * Math.min(1, y / 1.1); if (a < HALF + 0.2) k *= y > 3 ? 0.78 : 0.95 }
    // Shops: warm spots on the goods, the back wall brightest.
    if (a > HALF + 0.1) { const w = 1.28 + 0.12 * Math.sin(q.s * 1.9); return [e[0] * k * w * 1.06, e[1] * k * w * 0.98, e[2] * k * w * 0.86] }
    return [e[0] * k, e[1] * k, e[2] * k]
  }
  const out = new LitCollector(lit, 3), r = random(82), rail = (s0, s1, o, y, f) => { const c = cuts(s0, s1, 3); for (let i = 0; i < c.length - 1; i++) f(at(c[i], o), at(c[i + 1], o), c[i], c[i + 1], y) }
  const here = (s, o) => { const p = at(s, o); return out.at(p[0], p[1], 40) }
  // Horizontal faces between two distances from the middle.
  const flat = (mat, s0, s1, o0, o1, y, col, up = true) => { const fine = up && Math.abs(o0) <= HALF && Math.abs(o1) <= HALF && Math.abs(o1 - o0) > 0.5, c = cuts(s0, s1, fine ? (lite ? 1.7 : 0.75) : 4); const k = fine ? Math.ceil(Math.abs(o1 - o0) / (lite ? 1.7 : 0.8) - 0.01) : 1; if (k > 1) { for (let j = 0; j < k; j++) flat(mat, s0, s1, o0 + ((o1 - o0) * j) / k, o0 + ((o1 - o0) * (j + 1)) / k, y, col, up); return } for (let i = 0; i < c.length - 1; i++) { const q = [at(c[i], o0), at(c[i + 1], o0), at(c[i + 1], o1), at(c[i], o1)].map(([x, z]) => [x, y, z]), a = (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]); if (a > 0 === up) q.reverse(); here(c[i], o0).get(mat).quad(...q, col, [[c[i], o0], [c[i + 1], o0], [c[i + 1], o1], [c[i], o1]], [0, up ? 1 : -1, 0]) } }
  // A wall along the passage that looks towards the side given.
  const face = (s0, s1, o, look) => { const a = at(s0, o), b = at(s1, o), f = new Frame(a, b), t = at((s0 + s1) / 2, o + look), m = f.p(f.w / 2, 0); return (t[0] - m[0]) * f.n[0] + (t[1] - m[2]) * f.n[1] > 0 ? f : new Frame(b, a) }
  const box = (mat, s0, s1, o0, o1, y0, y1, col, top = col) => { const c = cuts(s0, s1, 60); for (let i = 0; i < c.length - 1; i++) { const [a, b] = [c[i], c[i + 1]], f = face(a, b, Math.max(o0, o1), 1), g = face(a, b, Math.min(o0, o1), -1), m = here(a, o0).get(woody(mat, col)); f.rect(m, 0, f.w, y0, y1, 0, col); g.rect(m, 0, g.w, y0, y1, 0, col); if (!i || i === c.length - 2) for (const [s, d] of [[a, -1], [b, 1]]) { if (s !== s0 && s !== s1) continue; const p = at(s, o0), q = at(s, o1), k = new Frame(p, q), z = at(s + d, (o0 + o1) / 2), n = k.p(k.w / 2, 0), e = (z[0] - n[0]) * k.n[0] + (z[1] - n[2]) * k.n[1] > 0 ? k : new Frame(q, p); e.rect(m, 0, e.w, y0, y1, 0, col) } flat(woody(mat, top), a, b, o0, o1, y1, top) } }
  const plant = (s, o, y, k, tree) => { const m = here(s, o).get("m-flat"), [x, z] = at(s, o); if (tree) { m.bar([x, y, z], [x + 0.12, y + 1.9 * k, z + 0.05], 0.045, 0.03, 6, [0.3, 0.22, 0.15]) } const n = tree ? (lite ? 90 : 300) : lite ? 22 : 60, leaf = out.get("m-leaf"); for (let i = 0; i < n; i++) {
      const a = r() * 6.28, b = r(), l = (tree ? 0.8 : 0.34) * k * Math.sqrt(r()), e = (tree ? 0.2 : 0.18) * k * (0.7 + r() * 0.6), t = a + (r() - 0.5) * 1.6, drop = tree ? -1 + r() * 1.5 : 0.3 + r() * 0.9, col = shade(LEAF, 0.55 + r() * 0.8)
      const c = [x + Math.cos(a) * l + (tree ? 0.12 : 0), y + (tree ? 1.7 + b * 1.25 * (1 - (l / (0.8 * k)) ** 2 * 0.55) : b * 0.4) * k, z + Math.sin(a) * l], d = [Math.cos(t), drop, Math.sin(t)], w = [-Math.sin(t) * e * 0.27, 0, Math.cos(t) * e * 0.27], P = (f, g, h) => [c[0] + d[0] * e * f + w[0] * g, c[1] + d[1] * e * (f - f * f * 0.45) + h * e, c[2] + d[2] * e * f + w[2] * g]
      const q0 = P(0, 0, 0), m1 = P(0.42, 0, -0.05), q1 = P(1, 0, 0); for (const g of [-1, 1]) leaf.quad(q0, P(0.32, g, 0.03), P(0.66, g * 0.8, 0.03), q1, shade(col, g > 0 ? 1.12 : 0.9)); void m1
    }
  }

  // Floors: large light tiles, a strip of oak in herringbone down the middle; ceilings with strips of light.
  const holes = (l) => (l ? VOIDS : []), lids = (l) => (l ? SKIES : VOIDS)
  const pieces = (list, wide) => { const o = [], marks = [0, ...list.flatMap(([a, b]) => [a, b]), LONG]; for (let i = 0; i < marks.length - 1; i++) { const h = list.find(([a]) => a === marks[i]); if (h) { o.push([marks[i], marks[i + 1], h[2], wide], [marks[i], marks[i + 1], -wide, -h[2]]) } else o.push([marks[i], marks[i + 1], -wide, wide]) } return o }
  for (const l of [0, 1]) {
    const y = l ? UP : 0.02
    for (const [a, b, c, d] of pieces(holes(l), HALF)) if (c < 0 && d > 0) { flat("m-tile", a, b, c, -1.7, y, WHITE); flat("m-parquet", a, b, -1.7, 1.7, y, OAK); flat("m-tile", a, b, 1.7, d, y, WHITE) } else flat("m-tile", a, b, c, d, y, WHITE)
    for (const [a, b, c, d] of pieces(lids(l), HALF)) flat("m-flat", a, b, c, d, CEIL[l], [0.9, 0.9, 0.89], false)
    for (const o of [-5.6, 5.6]) flat("glow-led", 1, LONG - 1, o - 0.06, o + 0.06, CEIL[l] - 0.012, WHITE, false)
    for (let s = 4; s < LONG - 4; s += 5.8) if (!lids(l).some(([a, b]) => s > a - 1.5 && s < b + 1.5)) for (const o of [-3.3, 0, 3.3]) { const c = at(s - 1.5, o - 0.8), d = at(s + 1.5, o + 0.8), e = new Frame(c, d), m = here(s, o).get("glow-led"), n = [e.n[0] * 0.055, e.n[1] * 0.055], yy = CEIL[l] - 0.012; m.quad([c[0] - n[0], yy, c[1] - n[1]], [d[0] - n[0], yy, d[1] - n[1]], [d[0] + n[0], yy, d[1] + n[1]], [c[0] + n[0], yy, c[1] + n[1]], WHITE, null, [0, -1, 0]); m.quad([c[0] + n[0], yy, c[1] + n[1]], [d[0] + n[0], yy, d[1] + n[1]], [d[0] - n[0], yy, d[1] - n[1]], [c[0] - n[0], yy, c[1] - n[1]], WHITE, null, [0, -1, 0]) }
  }
  // Edges of the openings: oak slats on the edge of the floor, glass with a wooden rail.
  for (const [a, b, o] of VOIDS) {
    for (const s of [-1, 1]) { const f = face(a, b, s * o, -s), c = cuts(a, b, 60); for (let i = 0; i < c.length - 1; i++) { const e = face(c[i], c[i + 1], s * o, -s); e.rect(here(c[i], o).get("m-slat"), 0, e.w, CEIL[0] - 0.12, UP + 0.05, 0, OAK) } void f
      if (o > 2) rail(a, b, s * (o + 0.06), UP, (p, q) => { const f = new Frame(p, q); here(a, s * o); f.rect(out.get("pane"), 0.02, f.w - 0.02, UP + 0.05, UP + 1.02, 0, WHITE); out.get("m-flat").bar([p[0], UP + 1.07, p[1]], [q[0], UP + 1.07, q[1]], 0.035, 0.035, 8, OAK); out.get("m-flat").bar([p[0], UP, p[1]], [p[0], UP + 1.05, p[1]], 0.016, 0.016, 6, GREY) })
      else rail(a, b, s * (o + 0.05), UP, (p, q) => { const f = new Frame(p, q); here(a, s * o); f.rect(out.get("pane"), 0.02, f.w - 0.02, UP + 0.05, UP + 1.02, 0, WHITE); out.get("m-flat").bar([p[0], UP + 1.07, p[1]], [q[0], UP + 1.07, q[1]], 0.03, 0.03, 8, DARK) }) }
    for (const [s, k] of [[a, 1], [b, -1]]) { const p = at(s, -o), q = at(s, o), m = new Frame(p, q), t = at(s + k, 0), c = m.p(m.w / 2, 0), f = (t[0] - c[0]) * m.n[0] + (t[1] - c[2]) * m.n[1] > 0 ? m : new Frame(q, p); here(s, 0); const top = STAIRS.some(([, e]) => Math.abs(e - s) < 0.4); if (!top || o > 2) f.rect(out.get("m-slat"), 0, f.w, CEIL[0] - 0.12, UP + 0.05, 0, OAK); if (!top) { f.rect(out.get("pane"), 0.02, f.w - 0.02, UP + 0.05, UP + 1.02, 0, WHITE); out.get("m-flat").bar([p[0], UP + 1.07, p[1]], [q[0], UP + 1.07, q[1]], 0.035, 0.035, 8, OAK) } }
  }
  // Skylights: bright sky over dark slanting beams, white shafts with oak slats below.
  for (const [a, b, o] of SKIES) {
    flat("glow-sky", a, b, -o, o, SKY, WHITE, false)
    for (const s of [-1, 1]) { const c = cuts(a, b, 60); for (let i = 0; i < c.length - 1; i++) { const f = face(c[i], c[i + 1], s * o, -s); here(c[i], 0); f.rect(out.get("m-flat"), 0, f.w, CEIL[1] + 0.9, SKY, 0, WHITE); f.rect(out.get("m-slat"), 0, f.w, CEIL[1], CEIL[1] + 0.9, 0.02, OAK) } }
    for (const [s, k] of [[a, 1], [b, -1]]) { const p = at(s, -o), q = at(s, o), m = new Frame(p, q), t = at(s + k, 0), c = m.p(m.w / 2, 0), f = (t[0] - c[0]) * m.n[0] + (t[1] - c[2]) * m.n[1] > 0 ? m : new Frame(q, p); here(s, 0); f.rect(out.get("m-flat"), 0, f.w, CEIL[1] + 0.9, SKY, 0, WHITE); f.rect(out.get("m-slat"), 0, f.w, CEIL[1], CEIL[1] + 0.9, 0.02, OAK) }
    for (let s = a + 1.7; s < b; s += 1.9) { const p = at(s, -o), q = at(Math.min(b, s + 0.8), o); here(s, 0).get("m-flat").bar([p[0], SKY - 0.2, p[1]], [q[0], SKY - 0.2, q[1]], 0.075, 0.075, 4, DARK) }
    for (const e of [-2.6, 0, 2.6]) rail(a, b, e, 0, (p, q) => here(a, 0).get("m-flat").bar([p[0], SKY - 0.12, p[1]], [q[0], SKY - 0.12, q[1]], 0.05, 0.05, 4, DARK))
  }
  for (const [s, o] of COLUMNS) { const [x, z] = at(s, o); here(s, o).get("m-concrete").lathe(x, 0.02, z, [[0.33, 0], [0.33, CEIL[0]]], 20, GREY); out.get("m-concrete").lathe(x, UP, z, [[0.33, 0], [0.33, CEIL[1] - UP]], 20, GREY) }
  // Shops.
  const busy = [[[], []], [[], []]]
  for (const t of all) {
    const y = t.level ? UP : 0.02, top = y + 3.05, lid = CEIL[t.level], [g0, g1] = doorOf(t), look = uv[t.name] || Object.values(uv)[3], g = t.side, food = FOOD.test(t.kind), h = [...t.name].reduce((s, q) => (s * 31 + q.charCodeAt(0)) % 997, 7); busy[t.level][g > 0 ? 1 : 0].push([t.s0, t.s1])
    const bends = cuts(t.s0, t.s1, 60), front = (a, b, f) => { for (let i = 0; i < bends.length - 1; i++) { const p = Math.max(a, bends[i]), q = Math.min(b, bends[i + 1]); if (q - p > 0.05) f(face(p, q, g * HALF, -g)) } }; here((t.s0 + t.s1) / 2, g * 7)
    const dark = h % 3 > 0 || food, frame = dark ? DARK : [0.8, 0.8, 0.78], M = out.get("m-flat")
    front(t.s0, t.s1, (f) => { f.block(M, 0, f.w, top, lid, -0.1, 0.05, look.bg); f.rect(out.get("glow-line"), 0, f.w, top - 0.03, top, 0.055, WHITE) })
    front(t.s0, g0, (f) => { f.rect(out.get("pane"), 0.1, f.w, y + 0.12, top, 0, WHITE); f.block(M, 0, f.w, y, y + 0.12, -0.05, 0.05, frame); f.block(M, f.w - 0.05, f.w, y, top, -0.04, 0.04, frame); f.block(M, 0, 0.05, y, top, -0.04, 0.04, frame) })
    front(g1, t.s1, (f) => { f.rect(out.get("pane"), 0.1, f.w, y + 0.12, top, 0, WHITE); f.block(M, 0, f.w, y, y + 0.12, -0.05, 0.05, frame); f.block(M, f.w - 0.05, f.w, y, top, -0.04, 0.04, frame); f.block(M, 0, 0.05, y, top, -0.04, 0.04, frame) })
    { const f = face((t.s0 + t.s1) / 2 - 1.95, (t.s0 + t.s1) / 2 + 1.95, g * HALF, -g), w = Math.min(3.9, t.s1 - t.s0 - 0.4); f.rect(out.get("glow-sign"), (f.w - w) / 2, (f.w + w) / 2, top + 0.3, top + 0.3 + w * (CH / CW), 0.075, [1, 1, 1], look.uv) }
    // Inside: floor, ceiling, walls, light, goods.
    const d = t.depth, warm = food || h % 4 === 0, wall = food ? [[0.52, 0.42, 0.32], [0.6, 0.56, 0.5], [0.42, 0.46, 0.42]][h % 3] : h % 5 === 0 ? [0.62, 0.6, 0.57] : WHITE; flat(warm ? "m-parquet" : "m-tile", t.s0, t.s1, g * HALF, g * (HALF + d), y, warm ? shade(OAK, 0.85) : [0.78, 0.78, 0.77]); flat("m-flat", t.s0, t.s1, g * HALF, g * (HALF + d), top + 0.35, food ? [0.5, 0.48, 0.45] : [0.85, 0.85, 0.84], false)
    for (let i = 0; i < bends.length - 1; i++) { const f = face(bends[i], bends[i + 1], g * (HALF + d), -g); f.rect(M, 0, f.w, y, top + 0.35, 0, wall) }
    for (const [s, k] of [[t.s0 + 0.12, 1], [t.s1 - 0.12, -1]]) { const p = at(s, g * HALF), q = at(s, g * (HALF + d)), m = new Frame(p, q), n = at(s + k, g * (HALF + d / 2)), c = m.p(m.w / 2, 0), f = (n[0] - c[0]) * m.n[0] + (n[1] - c[2]) * m.n[1] > 0 ? m : new Frame(q, p); f.rect(M, 0, f.w, y, top + 0.35, 0, wall) }
    for (let o = 1.2; o < d - 0.5; o += 2) flat("glow-led", t.s0 + 0.6, t.s1 - 0.6, g * (HALF + o), g * (HALF + o + 0.09), top + 0.34, WHITE, false)
    // A coloured back wall with the name, figures and posters in the window.
    { const w = t.s1 - t.s0, back = face((t.s0 + t.s1) / 2 - Math.min(2.2, w / 2 - 0.3), (t.s0 + t.s1) / 2 + Math.min(2.2, w / 2 - 0.3), g * (HALF + d - 0.05), -g); if (!food) { back.rect(M, 0, back.w, y + 2.4, top + 0.35, 0, h % 2 ? look.bg.map((v) => v * 0.8 + 0.05) : shade(OAK, 0.8)); const b = Math.min(back.w - 0.4, 2.6); back.rect(out.get("glow-sign"), (back.w - b) / 2, (back.w + b) / 2, y + 2.5, y + 2.5 + b * 0.186, 0.03, [1, 1, 1], look.uv) }
      if (!lite && /clothes|sports|outdoor|bag|shoes/.test(t.kind)) for (let a = 0.9; a < w - 0.8; a += 1.25) { const s = t.s0 + a; if (s > g0 - 0.45 && s < g1 + 0.45) continue; const [x, z] = at(s, g * (HALF + 0.65)), skin = h % 2 ? [0.82, 0.8, 0.77] : [0.12, 0.12, 0.125], cloth = [[0.12, 0.14, 0.2], [0.6, 0.52, 0.42], [0.45, 0.1, 0.1], [0.75, 0.74, 0.7], [0.2, 0.26, 0.18]][Math.floor(r() * 5)], legs = [[0.1, 0.11, 0.14], [0.35, 0.3, 0.24], [0.16, 0.2, 0.3]][Math.floor(r() * 3)], [px, pz] = [at(s + 0.1, g * 7)[0] - at(s, g * 7)[0], at(s + 0.1, g * 7)[1] - at(s, g * 7)[1]]
        M.lathe(x, y, z, [[0.24, 0], [0.24, 0.02], [0, 0.025]], 18, [0.5, 0.5, 0.5]); for (const e of [-1, 1]) { M.lathe(x + px * e * 0.95, y + 0.03, z + pz * e * 0.95, [[0.045, 0], [0.05, 0.1], [0.062, 0.35], [0.066, 0.48], [0.085, 0.75], [0.09, 0.88]], 12, legs); const sh = [x + px * e * 2.05, y + 1.42, z + pz * e * 2.05]; M.bar(sh, [x + px * e * 2.5, y + 1.12, z + pz * e * 2.5], 0.05, 0.042, 9, cloth); M.bar([x + px * e * 2.5, y + 1.12, z + pz * e * 2.5], [x + px * e * 2.3, y + 0.84, z + pz * e * 2.3], 0.04, 0.03, 9, cloth) }
        M.lathe(x, y + 0.86, z, [[0.165, 0], [0.15, 0.12], [0.135, 0.24], [0.165, 0.42], [0.2, 0.54], [0.17, 0.6], [0.07, 0.64]], 20, cloth); M.lathe(x, y + 1.48, z, [[0.05, 0], [0.045, 0.07], [0.075, 0.11], [0.09, 0.19], [0.085, 0.27], [0.05, 0.33], [0, 0.35]], 16, skin) } }
    const q = (a, b) => cell(t, a, b)
    for (const f of fixtures(t)) {
      // Boxes in the shop: four sides and a top, their fronts filled with goods.
      const c = [q(f.a0, f.b0), q(f.a1, f.b0), q(f.a1, f.b1), q(f.a0, f.b1)], ring = g > 0 ? c.slice().reverse() : c, goods = f.what === "wall" || f.what === "shelf" ? (/clothes|sport|outdoor/.test(t.kind) ? "m-wear" : "m-goods") : f.what === "back" ? "m-goods" : null, col = f.what === "bar" ? (h % 2 ? shade(OAK, 0.75) : [0.2, 0.2, 0.2]) : f.what === "desk" ? (h % 2 ? shade(OAK, 0.9) : look.bg.map((v) => v * 0.6 + 0.2)) : f.what === "case" ? [0.85, 0.85, 0.84] : [0.72, 0.7, 0.67]
      const sides = ring.map((p, i) => new Frame(p, ring[(i + 1) % 4])), mid = [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2]; void mid
      if (f.what === "rail") { for (const k of [0, 2]) { const s = sides[k].w > 0.8 ? sides[k] : sides[k + 1]; s.rect(out.get("m-wear"), 0.04, s.w - 0.04, y + 0.42, y + f.h - 0.06, -0.12, [0.9, 0.9, 0.9]) } const e0 = q((f.a0 + f.a0) / 2, (f.b0 + f.b1) / 2), e1 = q(f.a1, (f.b0 + f.b1) / 2); M.bar([e0[0], y + f.h, e0[1]], [e1[0], y + f.h, e1[1]], 0.016, 0.016, 6, DARK); for (const e of [e0, e1]) M.bar([e[0], y, e[1]], [e[0], y + f.h, e[1]], 0.018, 0.018, 6, DARK); continue }
      if (f.what === "table") { const W = out.get("m-oak"); for (const s of sides) s.rect(W, 0, s.w, y + 0.62, y + 0.72, 0, OAK); const T = [...ring].map((p) => [p[0], y + 0.72, p[1]]); W.quad(T[0], T[1], T[2], T[3], OAK); for (const p of c) M.bar([p[0], y, p[1]], [p[0], y + 0.62, p[1]], 0.03, 0.03, 5, DARK); for (let i = 0; i < 5; i++) { const p = q(f.a0 + 0.12 + i * 0.22, f.b0 + 0.12 + (i % 2) * 0.18), e = [0.3 + r() * 0.6, 0.3 + r() * 0.5, 0.3 + r() * 0.5]; M.box(p[0] - 0.08, y + 0.72, p[1] - 0.08, p[0] + 0.08, y + 0.8 + r() * 0.14, p[1] + 0.08, e) } continue }
      for (const s of sides) s.rect(out.get(goods || woody("m-flat", col)), 0, s.w, y, y + f.h, 0, goods ? [0.9, 0.9, 0.9] : col)
      const T = ring.map((p) => [p[0], y + f.h, p[1]]); M.quad(T[0], T[1], T[2], T[3], f.what === "bar" ? [0.75, 0.74, 0.72] : col)
      if (f.what === "case") for (const s of sides) s.rect(out.get("glow-line"), 0.05, s.w - 0.05, y + f.h - 0.09, y + f.h - 0.06, 0.004, WHITE)
      if (f.what === "bar") { const w = f.a1 - f.a0; for (let i = 0; i < Math.floor(w / 1.5); i++) { const p = face(t.s0 + 0.2 + f.a0 + i * 1.5 + 0.1, t.s0 + 0.2 + f.a0 + i * 1.5 + 1.45, g * (HALF + d - 0.06), -g); p.rect(out.get("glow-menu"), 0, p.w, y + 2.2, y + 2.95, 0.5, [1, 1, 1]) } const p = q(f.a0 + w * 0.25, f.b0 + 0.35); M.box(p[0] - 0.2, y + f.h, p[1] - 0.2, p[0] + 0.2, y + f.h + 0.32, p[1] + 0.2, DARK); const e = q(f.a0 + w * 0.7, f.b0 + 0.3); M.box(e[0] - 0.16, y + f.h, e[1] - 0.14, e[0] + 0.16, y + f.h + 0.3, e[1] + 0.14, [0.75, 0.76, 0.78]) }
    }
  }
  // Plain walls where no shop is, ends of the passage.
  busy.forEach((pair, l) => pair.forEach((list, side) => { list.sort((a, b) => a[0] - b[0]); let s = 0; for (const [a, b] of [...list, [LONG, LONG]]) { if (a - s > 0.05) { const c = cuts(s, a, 60); for (let i = 0; i < c.length - 1; i++) { const g = side ? 1 : -1, f = face(c[i], c[i + 1], g * HALF, -g), y = l ? UP : 0; here(c[i], g * 6); f.rect(out.get("m-flat"), 0, f.w, y, CEIL[l], 0, WHITE); if (f.w > 3) f.rect(out.get("m-slat"), 0.5, f.w - 0.5, y + 0.4, CEIL[l] - 0.3, 0.02, OAK) } } s = Math.max(s, b) } }))
  for (const [s, k, gap] of [[0.02, 1, true], [LONG - 0.02, -1, false]]) { const p = at(s, -HALF), q = at(s, HALF), m = new Frame(p, q), n = at(s + k, 0), c = m.p(m.w / 2, 0), f = (n[0] - c[0]) * m.n[0] + (n[1] - c[2]) * m.n[1] > 0 ? m : new Frame(q, p); here(s, 0); f.rect(out.get("glow-day"), 0.2, f.w - 0.2, UP + 0.05, CEIL[1] - 0.2, 0.01, WHITE); for (let u = 0; u <= f.w; u += 1.625) f.block(out.get("m-flat"), u - 0.03, u + 0.03, UP, CEIL[1], 0, 0.08, DARK); f.block(out.get("m-flat"), 0, f.w, UP + 2.4, UP + 2.46, 0, 0.08, DARK)
    const x = gap ? [[0, 3.1], [9.4, f.w]] : [[0, f.w / 2 - 1.6], [f.w / 2 + 1.6, f.w]]; for (const [u0, u1] of x) f.rect(out.get("m-flat"), u0, u1, 0, CEIL[0], 0, WHITE); f.rect(out.get("m-flat"), 0, f.w, 3.3, CEIL[0], 0, WHITE); f.rect(out.get("glow-sign"), f.w / 2 - 1.3, f.w / 2 + 1.3, 3.55, 4.02, 0.03, [1, 1, 1], uv["Východ  Hlavná"].uv) }
  // Lobby behind the main door.
  { const p = at(0, -HALF), q = at(0, HALF); void p; void q }
  // Escalators: moving steps, glass sides, black hand rails.
  for (const [a, b] of STAIRS) {
    const d = Math.sign(b - a), L = Math.abs(b - a), flatL = 0.9, prof = [[0, 0.03], [flatL, 0.03], [L - flatL, UP], [L, UP]]; here((a + b) / 2, 0)
    for (const [o, mat] of [[-0.62, "glow-up"], [0.62, "glow-down"]]) for (let i = 0; i < 3; i++) { const [s0, y0] = prof[i], [s1, y1] = prof[i + 1], q = [[s0, y0, o - 0.5], [s1, y1, o - 0.5], [s1, y1, o + 0.5], [s0, y0, o + 0.5]].map(([s, y, e]) => { const p = at(a + d * s, e); return [p[0], y, p[1]] }); const n = (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) > 0; if (n) q.reverse(); out.get(mat).quad(...q, WHITE) }
    for (const o of [-1.18, -0.06, 0.06, 1.18]) for (let i = 0; i < 3; i++) {
      const [s0, y0] = prof[i], [s1, y1] = prof[i + 1], p = at(a + d * s0, o), q = at(a + d * s1, o), P = (e, y) => [e[0], y, e[1]], m = out.get("m-flat")
      for (const w of [[p, q, y0, y1], [q, p, y1, y0]]) { m.quad(P(w[0], w[2] - 0.75), P(w[1], w[3] - 0.75), P(w[1], w[3] + 0.16), P(w[0], w[2] + 0.16), [0.62, 0.63, 0.64]); }
      out.get("pane").quad(P(p, y0 + 0.16), P(q, y1 + 0.16), P(q, y1 + 0.95), P(p, y0 + 0.95), WHITE); m.bar(P(p, y0 + 1), P(q, y1 + 1), 0.04, 0.04, 8, DARK)
    }
    const under = [[a + d * flatL, 0.03], [b - d * flatL, UP]].map(([s, y]) => [at(s, -1.18), at(s, 1.18), y - 0.75]); const [u, v] = under, q = [[u[0][0], Math.max(0.03, u[2]), u[0][1]], [u[1][0], Math.max(0.03, u[2]), u[1][1]], [v[1][0], v[2], v[1][1]], [v[0][0], v[2], v[0][1]]]; out.get("m-flat").quad(...q, [0.55, 0.56, 0.57]); out.get("m-flat").quad(...q.slice().reverse(), [0.55, 0.56, 0.57])
  }
  // Furniture of the passage.
  for (const [a, b, c, d, l, k] of THINGS) {
    const y = l ? UP : 0.02, m = (a + b) / 2, M = here(m, c).get("m-flat")
    if (k === "hedge") { box("m-flat", a, b, c, d, y, y + 0.95, DARK); for (let s = a + 0.2; s < b; s += 0.36) plant(s, (c + d) / 2, y + 0.92, 0.95, false); for (const s of [a + 5, a + 14, a + 23]) plant(s, (c + d) / 2, y + 0.9, 1.25, true) }
    if (k === "info") { const [x, z] = at(m, 0); box("m-slat", a, b, c, d, y, y + 1.08, shade(OAK, 0.45), [0.2, 0.2, 0.2]); for (const s of [1, -1]) { const f = face(a + 0.3, b - 0.3, s * (d + 0.015), s); f.rect(out.get("glow-sign"), 0.2, f.w - 0.2, y + 0.38, y + 0.92, 0, [1, 1, 1], uv["novum · Informácie"].uv) } M.box(x - 0.3, y + 1.08, z - 0.05, x + 0.3, y + 1.5, z + 0.03, DARK); M.bar([x + 1, y + 1, z], [x + 1, y + 3.1, z], 0.03, 0.03, 6, DARK) }
    if (k === "island" || k === "sofa") {
      const yellow = [0.8, 0.52, 0.05], cloth = k === "sofa" ? yellow : [0.62, 0.52, 0.42]; box("m-flat", a + 0.55, b - 0.55, -0.42, 0.42, y, y + 0.72, DARK, [0.12, 0.08, 0.05]); for (let s = a + 0.75; s < b - 0.6; s += 0.36) plant(s, 0, y + 0.68, 1, false); plant(m, 0, y + 0.66, 1.35, true)
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const p = at(a + 0.45 + i * ((b - a - 0.9) / 3), s * 0.82), e = i % 2 ? cloth : k === "sofa" ? [0.33, 0.33, 0.35] : shade(cloth, 1.2); M.lathe(p[0], y, p[1], [[0.33, 0], [0.4, 0.03], [0.44, 0.1], [0.455, 0.2], [0.45, 0.3], [0.42, 0.375], [0.36, 0.42], [0.2, 0.44], [0, 0.445]], 26, e, i); M.lathe(p[0], y + 0.205, p[1], [[0.45, 0], [0.463, 0.008], [0.45, 0.016]], 26, shade(e, 0.6), i) } }
    if (k === "kiosk") { const f = face(m - 0.4, m + 0.4, 0.2, 1), e = face(m - 0.4, m + 0.4, -0.2, -1); box("m-flat", m - 0.42, m + 0.42, -0.2, 0.2, y, y + 2, DARK); for (const q of [f, e]) q.rect(out.get("glow-menu"), 0.06, q.w - 0.06, y + 0.85, y + 1.9, 0.01, [1, 1, 1]) }
    if (k === "stand") { box("m-goods", a, b, c, d, y, y + 1.05, WHITE, OAK); for (const [s, o] of [[a, c], [a, d], [b, c], [b, d]]) { const p = at(s, o); M.bar([p[0], y, p[1]], [p[0], y + 2.5, p[1]], 0.04, 0.04, 6, DARK) } box("m-flat", a - 0.1, b + 0.1, c - 0.1, d + 0.1, y + 2.5, y + 2.75, shade(OAK, 0.8)) }
  }
  TABLES.forEach(([s, o], i) => { const M = here(s, o).get("m-flat"), [x, z] = at(s, o), col = i % 3 ? OAK : [0.85, 0.84, 0.82]; M.lathe(x, UP, z, [[0.24, 0], [0.24, 0.02], [0.035, 0.04], [0.035, 0.72]], 10, DARK); box("m-flat", s - 0.36, s + 0.36, o - 0.36, o + 0.36, UP + 0.72, UP + 0.76, col)
    for (const d of [-1, 1]) { box("m-flat", s + d * 0.78 - 0.21, s + d * 0.78 + 0.21, o - 0.21, o + 0.21, UP + 0.43, UP + 0.46, OAK); const b0 = s + d * 0.98; box("m-flat", b0 - 0.015, b0 + 0.015, o - 0.2, o + 0.2, UP + 0.62, UP + 0.86, OAK); for (const [e, g, h] of [[-0.18, -0.18, 0.43], [-0.18, 0.18, 0.43], [0.2, -0.18, 0.84], [0.2, 0.18, 0.84]]) { const p = at(s + d * (0.78 + e), o + g); M.bar([p[0], UP, p[1]], [p[0], UP + h, p[1]], 0.012, 0.012, 5, DARK) } } })
  // Pebble lamps over the food court.
  for (let i = 0; i < 16; i++) { const s = 11 + i * 2.05, o = [-3.2, 0.6, 2.9][i % 3], [x, z] = at(s, o), y = 8.7 + (i % 4) * 0.22; here(s, o).get("glow-lamp").lathe(x, y, z, [[0, 0], [0.3, 0.04], [0.4, 0.13], [0.3, 0.22], [0, 0.26]], 14, WHITE); out.get("m-flat").bar([x, y + 0.25, z], [x, SKY - 0.1, z], 0.006, 0.006, 4, DARK) }
  return out
}

// What the surfaces are made of. The polished floor mirrors ceiling lights, skylights and shop windows; where they are is
// worked out from the plan, so the reflection costs no second picture.
const f1 = (v) => { const t = String(Math.round(v * 1000) / 1000); return /[.]/.test(t) ? t : t + ".0" }
const PLACE = `vec2 so = vec2(0.0), at2 = AT; { float best = 1e9; vec2 d2, u2; float l2, e2;\n${SEG.map((g, i) => `d2 = at2 - vec2(${f1(g.a[0])}, ${f1(g.a[1])}); u2 = vec2(${f1(g.u[0])}, ${f1(g.u[1])}); l2 = clamp(dot(d2, u2), ${i ? "0.0" : "-9.0"}, ${f1(g.l)}); e2 = length(d2 - u2 * l2); if (e2 < best) { best = e2; so = vec2(l2 + ${f1(i ? BENDS[i - 1] : 0)}, dot(d2, vec2(-u2.y, u2.x))); }`).join("\n")} }`
const open = (list) => list.map(([a, b, o]) => `(so.x > ${f1(a)} && so.x < ${f1(b)} && abs(so.y) < ${f1(o)})`).join(" || ")
const SHINE = (rough, k) => `
if (n.y > 0.6) {
  bool up = at.y > 5.0; vec3 r = reflect(view, normalize(vec3(bump.x * ${f1(rough)}, 1.0, bump.y * ${f1(rough)}))); float lid = up ? 9.6 : 4.4, t = (lid - at.y) / max(r.y, 0.03), a = 0.04 + t * ${f1(0.006 + rough * 0.05)};
  ${PLACE.replace("AT", "(at + r * t).xz")}
  vec3 m = vec3(0.62, 0.61, 0.59); float s0 = so.x - 4.0 + 2.9, o0 = so.y + 4.95; vec2 w = vec2(mod(s0, 5.8) - 2.9, mod(o0, 3.3) - 1.65), e = vec2(0.882, 0.471); float l = length(w - e * clamp(dot(w, e), -1.7, 1.7));
  bool hole = up ? (${open(SKIES)}) : (${open(VOIDS)});
  if (abs(so.y) > 6.5) { float h = at.y + r.y * t * 6.5 / abs(so.y); float cell = floor(so.x / 6.0); m = mix(vec3(0.75, 0.66, 0.55), vec3(0.5, 0.52, 0.56), roomHash1(vec2(cell, 3.0))) * (0.6 + 0.6 * roomHash1(vec2(cell, 8.0))); }
  else if (hole) m = up ? vec3(2.0, 2.3, 2.7) : vec3(0.75, 0.8, 0.86);
  else m += vec3(3.2, 3.1, 2.9) * (smoothstep(0.055 + a, 0.03, l) + smoothstep(0.06 + a, 0.03, abs(abs(so.y) - 5.6))) * min(1.0, 0.09 / a + 0.15);
  float f = 0.045 + 0.95 * pow(1.0 - saturate(-view.y), 5.0); c = mix(c, m, f * ${f1(k)});
}`
const LEVEL_Y = "float y = at.y > 5.0 ? at.y - 5.4 : at.y - 0.02;"
export function materials(m, signs) {
  m.room("m-tile", { set: "concrete", metres: 3.1, turn: 0.3, relief: 0.35, pattern: `vec2 t = g / vec2(1.2, 0.6); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 id = floor(t); c *= (0.92 + 0.13 * roomHash1(id)) * mix(1.0, 0.52, max(seam(t.x, 0.0022), seam(t.y, 0.0045))); bump.xy += (vec2(roomHash1(id), roomHash1(id + 5.0)) - 0.5) * 0.05;${SHINE(0.1, 0.8)}` })
  m.room("m-parquet", { set: "parquet", metres: 2.2, turn: 0.3, relief: 0.6, pattern: SHINE(0.14, 0.42) })
  m.room("m-flat", { pattern: "c *= 0.985 + 0.03 * roomHash1(floor(q * 260.0));" })
  m.room("m-concrete", { set: "concrete", metres: 2.6, relief: 0.7, pattern: "c *= mix(1.0, 0.75, seam((at.y + 0.6) / 2.4, 0.003));" })
  m.room("m-slat", { set: "oak", metres: 1.6, relief: 0.4, pattern: "if (abs(n.y) < 0.6) { float k = fract(q.x / 0.085), a = clamp(fwidth(q.x) / 0.085, 0.0, 1.0); c *= mix(k < 0.64 ? 0.72 + 0.42 * sin(k / 0.64 * 3.14) : 0.1, 0.66, a) * (0.86 + 0.28 * roomHash1(vec2(floor(q.x / 0.085), 1.0))); }" })
  m.room("m-oak", { set: "oak", metres: 1.3, relief: 0.35, pattern: "float ed = 0.04 + 0.5 * pow(1.0 - saturate(abs(dot(n, view))), 5.0); c = mix(c, vec3(0.75), ed);" })
  m.room("m-wear", { pattern: `${LEVEL_Y} if (abs(n.y) < 0.6) { float w = 0.055, row = floor(y / 1.18), v = fract(y / 1.18), i = floor(q.x / w), k = fract(q.x / w), h = roomHash1(vec2(i, row)), set = roomHash1(vec2(floor(q.x / 0.62), row + 3.0)), far = clamp(fwidth(q.x) / w, 0.0, 1.0); vec3 hue = set < 0.3 ? vec3(0.05, 0.055, 0.07) : set < 0.5 ? vec3(0.62, 0.57, 0.48) : set < 0.62 ? vec3(0.32, 0.06, 0.05) : set < 0.78 ? vec3(0.08, 0.13, 0.26) : set < 0.9 ? vec3(0.74, 0.73, 0.7) : vec3(0.2, 0.24, 0.13);
    float hem = 0.12 + 0.22 * roomHash1(vec2(floor(q.x / 0.62), row)) + 0.05 * h; vec3 cloth = hue * (0.75 + 0.5 * h) * mix(0.45 + 0.75 * sin(k * 3.14), 0.9, far) * (0.9 + 0.1 * sin(y * 40.0 + h * 9.0)); c *= v < hem ? vec3(0.13) : v > 0.965 ? vec3(0.5) : v > 0.92 ? vec3(0.1) : cloth * 1.25 * smoothstep(0.93, 0.86, v + 0.05 * abs(k - 0.5)); }` })
  m.room("m-goods", { pattern: `${LEVEL_Y} if (abs(n.y) < 0.6) { float row = floor(y / 0.4), v = fract(y / 0.4), w = 0.07 + 0.11 * roomHash1(vec2(row, floor(q.x / 1.1))), i = floor(q.x / w), k = fract(q.x / w), a = roomHash1(vec2(i, row)), b = roomHash1(vec2(i, row + 9.0)), kind = roomHash1(vec2(floor(q.x / (w * 4.0)), row + 2.0)), tall = 0.45 + 0.4 * roomHash1(vec2(floor(q.x / (w * 4.0)), row)), far = clamp(fwidth(q.x) / w, 0.0, 1.0);
    vec3 hue = mix(vec3(0.72, 0.7, 0.65), vec3(kind, fract(kind * 7.3), fract(kind * 3.7)) * 0.3 + 0.16 * roomHash1(vec2(kind, 2.0)) + 0.04, step(0.35, kind)) * (0.8 + 0.3 * a); bool label = v > tall * 0.35 && v < tall * 0.68 && k > 0.2 && k < 0.8; vec3 box = label ? mix(vec3(0.85), hue.bgr, step(0.6, b)) : hue; box *= mix(0.65 + 0.5 * sin(k * 3.14), 0.95, far);
    c *= v < 0.06 ? vec3(0.85) : v < tall + 0.06 && (k > 0.06 && k < 0.94 || far > 0.6) ? box * (1.15 - 0.4 * v) : vec3(0.24) * (1.0 - 0.5 * v); }` })
  m.room("m-leaf", { back: true, pattern: "c *= 0.75 + 0.5 * roomHash1(floor(at.xz * 23.0) + floor(at.y * 19.0));" })
  m.room("glow-led", { pattern: "c = vec3(3.4, 3.25, 3.0);" }); m.room("glow-line", { pattern: "c = vec3(2.6, 2.3, 1.9);" }); m.room("glow-lamp", { pattern: "c = vec3(2.2, 1.85, 1.4) * (0.72 + 0.4 * saturate(-n.y));" })
  m.room("glow-sky", { pattern: "vec2 s = at.xz * 0.12; c = mix(vec3(1.7, 2.1, 2.8), vec3(3.0, 3.0, 3.0), 0.5 + 0.5 * sin(s.x * 3.0 + sin(s.y * 5.0)));" })
  m.room("glow-day", { pattern: "float h = saturate((at.y - 5.6) / 3.8); c = h < 0.3 ? mix(vec3(0.35, 0.36, 0.33), vec3(0.75, 0.72, 0.66), roomHash1(vec2(floor(q.x * 0.6), 1.0))) : mix(vec3(1.9, 1.85, 1.75), vec3(1.2, 1.6, 2.2), h);" })
  m.room("glow-menu", { pattern: "vec2 u = q / vec2(0.62, 0.36), i = floor(u), f = fract(u); float a = roomHash1(i), row = clamp(floor(f.y * 6.0), 0.0, 5.0), line = smoothstep(0.3, 0.45, fract(f.y * 6.0)) * step(f.x, 0.5 + 0.4 * sin(row * 2.4 + a * 6.0)); c = a > 0.6 ? mix(vec3(0.9, 0.45, 0.12), vec3(0.35, 0.5, 0.15), smoothstep(0.35, 0.65, f.x + 0.2 * sin(f.y * 20.0))) * smoothstep(0.62, 0.3, length(f - 0.5)) * 1.5 + 0.05 : vec3(0.06) + vec3(1.3, 1.2, 1.0) * line * step(0.08, f.x) * step(0.1, f.y);" })
  const steps = (way) => `${PLACE.replace("AT", "at.xz")} float d = (so.x < 100.0 ? 1.0 : -1.0) * so.x - ${way} * uTime * 0.5, k = fract(d / 0.4), o = fract(so.y / 0.016), a = clamp(fwidth(so.y) / 0.016, 0.0, 1.0); c = vec3(0.17, 0.175, 0.18) * mix(0.55 + 0.9 * step(0.5, o), 1.0, a) * (k < 0.09 ? 0.2 : 0.75 + 0.45 * k); if (k > 0.94) c = vec3(0.55, 0.42, 0.04);`
  m.room("glow-up", { pattern: steps("1.0") }); m.room("glow-down", { pattern: steps("-1.0") })
  m.printed("glow-sign", signs, { lit: 1.35 })
}

// The house from outside.
export function shell(...a) { house(...a); return true }
function house(b, ring, faces, out, options) {
  b.high = 14; const grey = [0.6, 0.6, 0.59], dark = [0.24, 0.245, 0.25], m = out.get("concrete"), paint = out.get("paint"), sheet = out.get("sheet"), n = ring.length, wood = [0.78, 0.52, 0.3], black = [0.07, 0.07, 0.075]
  const panels = (f, u0, u1, v0, v1, d = 0) => { f.rect(out.get("timber"), u0, u1, v0, v1, d, wood); for (let v = v0 + 0.92; v < v1 - 0.2; v += 0.92) f.block(paint, u0, u1, v - 0.012, v + 0.012, d, d + 0.004, [0.2, 0.12, 0.07]); for (let u = u0 + 2.6, k = 0; u < u1; u += 2.6, k++) f.block(paint, u - 0.012, u + 0.012, v0, v1, d, d + 0.004, [0.2, 0.12, 0.07]) }
  const curtain = (f, u0, u1, v0, v1, kind, step = 2.4) => { const k = Math.max(1, Math.round((u1 - u0) / step)), w = (u1 - u0) / k; for (let i = 0; i < k; i++) { const o = { u0: u0 + i * w, u1: u0 + (i + 1) * w, v0, v1 }; glazing(f, out, o, [[o.u0, v1], [o.u1, v1]], 0.02, black, () => 0.9, kind === undefined ? { parts: 1, cross: v1 - v0 > 3.4 ? 0.5 : 0, t: 0.05 } : { shop: true, kind, parts: 1, cross: 0, t: 0.05 }) } }
  const art = (f, name, u, v, w, d = 0.16) => { const q = options.art?.[name]; if (!q) return; const h = w * q.k; for (let i = 0; i < 4; i++) f.rect(out.get("letters"), u - w / 2, u + w / 2, v, v + h, d - i * 0.035, i ? [0.6, 0.6, 0.6] : [1, 1, 1], q.uv) }
  ring.forEach((a, i) => {
    const f = new Frame(a, ring[(i + 1) % n]), w = f.w, side = f.n[0] > 0.75 && a[0] > 290 ? "east" : f.n[1] < -0.8 && w > 20 && a[0] < 303 && a[0] > 100 ? "north" : f.n[0] < -0.75 && a[0] < 130 ? "west" : ""
    out.at(...a)
    if (side === "east" && i === 15) {
      // South part of the front: main entrance with the terrace above, shop windows, timber box with signs, glass corner.
      const { u0, u1, h } = DOOR; curtain(f, 0.2, 5.2, 0.35, 12, undefined, 1.65); f.rect(m, 0, 0.2, 0, H, 0, dark)
      curtain(f, 5.4, 10.6, 0.2, 5, 3); panels(f, 5.2, 11, 5.4, H - 0.3, 0.7); f.block(paint, 5.2, 11, 5.3, 5.42, 0, 0.72, black); for (const u of [5.2, 11]) { const q = new Frame([f.p(u, 0, u < 6 ? 0 : 0.7)[0], f.p(u, 0, u < 6 ? 0 : 0.7)[2]], [f.p(u, 0, u < 6 ? 0.7 : 0)[0], f.p(u, 0, u < 6 ? 0.7 : 0)[2]]); q.rect(out.get("timber"), 0, q.w, 5.4, H - 0.3, 0, wood) }
      ["Mango", "H&M", "Sinsay", "Douglas"].forEach((s, k) => art(f, s, 8.1, 11.2 - k * 1.55, 3.6, 0.9))
      curtain(f, 11, u0 - 0.2, 0.2, 5, 3); curtain(f, 11, w, 6.6, 11.6)
      f.rect(paint, u0 - 0.2, u0, 0, 5, 0.05, black); f.rect(paint, u1, w, 0, 5, 0.05, black); f.rect(paint, u0, u1, h, 5, 0.05, black)
      f.block(sheet, 11, w, 5, 6.55, -0.2, 0.35, [0.42, 0.33, 0.2]); art(f, "novum", (u0 + u1) / 2, 5.2, 3.6, 0.5)
      for (let u = 11; u < w; u += 2.2) f.rect(out.get("pane"), u, Math.min(w, u + 2.15), 6.55, 7.6, 0.33, [1, 1, 1]); f.block(paint, 11, w, 7.6, 7.66, 0.3, 0.37, [0.4, 0.28, 0.18])
      // Vestibule: side walls, revolving door on the left, open way on the right.
      for (const u of [u0, u0 + 2.65, u1]) { const p = f.p(u, 0, 0), q = f.p(u, 0, -3.3); for (const g of [new Frame([p[0], p[2]], [q[0], q[2]]), new Frame([q[0], q[2]], [p[0], p[2]])]) g.rect(u === u0 + 2.65 ? out.get("pane") : m, 0, g.w, 0.05, h, 0, dark) }
      const c = f.p(u0 + 1.35, 0, -0.4), metal = out.get("metal"); for (let k = 0; k < 24; k++) { if (k % 12 < 3) continue; const e = (j) => { const t = (j / 24) * 6.2832 + Math.atan2(f.n[1], f.n[0]) - 0.4; return [c[0] + Math.cos(t) * 1.25, c[2] + Math.sin(t) * 1.25] }; new Frame(e(k), e(k + 1)).rect(out.get("pane"), 0, 0.33, 0.05, 2.5, 0, [1, 1, 1]) } metal.lathe(c[0], 2.5, c[2], [[0, 0], [1.3, 0], [1.3, 0.45], [0, 0.45]], 28, black)
      for (let k = 0; k < 4; k++) { const t = k * 1.5708 + 0.5, p = [c[0] + Math.cos(t) * 1.2, c[2] + Math.sin(t) * 1.2]; new Frame([c[0], c[2]], p).rect(out.get("pane"), 0, 1.2, 0.05, 2.45, 0, [1, 1, 1]); metal.bar([p[0], 0.05, p[1]], [p[0], 2.45, p[1]], 0.02, 0.02, 6, black) }
      f.rect(m, 0, w, 11.6, H, 0, grey); return
    }
    if (side === "east" && i === 16) {
      // North part: McDonald's below, the timber box with the big logo above.
      curtain(f, 0, w - 0.3, 0.25, 4.9, 2); f.block(paint, 0, w, 4.9, 5.25, 0, 0.8, black); panels(f, 5.2, w, 5.2, H, 0.8); curtain(f, 0, 5.2, 5.6, 12); f.rect(m, 0, 5.2, 12, H, 0, dark); f.block(sheet, 5.2, w, H, H + 0.12, 0, 0.85, dark)
      { const p = f.p(5.2, 0, 0.8), q = f.p(5.2, 0, 0); new Frame([q[0], q[2]], [p[0], p[2]]).rect(out.get("timber"), 0, 0.8, 5.2, H, 0, wood) } art(f, "novum", 12.4, 7.2, 10.5, 1.15); art(f, "McDonald's", 9, 4.0, 3.4, 0.2); return
    }
    if (side === "north") {
      const g = i === 23 || w > 60; f.rect(m, 0, w, 0, 4.6, 0, shade(grey, 0.62)); f.rect(m, 0, w, 4.6, H, 0, grey); for (let u = 6; u < w; u += 6) f.block(paint, u - 0.015, u + 0.015, 0.4, H, 0, 0.006, [0.35, 0.35, 0.35]); for (const v of [4.6, 8.8]) f.block(paint, 0, w, v - 0.015, v + 0.015, 0, 0.006, [0.35, 0.35, 0.35])
      for (let u = 4; u + 5 < w; u += 9.5) curtain(f, u, u + 5, 0.6, 3.6, [3, 4, 5, 6][Math.floor(u) % 4]); if (g) { ["H&M", "Sinsay", "A3 SPORT", "Humanic", "Douglas"].forEach((s, k) => art(f, s, w - 10 - k * 11, 9.4, 6, 0.14)); panels(f, 2, Math.min(w - 2, 26), 5, H - 0.6, 0.3); art(f, "novum", Math.min(w - 2, 26) / 2 + 1, 7, 9, 0.5) } return
    }
    if (side === "west" && w > 9) {
      const c = i === 1 ? ((118.9 - a[0]) * f.u[0] + (626.7 - a[1]) * f.u[1]) : -99; f.rect(m, 0, w, 5, H, 0, grey)
      if (c > 0) { curtain(f, 0.2, c - 1.7, 0.2, 3.4); curtain(f, c + 1.7, w - 0.2, 0.2, 3.4); f.rect(paint, 0, w, 3.4, 5, 0.05, black); f.block(sheet, 0, w, 3.5, 3.8, 0, 1.6, dark); art(f, "novum", w / 2, 6.4, 6.5, 0.3); for (const u of [c - 1.7, c + 1.7]) f.block(paint, u - 0.05, u + 0.05, 0, 3.4, -0.05, 0.08, black) } else { f.rect(m, 0, w, 0, 5, 0, shade(grey, 0.7)); panels(f, 1, w - 1, 5.4, H - 0.6, 0.3); for (let u = 3; u + 4 < w; u += 8) curtain(f, u, u + 4, 0.5, 3.6, 3) } return
    }
    f.rect(m, 0, w, 0, H, 0, shade(grey, 0.9)); if (w > 14) for (let u = 5; u < w; u += 5) f.block(paint, u - 0.015, u + 0.015, 0.4, H, 0, 0.006, [0.35, 0.35, 0.35])
  })
  // Flat roof with strips of sedum and machines, the tall hall of the cinema, glass roofs.
  for (const t of triangulate(ring, [])) out.at(...t[0]).get("gravel").tri(...t.map((p) => [p[0], H - 0.5, p[1]]), [0, 1, 0], t.map((p) => [p[0] / 3, p[1] / 3]), [0.55, 0.55, 0.55])
  ring.forEach((a, i) => { const f = new Frame(ring[(i + 1) % n], a); out.at(...a); f.rect(out.get("concrete"), 0, f.w, H - 0.5, H, 0.25, grey) })
  const hall = [at(38, -9), at(38, -26), at(118, -26), at(118, -9)]; hall.forEach((p, i) => { const q = hall[(i + 1) % 4], f0 = new Frame(p, q), mid = f0.p(f0.w / 2, 0), c = at(78, -17), f = (c[0] - mid[0]) * f0.n[0] + (c[1] - mid[2]) * f0.n[1] < 0 ? f0 : new Frame(q, p); out.at(...p); f.rect(out.get("concrete"), 0, f.w, H - 0.5, 17.5, 0, [0.5, 0.5, 0.51]) }); { const q = hall.map(([x, z]) => [x, 17.5, z]), a = (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]); if (a > 0) q.reverse(); out.get("gravel").quad(...q, [0.5, 0.5, 0.5]) }
  for (const [a, c, o] of SKIES) { const q = [at(a, -o), at(c, -o), at(c, o), at(a, o)]; out.at(...q[0]); for (let i = 0; i < 4; i++) { const p = q[i], e = q[(i + 1) % 4], f0 = new Frame(p, e), mid = f0.p(f0.w / 2, 0), k = at((a + c) / 2, 0), f = (k[0] - mid[0]) * f0.n[0] + (k[1] - mid[2]) * f0.n[1] < 0 ? f0 : new Frame(e, p); f.rect(out.get("sheet"), 0, f.w, H - 0.5, H + 0.6, 0, dark) } const t = q.map(([x, z]) => [x, H + 0.6, z]), s = (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]); if (s > 0) t.reverse(); out.get("window").quad(...t, [0.4, 0.5, 0.55]) }
  for (let i = 0; i < 22; i++) { const [x, z] = at(48 + (i * 37) % 130, i % 2 ? 9 + (i % 5) * 2 : -(28 + (i % 4) * 2)); if (!inside(ring, x - 1.5, z - 1.5) || !inside(ring, x + 1.5, z + 1.5)) continue; out.at(x, z).get("sheet").box(x - 1.2, H - 0.5, z - 0.8, x + 1.2, H + 0.7 + (i % 3) * 0.4, z + 0.8, [0.66, 0.67, 0.68]) }
  // White canopy above the terrace on slender columns.
  { const k = [[288, 566, 13.6], [300, 555.8, 15.2], [317.6, 594, 15.8], [305, 596.6, 13.8]], P = (q, d) => [q[0], q[2] + d, q[1]], c = out.at(303, 577).get("sheet"), white = [0.92, 0.92, 0.9]; const t = k.map((q) => P(q, 0.45)), u = k.map((q) => P(q, 0)); const s = (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]); c.quad(...(s > 0 ? t.slice().reverse() : t), white); c.quad(...(s > 0 ? u : u.slice().reverse()), white); for (let i = 0; i < 4; i++) for (const o of [[u[i], u[(i + 1) % 4], t[(i + 1) % 4], t[i]]]) { c.quad(...o, white); c.quad(...o.slice().reverse(), white) }
    for (const [x, z, y] of [[305.5, 566, 14.4], [309.6, 575.5, 14.6], [313.6, 585, 14.8], [298, 571, 13.6], [303, 582, 13.6]]) out.get("metal").bar([x, H - 0.6, z], [x, y + 0.5, z], 0.09, 0.09, 8, [0.85, 0.85, 0.84]) }
}
